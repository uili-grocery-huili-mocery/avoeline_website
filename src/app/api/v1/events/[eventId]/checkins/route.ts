import { v1, ApiError, readJson } from "@/src/features/mobileApi/v1";
import { assertEventActor } from "@/src/features/events/ownership";
import { lookupAndCheckIn } from "@/src/features/event_attendee/lookupCheckIn.service";

export const runtime = "nodejs";

/**
 * Scan or type a ticket: body `{ "code": "<QR token or AVO-XXXXXX>" }`.
 * 200 with `status: "checked_in"` (first scan) or `"already_checked_in"` (double
 * scan / another gate won — safe to retry). 404/422 for unknown or invalid tickets.
 */
export const POST = v1<{ eventId: string }>(
  async ({ req, params, user }) => {
    const event = await assertEventActor(params.eventId, "attendees");
    if (!event) throw new ApiError(403, "FORBIDDEN", "You can't check people in for this event.");
    const body = await readJson<{ code?: unknown }>(req);
    const code = String(body.code ?? "").trim();
    if (!code || code.length > 500) throw new ApiError(400, "BAD_REQUEST", "Send the ticket code.");

    const result = await lookupAndCheckIn({ eventId: event.id, query: code, actorId: user.userId });
    if (!result.ok) {
      throw new ApiError(result.code === "NOT_FOUND" ? 404 : 422, result.code, result.message);
    }
    if (!result.alreadyCheckedIn) {
      const { scheduleSheetRefresh } =
        await import("@/src/features/connections/server/sheetSync.service");
      scheduleSheetRefresh(event.id, ["checkin", "attendees"]);
    }
    return {
      status: result.alreadyCheckedIn ? "already_checked_in" : "checked_in",
      registrationId: result.registrationId,
      name: result.name,
      shortCode: result.shortCode,
      method: result.method,
      checkedInAt: result.checkedInAt,
    };
  },
  // A busy door: ~5 scans/second per device.
  { name: "checkins", limit: 300 },
);
