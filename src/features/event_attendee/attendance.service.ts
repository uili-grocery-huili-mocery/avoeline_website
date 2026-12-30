import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { regStatusFromDb } from "@/data/statusMaps";
import { buildAttendanceReport, type AttendanceReport } from "@/src/lib/attendance.logic";

/**
 * F11: attendance for one event — sign-ups, checked-in and no-shows by ticket type,
 * arrivals by hour per day. Counts only; no names leave this function.
 * Caller checks access (event owner or staff with the attendees grant).
 */
export async function attendanceReportFor(
  eventId: string,
): Promise<AttendanceReport & { timeZone: string }> {
  const [{ data: ev }, regsRes, logsRes] = await Promise.all([
    supabaseAdmin.from(TABLES.EVENTS).select("timezone").eq("id", eventId).maybeSingle(),
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id, status, pricing_tier, tier, checked_in")
      .eq("event_id", eventId)
      .limit(20000),
    supabaseAdmin
      .from(TABLES.CHECKIN_LOGS)
      .select("registration_id, day, checked_in_at")
      .eq("event_id", eventId)
      .limit(50000),
  ]);
  if (regsRes.error) throw new Error(regsRes.error.message);
  if (logsRes.error) throw new Error(logsRes.error.message);
  const timeZone = String(ev?.timezone || "Asia/Karachi");
  const report = buildAttendanceReport({
    timeZone,
    regs: (regsRes.data ?? []).map((r) => ({
      id: String(r.id),
      tier: String(r.pricing_tier || r.tier || "General"),
      status: regStatusFromDb(String(r.status)),
      checkedIn: Boolean(r.checked_in),
    })),
    logs: (logsRes.data ?? []).map((l) => ({
      registrationId: String(l.registration_id),
      day: String(l.day),
      at: String(l.checked_in_at),
    })),
  });
  return { ...report, timeZone };
}
