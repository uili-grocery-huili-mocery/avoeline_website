import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { regStatusFromDb, regStatusToDb } from "@/data/statusMaps";
import { verifyCheckInToken } from "@/src/features/registration/checkInToken";
import { formatShortCode } from "@/src/features/registration/shortCode";

export type LookupCheckInResult =
  | {
      ok: true;
      alreadyCheckedIn: boolean;
      registrationId: string;
      shortCode: string;
      name: string;
      method: "qr_scan" | "short_code";
      checkedInAt: string | null;
    }
  | { ok: false; code: "NOT_FOUND" | "INVALID"; message: string };

/**
 * Resolve a scanned QR token or typed AVO- code for one event and check that
 * person in. Authorization is the caller's job (event owner / staff with the
 * attendees grant). Atomic: the UPDATE only matches while `checked_in = false`,
 * so of several scanners scanning one ticket exactly one wins and the rest get
 * `alreadyCheckedIn`. Shared by the web lookup bar and the mobile API.
 */
export async function lookupAndCheckIn(input: {
  eventId: string;
  query: string;
  actorId: string;
}): Promise<LookupCheckInResult> {
  const { eventId } = input;
  const raw = String(input.query || "").trim();
  let registrationId: string | null = null;
  let method: "qr_scan" | "short_code" = "short_code";

  const token = verifyCheckInToken(raw);
  if (token) {
    if (token.eid !== eventId) {
      return { ok: false, code: "NOT_FOUND", message: "That code is not for this event." };
    }
    registrationId = token.rid;
    method = "qr_scan";
  } else {
    const code = formatShortCode(raw);
    if (!code || !/^AVO-[0-9A-Z]{6}$/.test(code)) {
      return { ok: false, code: "INVALID", message: "Enter a short code or scan a valid QR." };
    }
    const { data, error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id")
      .eq("event_id", eventId)
      .eq("short_code", code)
      .maybeSingle();
    if (error) throw error;
    registrationId = data?.id ? String(data.id) : null;
  }

  if (!registrationId) {
    return { ok: false, code: "NOT_FOUND", message: "No registration matched that code." };
  }

  const { data: row, error: loadErr } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select(
      "id, event_id, status, status_history, short_code, attendee_name, checked_in, check_in_time",
    )
    .eq("id", registrationId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (loadErr) throw loadErr;
  if (!row) return { ok: false, code: "NOT_FOUND", message: "No registration matched that code." };

  const appStatus = regStatusFromDb(row.status);
  if (appStatus === "cancelled" || appStatus === "rejected") {
    return { ok: false, code: "INVALID", message: `Cannot check in a ${appStatus} registration.` };
  }
  if (appStatus === "waitlisted") {
    return { ok: false, code: "INVALID", message: "Waitlisted registrations cannot check in." };
  }

  const base = {
    ok: true as const,
    registrationId: String(row.id),
    shortCode: String(row.short_code || ""),
    name: String(row.attendee_name || ""),
    method,
  };
  if (row.checked_in) {
    return {
      ...base,
      alreadyCheckedIn: true,
      checkedInAt: row.check_in_time ? String(row.check_in_time) : null,
    };
  }

  const now = new Date().toISOString();
  const history = Array.isArray(row.status_history) ? [...(row.status_history as unknown[])] : [];
  history.push({ status: "checked_in", timestamp: now });

  const { data: updated, error: updateError } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .update({
      status: regStatusToDb("checked_in"),
      status_history: history,
      checked_in: true,
      check_in_time: now,
      check_in_method: method,
      checked_in_by: input.actorId,
      updated_at: now,
    })
    .eq("id", registrationId)
    .eq("checked_in", false)
    .select("id")
    .maybeSingle();
  if (updateError) throw updateError;
  if (!updated) {
    // A concurrent scan won.
    return { ...base, alreadyCheckedIn: true, checkedInAt: null };
  }
  return { ...base, alreadyCheckedIn: false, checkedInAt: now };
}
