import { NextRequest, NextResponse } from "next/server";
import { bannerDataUrl, getPublicEvent, renderShareCard } from "@/src/features/registration/server";
import { organizerPlanKey } from "@/src/features/plans/server";
import { formatDateMedium } from "@/src/lib/datetime";
import { rateLimit } from "@/src/lib/rateLimit";
import { parseShareFormat, showAvoelineMark, speakingHeadline } from "@/src/lib/shareCard.logic";

export const runtime = "nodejs";

/**
 * F4: "I'm speaking" picture for a speaker of a public event, same style as the
 * attendee card. Uses only what the event page already shows (name, session title).
 * Made on request and never stored.
 */
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ eventId: string; speakerId: string }> },
) {
  const { eventId, speakerId } = await ctx.params;
  const limited = rateLimit(`share:speaker:${speakerId}`, 30, 60);
  if (!limited.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const event = await getPublicEvent(eventId);
  const speaker = event?.speakers?.find((s) => s.speakerId === speakerId);
  if (!event || !speaker) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const url = new URL(req.url);
  const [banner, planKey] = await Promise.all([
    bannerDataUrl(event.bannerImage, url.origin),
    organizerPlanKey(event.organizerId).catch(() => "free"),
  ]);
  return renderShareCard({
    format: parseShareFormat(url.searchParams.get("format")),
    headline: speakingHeadline(String(speaker.name || "").trim()),
    eventTitle: event.title || "Event",
    subline: String(speaker.sessionTitle || "").trim() || undefined,
    dateLabel: formatDateMedium(event.schedule?.startDate),
    place: [event.location?.venueName, event.location?.city].filter(Boolean).join(", "),
    banner,
    showMark: showAvoelineMark(planKey),
  });
}
