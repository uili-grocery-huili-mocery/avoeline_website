import "server-only";

import { supabaseAdmin } from "@/data/supabase";
import { TABLES } from "@/data/collections";
import { regStatusToDb, regStatusFromDb } from "@/data/statusMaps";

export type CheckInWriteResult =
  | { kind: "changed"; eventId: string }
  /** Someone else checked this ticket in first (double scan / concurrent tap). */
  | { kind: "already"; eventId: string }
  | { kind: "missing" }
  | { kind: "cancelled"; eventId: string };

/**
 * The check-in write itself, without authorization (callers authorize first).
 * Atomic for check-in: the UPDATE only matches while `checked_in = false`, so of N
 * concurrent scans of one ticket exactly one wins. Shared by the server action and
 * the P12 burst harness (tests/load/checkin-burst.ts).
 */
export async function writeCheckIn(input: {
  registrationId: string;
  checkedIn: boolean;
  actorId: string;
  method?: "manual" | "qr";
}): Promise<CheckInWriteResult> {
  const { data: row, error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select("id, event_id, status, status_history")
    .eq("id", input.registrationId)
    .maybeSingle();
  if (error) throw error;
  if (!row) return { kind: "missing" };
  const eventId = String(row.event_id ?? "");

  if (regStatusFromDb(row.status) === "cancelled") return { kind: "cancelled", eventId };

  const now = new Date().toISOString();
  const history = Array.isArray(row.status_history) ? [...(row.status_history as unknown[])] : [];

  // Undoing restores whatever they were before, not a hardcoded "confirmed".
  const previousStatus = [...history]
    .reverse()
    .map((entry) => String((entry as { status?: string } | null)?.status ?? ""))
    .find((status) => status && status !== "checked_in");

  const nextStatus = input.checkedIn ? "checked_in" : previousStatus || "confirmed";
  history.push({ status: nextStatus, timestamp: now });

  let updateQuery = supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .update({
      status: regStatusToDb(nextStatus),
      status_history: history,
      checked_in: input.checkedIn,
      check_in_time: input.checkedIn ? now : null,
      check_in_method: input.checkedIn ? input.method || "manual" : null,
      checked_in_by: input.checkedIn ? input.actorId : null,
      updated_at: now,
    })
    .eq("id", input.registrationId);
  if (input.checkedIn) updateQuery = updateQuery.eq("checked_in", false);
  const { data: updated, error: updateError } = await updateQuery.select("id").maybeSingle();
  if (updateError) throw updateError;
  if (input.checkedIn && !updated) return { kind: "already", eventId };
  return { kind: "changed", eventId };
}
