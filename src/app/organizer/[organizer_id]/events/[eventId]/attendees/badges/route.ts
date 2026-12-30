import { NextResponse } from "next/server";
import { assertEventActor } from "@/src/features/events/server";
import { buildBadgesPdf } from "@/src/features/event_attendee/server";
import { paidForEvent } from "@/src/features/plans/server";
import { parseBadgeLayout } from "@/src/lib/guestBadges.logic";
import { rateLimit } from "@/src/lib/rateLimit";

export const runtime = "nodejs";

/** F8 (Event Pass, Pro, Campus): badge PDF, ?layout=a6 or a4x8. Made on request, not stored. */
export async function GET(req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await ctx.params;
  const event = await assertEventActor(eventId, "attendees");
  if (!event) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!(await paidForEvent(event.organizerId, eventId))) {
    return NextResponse.json(
      { error: "Badges come with Event Pass, Pro and Campus." },
      { status: 403 },
    );
  }
  if (!rateLimit(`badges:${eventId}`, 6, 60).ok) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  const layout = parseBadgeLayout(new URL(req.url).searchParams.get("layout"));
  const pdf = await buildBadgesPdf(eventId, layout);
  return new Response(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="badges-${layout}.pdf"`,
      "cache-control": "no-store",
    },
  });
}
