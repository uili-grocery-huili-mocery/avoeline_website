import { NextRequest, NextResponse } from "next/server";
import {
  bannerDataUrl,
  getPublicEvent,
  getRegistrationById,
  renderShareCard,
} from "@/src/features/registration/server";
import { organizerPlanKey } from "@/src/features/plans/server";
import { formatDateMedium } from "@/src/lib/datetime";
import { rateLimit } from "@/src/lib/rateLimit";
import {
  attendingHeadline,
  canShareAttending,
  firstNameOf,
  parseShareFormat,
  showAvoelineMark,
} from "@/src/lib/shareCard.logic";

export const runtime = "nodejs";

/**
 * F4: "I'm attending" picture, 1080x1080 (?format=square) or 1080x1920 (?format=story).
 * Same capability as the ticket page (the registration UUID). The first name appears only
 * when the person ticks "Show my first name" (?name=1); nothing else about them is drawn.
 * Made on request and never stored.
 */
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ eventId: string; registrationId: string }> },
) {
  const { eventId, registrationId } = await ctx.params;
  const limited = rateLimit(`share:reg:${registrationId}`, 30, 60);
  if (!limited.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const [registration, event] = await Promise.all([
    getRegistrationById(registrationId).catch(() => null),
    getPublicEvent(eventId),
  ]);
  if (
    !registration ||
    !event ||
    registration.eventId !== event.id ||
    !canShareAttending(registration.status)
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const format = parseShareFormat(url.searchParams.get("format"));
  const first =
    url.searchParams.get("name") === "1" ? firstNameOf(registration.attendee?.name) : "";
  const [banner, planKey] = await Promise.all([
    bannerDataUrl(event.bannerImage, url.origin),
    organizerPlanKey(event.organizerId).catch(() => "free"),
  ]);
  return renderShareCard({
    format,
    headline: attendingHeadline(first),
    eventTitle: event.title || "Event",
    dateLabel: formatDateMedium(event.schedule?.startDate),
    place: [event.location?.venueName, event.location?.city].filter(Boolean).join(", "),
    banner,
    showMark: showAvoelineMark(planKey),
  });
}
