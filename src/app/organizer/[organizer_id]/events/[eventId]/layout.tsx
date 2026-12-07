import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { EventsTab } from "@/src/shared_components/organizer/EventTab";
import { EventService } from "@/src/services/event.service";
import { StatusBadge } from "@/src/shared_components/ui/StatusBadge";
import { Breadcrumbs } from "@/src/shared_components/ui/Breadcrumbs";
import { eventLifecycle } from "@/src/lib/eventState";
import { AuthService } from "@/src/features/auth/authService";
import { DeleteEventForm } from "@/src/features/events/components/DeleteEventForm";
import { ArchiveEventForm } from "@/src/features/events/components/ArchiveEventForm";
import { PublishEventForm } from "@/src/features/events/components/PublishEventForm";
import { EventHeaderMedia } from "@/src/shared_components/organizer/EventHeaderMedia";
import { eventIsHackathon } from "@/src/features/hackathon/hackathon.service";
import {
  getModuleAccessLevel,
  hasModuleAccessMany,
} from "@/src/features/permissions/permissions.service";
import {
  eventTabFromPath,
  getStaffEventGrant,
  tabAllowedByGrant,
} from "@/src/features/hackathon/staffEventAccess";
import { buttonClass } from "@/src/lib/ui";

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

  // Session already warm — grant (cache-hits user/event), pathname, modules, and
  // hackathon flag can share one wave.
  const [grant, pathname, moduleAccess, hackathonOn, hackathonLevel] = await Promise.all([
    getStaffEventGrant(eventId),
    headers().then((h) => h.get("x-pathname") || ""),
    hasModuleAccessMany(organizer_id, ["certificates", "vendor_store"]),
    eventIsHackathon(event),
    getModuleAccessLevel(organizer_id, "hackathon_ops"),
  ]);
  // S9: tabs stay while a module is read-only after a lapse.
  const [certLevel, vendorLevel] = await Promise.all([
    moduleAccess.certificates ? "full" : getModuleAccessLevel(organizer_id, "certificates"),
    moduleAccess.vendor_store ? "full" : getModuleAccessLevel(organizer_id, "vendor_store"),
  ]);
  const certsOk = certLevel !== "none";
  const vendorsOk = vendorLevel !== "none";
  // S4: hackathon tabs follow the plan too — shown while the module is on or read-only.
  const hackathon = hackathonOn && hackathonLevel !== "none";

  const eventsListHref =
    current?.role === "department_admin"
      ? "/department/events"
      : current?.presidentOfOrgIds?.[0]
        ? `/clubs/${current.presidentOfOrgIds[0]}/events`
        : `/organizer/${organizer_id}/events`;

  const takesRegistrations = event.requiresRegistration !== false;
  const ev = `/organizer/${organizer_id}/events/${eventId}`;
  const tabs = [
    { label: "Overview", value: "overview", href: ev },
    ...(takesRegistrations
      ? [{ label: "Attendees", value: "attendees", href: `${ev}/attendees` }]
      : []),
    { label: "Team", value: "staff", href: `${ev}/staff` },
    { label: "Access", value: "access", href: `${ev}/access` },
    { label: "Agenda", value: "agenda", href: `${ev}/agenda` },
    { label: "Speakers", value: "speakers", href: `${ev}/speakers` },
    ...(vendorsOk ? [{ label: "Vendors", value: "vendors", href: `${ev}/vendors` }] : []),
    { label: "Sponsors", value: "sponsors", href: `${ev}/sponsors` },
    { label: "Expenses", value: "expenses", href: `${ev}/expenses` },
    ...(hackathon
      ? [
          { label: "Competitions", value: "competitions", href: `${ev}/competitions` },
          { label: "Phases & Tasks", value: "tasks", href: `${ev}/tasks` },
          { label: "Submissions", value: "submissions", href: `${ev}/submissions` },
          { label: "Scoreboard", value: "scoreboard", href: `${ev}/scoreboard` },
          { label: "Settings", value: "settings", href: `${ev}/settings` },
        ]
      : []),
    ...(certsOk
      ? [{ label: "Certificates", value: "certificates", href: `${ev}/certificates` }]
      : []),
    { label: "Files", value: "files", href: `${ev}/files` },
    { label: "Exports", value: "exports", href: `${ev}/exports` },
  ];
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
  return (
    <div className="px-4 py-8 text-ink sm:px-6 lg:px-8">
      <header className="mb-8 border-b border-line pb-0">
        <Breadcrumbs
          items={[{ label: "Events", href: eventsListHref }, { label: event?.title ?? "Event" }]}
        />

        <p className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-ink-soft">
          Event · Console
        </p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-2">
          {event ? (
            <div className="shrink-0" suppressHydrationWarning>
              <EventHeaderMedia
                banner={event.bannerImage}
                gallery={event.galleryImages}
                title={event.title}
              />
            </div>
          ) : null}
          <h1 className="font-display text-3xl tracking-tight break-words text-ink sm:text-4xl">
            {event?.title ?? "Event"}
          </h1>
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

        <EventsTab tabs={visibleTabs} />
      </header>

      <div className="min-w-0">{children}</div>
    </div>
  );
}
