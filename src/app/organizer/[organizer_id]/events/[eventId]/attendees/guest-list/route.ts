import { NextResponse } from "next/server";
import { assertEventActor } from "@/src/features/events/server";
import { GUEST_COLORS, guestRowsFor } from "@/src/features/event_attendee/server";
import { guestListHtml } from "@/src/lib/guestBadges.logic";

export const runtime = "nodejs";

/** F8 (Free): printable guest list, A to Z, with short code, tier, payment and a tick box. */
export async function GET(_req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await ctx.params;
  if (!(await assertEventActor(eventId, "attendees"))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const { title, rows } = await guestRowsFor(eventId);
  return new Response(guestListHtml({ eventTitle: title, rows, colors: GUEST_COLORS }), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
