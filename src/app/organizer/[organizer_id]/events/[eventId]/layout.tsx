import type { Metadata } from "next";
import { assertOwnedEvent } from "@/src/features/events/server";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { EventsTab } from "@/src/shared_components/organizer/EventTab";
import { EventService } from "@/src/services/event.service";
import { StatusBadge } from "@/src/shared_components/ui/StatusBadge";
import { Breadcrumbs } from "@/src/shared_components/ui/Breadcrumbs";
import { eventLifecycle } from "@/src/lib/eventState";
import { AuthService } from "@/src/features/auth/server";
import { DeleteEventForm } from "@/src/features/events/ui";
import { ArchiveEventForm } from "@/src/features/events/ui";
import { PublishEventForm } from "@/src/features/events/ui";
import { EventHeaderMedia } from "@/src/shared_components/organizer/EventHeaderMedia";
import { eventIsHackathon } from "@/src/features/hackathon/server";
import { MODULE_MANIFESTS } from "@/src/app/_shell/moduleRegistry.generated";
import { moduleLevels } from "@/src/app/_shell/eventShell.server";
import { buildEventTabs, eventShellGateKeys } from "@/src/lib/moduleShell";
import {
  eventTabFromPath,
  getStaffEventGrant,
  tabAllowedByGrant,
} from "@/src/features/hackathon/server";
import { buttonClass } from "@/src/lib/ui";
import { Heading } from "@/src/shared_components/ui/Text";
import { PageShell } from "@/src/shared_components/ui/PageShell";
import { formatDate } from "@/src/lib/datetime";
import { ExternalLink } from "lucide-react";

export const dynamic = "force-dynamic";

/** S10: event pages read "Attendees · <event title>" in the browser tab. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ eventId: string }>;
}): Promise<Metadata> {
  const { eventId } = await params;
  const event = await EventService.getEventCore(eventId).catch(() => null);
  const name = event?.title?.trim() || "Event";
  return { title: { default: name, template: `%s · ${name}` } };
}

export default async function EventLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ eventId: string; organizer_id: string }>;
}) {
  const waitedParams = await params;
  const eventId = waitedParams.eventId;
  const organizer_id = waitedParams.organizer_id;

  // Load event + session first (cookies). Do not Promise.all with headers() —
  // pairing cookies() and headers() in one all() has raced empty sessions here.
  const [event, current] = await Promise.all([
    EventService.getEventCore(eventId),
    AuthService.getCurrentUser(),
  ]);
  if (!event) notFound();

  // Session already warm — grant (cache-hits user/event), pathname, module levels and
  // hackathon flag can share one wave.
  const [grant, pathname, levels, hackathonOn] = await Promise.all([
    getStaffEventGrant(eventId),
    headers().then((h) => h.get("x-pathname") || ""),
    moduleLevels(organizer_id, eventShellGateKeys(MODULE_MANIFESTS), eventId),
    eventIsHackathon(event),
  ]);

  // Every event tab passes through here. Owners, managers (department / club) and
  // collaborators pass assertOwnedEvent; staff and grantees get a StaffEventGrant. Anyone
  // else — e.g. another organizer opening this event under their own URL — gets a 404
  // (the proxy only guarantees the URL's organizer is the viewer, not who owns the event).
  if (!grant.isOwner && !grant.isStaff && !(await assertOwnedEvent(eventId))) notFound();

  const eventsListHref =
    current?.role === "department_admin"
      ? "/department/events"
      : current?.presidentOfOrgIds?.[0]
        ? `/clubs/${current.presidentOfOrgIds[0]}/events`
        : `/organizer/${organizer_id}/events`;

  const ev = `/organizer/${organizer_id}/events/${eventId}`;
  // Phase B: each module's manifest declares its tabs (label, path, order, gate). Gated
  // tabs stay while a module is read-only after a lapse (S4/S9).
  const tabs = buildEventTabs(
    MODULE_MANIFESTS,
    {
      takesRegistrations: event.requiresRegistration !== false,
      isHackathon: hackathonOn,
      levels,
    },
    ev,
  );
  const visibleTabs = tabs.filter((tab) => tabAllowedByGrant(grant, tab.value));
  const currentTab = eventTabFromPath(pathname, eventId);
  // Only staff grants may hide tabs; owners and non-staff keep full access.
  // Missing tab grant → overview (not a hard 404) so broken links stay usable.
  if (
    pathname &&
    grant.isStaff &&
    !tabAllowedByGrant(grant, currentTab) &&
    currentTab !== "overview"
  ) {
    redirect(ev);
  }

  // The event's identity lives here rather than in each of the six sections: they all
  // describe the same event, and when the tabs sat ABOVE the title they read as global
  // chrome — a peer of the sidebar rather than something scoped to this event. Order is
  // now where-you-are, what-you-are-looking-at, which-part-of-it.
  // The page padding lives here rather than in each of the six sections, and the
  // grey second surface is gone: every other screen in the product sits directly
  // on the canvas, so the event sections looked like a different app.
  // "14 Dec 2026 · UMT Campus, Lahore" under the title (Cobalt event header).
  const start = event.schedule?.startDate;
  const end = event.schedule?.endDate;
  const startLabel = formatDate(start);
  const endLabel = formatDate(end);
  const dateLabel =
    startLabel === "—"
      ? ""
      : endLabel !== "—" && endLabel !== startLabel
        ? `${startLabel} – ${endLabel}`
        : startLabel;
  const place = [event.location?.venueName, event.location?.city].filter(Boolean).join(", ");
  const meta = [dateLabel, place].filter(Boolean).join(" · ");

  return (
    <PageShell className="text-ink">
      <header className="mb-8 border-b border-line pb-0">
        <Breadcrumbs
          items={[{ label: "Events", href: eventsListHref }, { label: event?.title ?? "Event" }]}
        />

        <p className="mb-1.5 text-xs font-medium text-accent">Event dashboard</p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {event ? (
            <div className="shrink-0" suppressHydrationWarning>
              <EventHeaderMedia
                banner={event.bannerImage}
                gallery={event.galleryImages}
                title={event.title}
              />
            </div>
          ) : null}
          <Heading level={1} size="3xl" className="tracking-tight break-words sm:text-4xl">
            {event?.title ?? "Event"}
          </Heading>
          {/* Derived, not stored. event.status is written once at creation and
                        never updated, so a finished event would sit here reading
                        "Published" indefinitely. */}
          {event ? (
            <span suppressHydrationWarning>
              <StatusBadge
                status={eventLifecycle(event.status, event.schedule)}
                size="sm"
                marker="dot"
              />
            </span>
          ) : null}
          {event && grant.isOwner ? (
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {String(event.status).toLowerCase() !== "draft" ? (
                <Link
                  href={`/events/${eventId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass("secondary", "sm")}
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  Preview public page
                </Link>
              ) : null}
              {String(event.status).toLowerCase() === "draft" ? (
                <PublishEventForm
                  eventId={eventId}
                  organizerId={organizer_id}
                  returnTo={`/organizer/${organizer_id}/events/${eventId}`}
                />
              ) : null}
              <Link
                href={`/organizer/${organizer_id}/events/${eventId}/edit`}
                className={buttonClass("secondary", "sm")}
              >
                Edit event
              </Link>
              <Link
                href={`/organizer/${organizer_id}/events/${eventId}/pass`}
                className={buttonClass("secondary", "sm")}
              >
                Event Pass
              </Link>
              {/* Phase 6: F6 tracking links and F10 handover pack. */}
              <Link
                href={`/organizer/${organizer_id}/events/${eventId}/links`}
                className={buttonClass("secondary", "sm")}
              >
                Tracking links
              </Link>
              <Link
                href={`/organizer/${organizer_id}/events/${eventId}/handover`}
                className={buttonClass("secondary", "sm")}
              >
                Handover
              </Link>
              <ArchiveEventForm
                eventId={eventId}
                organizerId={organizer_id}
                title={event.title}
                returnTo={eventsListHref}
                archived={String(event.status).toLowerCase() === "archived"}
              />
              <DeleteEventForm
                eventId={eventId}
                organizerId={organizer_id}
                title={event.title}
                returnTo={eventsListHref}
              />
            </div>
          ) : null}
        </div>

        {meta ? (
          <p className="mt-1 pb-4 text-sm text-ink-soft sm:text-base">{meta}</p>
        ) : (
          <div className="pb-4" />
        )}

        <EventsTab tabs={visibleTabs} />
      </header>

      <div className="min-w-0">{children}</div>
    </PageShell>
  );
}
