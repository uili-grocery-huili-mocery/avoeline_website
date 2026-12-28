import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { promoteWaitlistTransaction } from "./waitlist.service";

export type PaymentHoldRunResult = { released: number; promoted: number; events: number };

/** "Awaiting payment" in the database: the app stores it as pending_approval (statusMaps). */
const UNPAID_DB_STATUSES = ["awaiting_payment", "pending_approval"];

/**
 * F2: cancel unpaid registrations whose payment hold has passed without a proof
 * (reason `payment_timeout`), then move the waitlist once per freed seat.
 *
 * Safe to run twice or in parallel: each cancel is a conditional update (still unpaid,
 * still no proof, deadline passed), so a row is released at most once, and a proof or a
 * payment the organizer marks as received at the same moment wins.
 */
export async function releaseExpiredPaymentHolds(
  opts: { now?: Date; limit?: number } = {},
): Promise<PaymentHoldRunResult> {
  const nowIso = (opts.now ?? new Date()).toISOString();
  const { data: due, error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select("id, event_id, status_history, extra")
    .in("status", UNPAID_DB_STATUSES)
    .eq("payment_status", "pending")
    .lte("payment_due_at", nowIso)
    .is("payment_proof_path", null)
    .order("payment_due_at", { ascending: true })
    .limit(opts.limit ?? 200);
  if (error) throw new Error(error.message);

  const freedByEvent = new Map<string, number>();
  let released = 0;
  for (const row of due ?? []) {
    const history = Array.isArray(row.status_history) ? [...(row.status_history as unknown[])] : [];
    history.push({ status: "cancelled", timestamp: nowIso, reason: "payment_timeout" });
    const extra =
      row.extra && typeof row.extra === "object" && !Array.isArray(row.extra)
        ? (row.extra as Record<string, unknown>)
        : {};
    const { data: updated, error: updErr } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .update({
        status: "cancelled",
        cancelled_at: nowIso,
        payment_due_at: null,
        status_history: history,
        extra: { ...extra, cancelReason: "payment_timeout" },
        updated_at: nowIso,
      })
      .eq("id", row.id)
      .in("status", UNPAID_DB_STATUSES)
      .eq("payment_status", "pending")
      .is("payment_proof_path", null)
      .lte("payment_due_at", nowIso)
      .select("id");
    if (updErr) {
      logger.error("[releaseExpiredPaymentHolds] cancel failed", {
        id: row.id,
        err: updErr.message,
      });
      continue;
    }
    if (!updated?.length) continue; // someone else released it, or a proof arrived
    released += 1;
    const eventId = String(row.event_id);
    freedByEvent.set(eventId, (freedByEvent.get(eventId) ?? 0) + 1);
  }

  let promoted = 0;
  for (const [eventId, seats] of freedByEvent) {
    for (let i = 0; i < seats; i += 1) {
      const res = await promoteWaitlistTransaction(eventId);
      if (!res?.promoted) break;
      promoted += 1;
    }
    try {
      const { scheduleSheetRefresh } = await import("@/src/features/connections/server");
      scheduleSheetRefresh(eventId, ["attendees", "checkin"]);
    } catch {
      /* sheet sync is best-effort */
    }
  }
  return { released, promoted, events: freedByEvent.size };
}

/**
 * F9: a free attendee promoted from the waitlist who did not press "Keep my seat" before
 * claim_due_at loses the place (reason `claim_timeout`), and the next person gets it.
 * Conditional updates make this safe to run twice; a "keep" at the same moment wins.
 */
export async function releaseExpiredClaims(
  opts: { now?: Date; limit?: number } = {},
): Promise<PaymentHoldRunResult> {
  const nowIso = (opts.now ?? new Date()).toISOString();
  const { data: due, error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select("id, event_id, status_history, extra")
    .eq("status", "registered")
    .lte("claim_due_at", nowIso)
    .order("claim_due_at", { ascending: true })
    .limit(opts.limit ?? 200);
  if (error) throw new Error(error.message);

  const freedByEvent = new Map<string, number>();
  let released = 0;
  for (const row of due ?? []) {
    const history = Array.isArray(row.status_history) ? [...(row.status_history as unknown[])] : [];
    history.push({ status: "cancelled", timestamp: nowIso, reason: "claim_timeout" });
    const extra =
      row.extra && typeof row.extra === "object" && !Array.isArray(row.extra)
        ? (row.extra as Record<string, unknown>)
        : {};
    const { data: updated, error: updErr } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .update({
        status: "cancelled",
        cancelled_at: nowIso,
        claim_due_at: null,
        status_history: history,
        extra: { ...extra, cancelReason: "claim_timeout" },
        updated_at: nowIso,
      })
      .eq("id", row.id)
      .eq("status", "registered")
      .lte("claim_due_at", nowIso)
      .select("id");
    if (updErr) {
      logger.error("[releaseExpiredClaims] cancel failed", { id: row.id, err: updErr.message });
      continue;
    }
    if (!updated?.length) continue;
    released += 1;
    const eventId = String(row.event_id);
    freedByEvent.set(eventId, (freedByEvent.get(eventId) ?? 0) + 1);
  }

  let promoted = 0;
  for (const [eventId, seats] of freedByEvent) {
    for (let i = 0; i < seats; i += 1) {
      const res = await promoteWaitlistTransaction(eventId);
      if (!res?.promoted) break;
      promoted += 1;
    }
  }
  return { released, promoted, events: freedByEvent.size };
}
