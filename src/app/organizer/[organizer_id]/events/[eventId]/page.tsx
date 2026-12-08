import { EventService } from "@/src/services/event.service";
import { EventModel } from "@/src/services/models/event.model";
import {
  CalendarDays,
  MapPin,
  Users,
  Clock,
  Ticket,
  Image as ImageIcon,
  FileText,
  UserCheck,
  Wallet,
  Gauge,
  ListChecks,
  Check,
} from "lucide-react";
import type { ReactNode } from "react";
import { MODULE_MANIFESTS } from "@/src/app/_shell/moduleRegistry.generated";
import { OverviewCards } from "@/src/app/_shell/overviewCards";
import { buildOverviewCards } from "@/src/lib/moduleShell";
import { DetailCard, InfoRow } from "@/src/shared_components/ui/DetailCard";
import Link from "next/link";
import { notFound } from "next/navigation";
import { assertEventActor, assertEventCheckInActor } from "@/src/features/events/server";
import { CheckInLookupBar } from "@/src/features/event_attendee/ui";
import { isVideoUrl } from "@/src/features/media";
import { toggleChecklistItem } from "@/src/features/events/actions";
import { RegService } from "@/src/services/registeration.service";
import { formatDate, formatTime, formatDateTime } from "@/src/lib/datetime";
import { formatCurrency } from "@/src/lib/money";
import { ShareRow } from "@/src/features/events/ui";
import { absoluteUrl, registrationPath } from "@/src/lib/appUrl";
import { getPublicEvent } from "@/src/features/registration/server";
import { eventAllowsGroups, occupancyCount } from "@/src/features/events";
import { eventIsHackathon, listTeamsOfEvent, listTracks } from "@/src/features/hackathon/server";
import { trackDueAmount } from "@/src/features/hackathon";
import { listRegistrationGroups } from "@/src/features/registration_groups/server";
import { MetricTile } from "@/src/shared_components/ui/MetricTile";
import { Meter } from "@/src/shared_components/ui/charts/Meter";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import { ImageLightbox } from "@/src/shared_components/ui/ImageLightbox";
import { RichDescription } from "@/src/shared_components/ui/RichDescription";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { staffCanAct, staffMayOpenTab } from "@/src/features/hackathon/server";
import { assertOwnedEvent } from "@/src/features/events/server";
import { hasModuleAccess } from "@/src/features/permissions/server";
import { eventNextStep } from "@/src/features/events";
import { eventLifecycle } from "@/src/lib/eventState";
import { buttonClass } from "@/src/lib/ui";
import { supabaseAdmin } from "@/data/supabase";
import { TABLES } from "@/data/collections";
import { isGoogleEmbedUrl, openInMapsHref } from "@/src/lib/mapsUrl";
import { accessTypeOf } from "@/src/features/access/server";
import { ACCESS_TYPE_META } from "@/src/features/access";
import {
  formatTrackFeeLine,
  hasLimitedCapacity,
  organizerHackathonAdmissionLabel,
  organizerTierAdmissionLabel,
  overviewAgendaSummary,
  overviewRegistrationWindow,
} from "@/src/features/events";
import { HackathonFeesHeroFact } from "@/src/features/events/ui";
import { TicketingService } from "@/src/features/ticketing/server";
import { Eyebrow } from "@/src/shared_components/ui/Text";

/**
 * One fact on the ink hero. Sits on --panel-bg, which stays dark in both themes,
 * so the white treatment here is correct in light and dark alike.
 */
const EMPTY_FACT = /^(nothing scheduled|not scheduled|not set|no registration|not priced|n\/a|—)$/i;

function HeroFact({
  icon,
  label,
  value,
  sub,
  subMultiline,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub?: string;
  /** When true, sub may wrap (e.g. per-competition fee list). */
  subMultiline?: boolean;
}) {
  const empty = EMPTY_FACT.test(value.trim());
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span
        className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/12 text-white ring-1 ring-white/20"
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-2xs uppercase tracking-wide text-white/55">{label}</dt>
        <dd
          className={`mt-0.5 truncate tabular-nums ${empty ? "text-sm italic font-normal text-white/45" : "text-base font-semibold text-white"}`}
        >
          {value}
        </dd>
        {sub ? (
          <dd
            className={`mt-0.5 text-xs text-white/50 tabular-nums ${subMultiline ? "whitespace-normal" : "truncate"}`}
          >
            {sub}
          </dd>
        ) : null}
      </div>
    </div>
  );
}

/** "21/07/2026" for a single day, "21/07/2026 – 24/07/2026" when it spans. */
function formatDateRange(start: unknown, end: unknown): string {
  const from = formatDate(start);
  const to = formatDate(end);
  if (from === "—") return to === "—" ? "Not scheduled" : to;
  if (to === "—" || to === from) return from;
  return `${from} – ${to}`;
}

/** "10:00 AM – 5:00 PM PKT". Returns undefined rather than an em dash so the
 *  sub-line disappears entirely when there is no time to show. */
function formatTimeRange(start: unknown, end: unknown, timezone?: string): string | undefined {
  const from = formatTime(start);
  const to = formatTime(end);
  if (from === "—") return undefined;
  const range = to === "—" ? from : `${from} – ${to}`;
  return timezone ? `${range} ${timezone}` : range;
}

export default async function EventDetailsPage({
  params,
}: {
  params: Promise<{ eventId: string; organizer_id: string }>;
}) {
  const { eventId, organizer_id } = await params;
  const owned = await assertEventActor(eventId, "overview");
  if (!owned) {
    // Check-in desk without overview access: the desk only — no metrics, revenue or roster.
    const desk = await assertEventCheckInActor(eventId);
    if (!desk) notFound();
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-ink-soft">
          Check attendees in by short code (AVO-XXXXXX), ticket token or email.
        </p>
        <CheckInLookupBar eventId={eventId} />
      </div>
    );
  }

  const event: EventModel | null = await EventService.getEventByID(eventId);
  if (!event) notFound();

  // Live metrics from registrations — parallel after ownership/event load.
  const [regs, teams, groups, shareable, hackathon, tracks, dbTiers, isOwner, deskOnly] =
    await Promise.all([
      RegService.getRegsOfEvent(eventId),
      listTeamsOfEvent(eventId).catch(() => []),
      eventAllowsGroups(event) ? listRegistrationGroups(eventId) : Promise.resolve([]),
      getPublicEvent(eventId),
      eventIsHackathon(event),
      listTracks(eventId).catch(() => []),
      TicketingService.listTiers(eventId).catch(() => []),
      // S4: owner, or staff allowed on the hackathon Settings tab, may switch it.
      assertOwnedEvent(eventId)
        .then((owned) => (owned ? true : staffCanAct(eventId, "settings")))
        .catch(() => false),
      // Staff who may check in but cannot open Attendees get the desk on the overview.
      staffMayOpenTab(eventId, "attendees").then(async (full) =>
        full ? false : Boolean(await assertEventCheckInActor(eventId)),
      ),
    ]);
  // Same seat rule as My Events, the public page and registration enforcement.
  const registrationsCount = occupancyCount({
    regs,
    isHackathon: hackathon,
    allowGroupRegistration: eventAllowsGroups(event),
    teams,
    groups,
  });
  const checkedIn = regs.filter((r) => r.status === "checked_in" || r.status === "attended").length;

  // S8: one contextual "what next" line (draft → publish, no sign-ups → share,
  // today → check in, finished → certificates).
  const [certsAvailable, certsIssued] = await Promise.all([
    hasModuleAccess(event.organizerId, "certificates").catch(() => false),
    supabaseAdmin
      .from(TABLES.CERTIFICATES)
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .then(
        (r) => r.count ?? 0,
        () => 0,
      ),
  ]);
  const nextStep = eventNextStep({
    base: `/organizer/${organizer_id}/events/${eventId}`,
    lifecycle: eventLifecycle(event.status, event.schedule),
    takesRegistrations: event.requiresRegistration !== false,
    registrations: registrationsCount,
    checkedIn,
    certificatesIssued: certsIssued,
    certificatesAvailable: certsAvailable,
  });
  const revenue = regs.reduce((sum, r) => sum + (r.payment?.amountPaid ?? 0), 0);

  const capacityPercent = getPercent(registrationsCount, event.capacity.totalSeats);
  const currency = event.pricing?.currency;
  const mapsHref = openInMapsHref(event.mapsUrl || event.mapUrl);
  const trackFees = tracks.map((t) => ({
    name: t.name,
    fee: trackDueAmount(t),
    currency: t.currency || currency,
    closes: t.registrationClosesAt || t.closesAt || null,
  }));
  const hackathonAdmission = organizerHackathonAdmissionLabel(trackFees, currency);
  const activeDbTiers = dbTiers.filter((t) => t.active !== false);
  const tierSource =
    activeDbTiers.length > 0
      ? activeDbTiers.map((t) => ({ price: t.price }))
      : event.pricing?.tiers || null;
  const tierAdmission = organizerTierAdmissionLabel({
    isFree: event.pricing?.isFree,
    priceOfTicket: event.PriceOfTicket,
    tiers: tierSource,
    currency,
  });
  const agendaHref = `/organizer/${organizer_id}/events/${eventId}/agenda`;
  const agendaSummary = overviewAgendaSummary(event.agenda);
  const accessType = accessTypeOf(event);
  const visibilityLabel = ACCESS_TYPE_META[accessType]?.label || accessType;
  const hasCapacity = hasLimitedCapacity(event.capacity.totalSeats);
  const registrationWindow = overviewRegistrationWindow({
    opens: event.registration?.registrationOpenDate,
    closes: event.registration?.registrationCloseDate,
  });
  const descriptionPlain = String(event.shortDescription || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const descriptionSnippet =
    descriptionPlain ||
    String(event.description || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 280) ||
    null;

  // Same gate the public page uses, so this link only appears when it actually
  // leads somewhere. getEventByID is cache()d, so asking again costs no read.
  // A registration link is worth showing whenever the event is open, whatever
  // its access type -- a private event's link is exactly the thing an organizer
  // needs to hand out, since the direct link is one of the ways in. Only a
  // draft, cancelled or finished event has no link worth copying.
  const takesRegistrations = event.requiresRegistration !== false;
  // Phase B: which module cards show (gates are checked inside each card).
  const shellCtx = { takesRegistrations, isHackathon: hackathon, levels: {}, isOwner };
  const registrationUrl =
    takesRegistrations && shareable ? await absoluteUrl(registrationPath(event.id)) : null;

  return (
    // No <main>, no page padding and no title here: the event layout renders all
    // of them, along with the breadcrumb, the status and the section tabs.
    <div className="mx-auto max-w-7xl space-y-4">
      {deskOnly ? <CheckInLookupBar eventId={eventId} /> : null}
      {nextStep ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-3"
        >
          <p className="text-sm text-ink">{nextStep.text}</p>
          <Link href={nextStep.href} className={buttonClass("secondary", "sm")}>
            {nextStep.cta}
          </Link>
        </div>
      ) : null}
      {/* Banner lives once in the layout header (EventHeaderMedia). Overview
                only shows orientation facts — no second hero image. */}
      {/* Card tone="panel" uses ink-panel / --panel-bg so the hero stays dark
                in both themes (bg-ink would invert in dark mode). */}
      <Card tone="panel">
        <CardBody className="flex min-w-0 flex-col justify-center gap-6 sm:!p-8">
          <div className="flex flex-wrap gap-1.5">
            {/* No language chip: event.service.ts hardcodes language: "en".
                            format is kept only when off the wizard's `physical` default. */}
            {[event.category, event.eventType, event.format !== "physical" ? event.format : null]
              .filter(Boolean)
              .map((chip) => (
                <span
                  key={String(chip)}
                  className="rounded-full border border-white/25 bg-white/14 px-2.5 py-1 text-2xs font-medium uppercase tracking-wide text-white"
                >
                  {chip}
                </span>
              ))}
          </div>

          <dl className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            <HeroFact
              icon={<CalendarDays size={18} />}
              label="When"
              value={formatDateRange(event.schedule?.startDate, event.schedule?.endDate)}
              sub={formatTimeRange(
                event.schedule?.startTime,
                event.schedule?.endTime,
                event.schedule?.timezone,
              )}
            />
            <HeroFact
              icon={<MapPin size={18} />}
              label="Where"
              value={event.location?.venueName || event.location?.city || "Not set"}
              sub={
                [event.location?.city, event.location?.country].filter(Boolean).join(", ") ||
                undefined
              }
            />
            {takesRegistrations && hackathon ? (
              trackFees.length ? (
                <HackathonFeesHeroFact
                  icon={<Ticket size={18} />}
                  label="Tickets"
                  value={hackathonAdmission}
                  lines={trackFees.map(formatTrackFeeLine)}
                />
              ) : (
                <HeroFact
                  icon={<Ticket size={18} />}
                  label="Tickets"
                  value={hackathonAdmission}
                  sub={registrationWindow ?? "Add competitions to set fees"}
                />
              )
            ) : (
              <HeroFact
                icon={<Ticket size={18} />}
                label={takesRegistrations ? "Tickets" : "Admission"}
                value={takesRegistrations ? tierAdmission : "No registration"}
                sub={
                  takesRegistrations
                    ? (registrationWindow ??
                      (event.registration?.requiresApproval ? "Approval required" : undefined))
                    : "This event does not take sign-ups"
                }
              />
            )}
            {agendaSummary ? (
              <Link
                href={agendaHref}
                className="min-w-0 rounded-lg outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <HeroFact
                  icon={<Users size={18} />}
                  label="Agenda"
                  value={agendaSummary.value}
                  sub={agendaSummary.sub}
                />
              </Link>
            ) : null}
          </dl>
          {mapsHref ? (
            <div className="pt-2">
              <a
                href={mapsHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex text-sm font-semibold text-white underline decoration-white/40 underline-offset-2 hover:decoration-white"
              >
                Open in Maps
              </a>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* The attendees tab tells organizers to "share the event's registration
                link", and until now there was nowhere to get one: the publish success
                screen showed it once, on publish day, and never again. */}
      {registrationUrl && (
        <span id="registration-link" className="block scroll-mt-24" aria-hidden="true" />
      )}
      {registrationUrl && (
        <Card title="Registration link">
          <CardBody>
            <p className="text-sm text-ink-soft">
              Anyone with this link can register. No account needed.
            </p>
            <p className="mt-4 truncate rounded-lg border border-line bg-muted px-3 py-2 font-mono text-xs text-ink">
              {registrationUrl}
            </p>
            <div className="mt-4">
              <ShareRow eventUrl={registrationUrl} eventTitle={event.title} />
            </div>
          </CardBody>
        </Card>
      )}

      {/* The fourth tile used to be "Avg. Rating 4.8 / Based on 142 reviews" over a
                five-bar chart hardcoded to [45,62,74,100,68]. Neither number came from
                anywhere; an invented figure on an organizer's own event is worse than none. */}
      {/* Was four bare figures on a divided band. "Registrations 340 / 500" and
                "Capacity filled 68%" were two tiles saying the same thing in different
                units, so the meter absorbs both and the freed tile carries the seats
                still available — the number an organizer is actually deciding on. */}
      {takesRegistrations ? (
        <Card
          tone="raised"
          className={`grid grid-cols-1 overflow-hidden ${hasCapacity ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}
        >
          <MetricTile
            label={teams.length ? "Team registrations" : "Registrations"}
            value={`${registrationsCount}`}
            icon={<Users className="h-4 w-4" />}
            iconTone="info"
            sublabel={
              hasCapacity
                ? `${capacityPercent}% of ${event.capacity.totalSeats} seats`
                : "Unlimited capacity"
            }
          >
            {hasCapacity ? (
              <Meter
                label="Capacity filled"
                value={registrationsCount}
                max={event.capacity.totalSeats}
              />
            ) : null}
          </MetricTile>
          {hasCapacity ? (
            <MetricTile
              label="Seats left"
              value={`${Math.max(0, event.capacity.totalSeats - registrationsCount)}`}
              icon={<Gauge className="h-4 w-4" />}
              iconTone="neutral"
              sublabel="Against configured capacity"
            />
          ) : null}
          <MetricTile
            label="Checked in"
            value={`${checkedIn}`}
            icon={<UserCheck className="h-4 w-4" />}
            iconTone="success"
            sublabel={
              registrationsCount > 0
                ? `${Math.round((checkedIn / registrationsCount) * 100)}% of registrations`
                : "Nobody registered yet"
            }
          />
          <MetricTile
            label="Revenue"
            value={formatCurrency(revenue, currency, "—")}
            icon={<Wallet className="h-4 w-4" />}
            iconTone="warning"
            sublabel="Amounts actually paid"
          />
        </Card>
      ) : null}

      {/* Phase B: module cards come from manifests (overviewCards); each module loads its own data. */}
      <OverviewCards
        cards={buildOverviewCards(MODULE_MANIFESTS, shellCtx, "full")}
        eventId={eventId}
        organizerId={organizer_id}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <DetailCard icon={<Clock size={16} />} title="Schedule">
              <div className="space-y-5">
                <InfoRow label="Start date" value={formatDate(event.schedule?.startDate)} />
                <InfoRow label="End date" value={formatDate(event.schedule?.endDate)} />
                <InfoRow label="Start time" value={formatTime(event.schedule?.startTime)} />
                <InfoRow label="End time" value={formatTime(event.schedule?.endTime)} />
                <InfoRow label="Timezone" value={event.schedule?.timezone} />
                <InfoRow label="Recurring" value={event.schedule?.isRecurring ? "Yes" : "No"} />
              </div>
            </DetailCard>

            <DetailCard icon={<MapPin size={16} />} title="Location">
              <div className="space-y-5">
                <InfoRow label="Venue" value={event.location?.venueName} />
                <InfoRow label="Address" value={event.location?.address} />
                <InfoRow label="City" value={event.location?.city} />
                <InfoRow label="Country" value={event.location?.country} />
                <InfoRow label="Platform" value={event.location?.meetingPlatform} />
                {(() => {
                  const mapsHref = openInMapsHref(event.mapsUrl || event.mapUrl);
                  if (!mapsHref) return null;
                  return (
                    <div className="space-y-3">
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex text-sm font-semibold text-ink underline"
                      >
                        Open in Maps
                      </a>
                      {isGoogleEmbedUrl(mapsHref) ? (
                        <iframe
                          title="Venue map"
                          src={mapsHref}
                          className="h-40 w-full rounded-xl border border-line"
                        />
                      ) : null}
                    </div>
                  );
                })()}
              </div>
            </DetailCard>

            {takesRegistrations && hasCapacity ? (
              <DetailCard icon={<Users size={16} />} title="Capacity">
                {(() => {
                  const total = Number(event.capacity.totalSeats) || 0;
                  const reserved = registrationsCount;
                  const available = Math.max(0, total - reserved);
                  return (
                    <div className="space-y-5">
                      <InfoRow label="Total seats" value={total.toLocaleString("en-US")} />
                      <InfoRow label="Reserved seats" value={reserved.toLocaleString("en-US")} />
                      <InfoRow label="Available seats" value={available.toLocaleString("en-US")} />
                    </div>
                  );
                })()}
              </DetailCard>
            ) : null}

            <DetailCard icon={<FileText size={16} />} title="Key details">
              <div className="space-y-5">
                <InfoRow
                  label="Dates"
                  value={formatDateRange(event.schedule?.startDate, event.schedule?.endDate)}
                />
                <InfoRow
                  label="Registration window"
                  value={takesRegistrations ? registrationWindow || "Not set" : "Registration off"}
                />
                <InfoRow
                  label="Venue"
                  value={
                    [event.location?.venueName, event.location?.address, event.location?.city]
                      .filter(Boolean)
                      .join(" · ") || "Not set"
                  }
                />
                <InfoRow label="Format" value={event.format || "—"} />
                <InfoRow label="Category" value={event.category || "—"} />
                <InfoRow label="Visibility" value={visibilityLabel} />
                <InfoRow label="Description" value={descriptionSnippet || "Not set"} />
                <InfoRow
                  label={hackathon ? "Competitions" : "Tickets"}
                  value={
                    hackathon
                      ? tracks.length
                        ? `${tracks.length} · ${hackathonAdmission}`
                        : "None yet"
                      : takesRegistrations
                        ? tierAdmission
                        : "—"
                  }
                />
                <InfoRow
                  label="Agenda"
                  value={
                    agendaSummary
                      ? `${agendaSummary.value}${agendaSummary.sub ? ` · ${agendaSummary.sub.replace(" · Open Agenda", "")}` : ""}`
                      : "Nothing scheduled"
                  }
                />
              </div>
            </DetailCard>

            {takesRegistrations ? (
              <DetailCard icon={<UserCheck size={16} />} title="Registration">
                <div className="space-y-5">
                  <InfoRow
                    label="Opens"
                    value={formatDate(event.registration?.registrationOpenDate)}
                  />
                  <InfoRow
                    label="Closes"
                    value={formatDate(event.registration?.registrationCloseDate)}
                  />
                  <InfoRow
                    label="Requires approval"
                    value={event.registration?.requiresApproval ? "Yes" : "No"}
                  />
                </div>
              </DetailCard>
            ) : null}
          </div>

          {takesRegistrations ? (
            <DetailCard icon={<Ticket size={16} />} title="Pricing and tickets">
              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
                <div className="space-y-5">
                  <InfoRow label="Free event" value={event.pricing?.isFree ? "Yes" : "No"} />
                  <InfoRow label="Currency" value={event.pricing?.currency} />
                  {(event.pricing?.studentDiscount?.enabled ||
                    event.pricing?.groupDiscount?.enabled) && (
                    <div className="space-y-1 border-t border-line pt-4">
                      <Eyebrow>Available discounts</Eyebrow>
                      {event.pricing?.studentDiscount?.enabled && (
                        <p className="mt-0.5 text-sm text-ink tabular-nums">
                          Student: {event.pricing.studentDiscount.percentage}% off
                        </p>
                      )}
                      {event.pricing?.groupDiscount?.enabled && (
                        <p className="mt-0.5 text-sm text-ink tabular-nums">
                          Group ({event.pricing.groupDiscount.minGroupSize}+):{" "}
                          {event.pricing.groupDiscount.percentage}% off
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <Eyebrow className="mb-3">Ticket tiers</Eyebrow>
                  {event.pricing?.tiers?.length ? (
                    <ul className="space-y-3">
                      {event.pricing.tiers.map((tier, index) => (
                        <Card as="li" className="p-4" key={index}>
                          <Eyebrow>{tier.name}</Eyebrow>
                          <p className="mt-0.5 text-base font-medium text-ink tabular-nums">
                            {formatCurrency(tier.price, currency)}
                          </p>
                          <p className="text-xs text-ink-soft tabular-nums">
                            Until {formatDate(tier.availableUntil)} • {tier.seats} seats
                          </p>
                        </Card>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      size="sm"
                      icon={<Ticket className="h-8 w-8" />}
                      title="No ticket tiers"
                      description="Add a tier in the event editor to sell seats at more than one price."
                      className="rounded-xl"
                    />
                  )}
                </div>
              </div>
            </DetailCard>
          ) : null}

          {event.description && descriptionSnippet ? (
            <DetailCard icon={<FileText size={16} />} title="Full description">
              <div className="max-w-prose space-y-4">
                <RichDescription
                  html={event.description}
                  className="text-base leading-relaxed text-ink"
                />
              </div>
            </DetailCard>
          ) : null}

          {event.categoryFields && Object.keys(event.categoryFields).length ? (
            <DetailCard icon={<FileText size={16} />} title={`${event.category} details`}>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {Object.entries(event.categoryFields).map(([key, value]) => (
                  <InfoRow
                    key={key}
                    label={humanizeFieldId(key)}
                    value={
                      typeof value === "boolean" ? (value ? "Yes" : "No") : String(value || "")
                    }
                  />
                ))}
              </div>
            </DetailCard>
          ) : null}

          {event.checklist?.length ? (
            <DetailCard icon={<ListChecks size={16} />} title="Checklist">
              <p className="mb-4 text-xs text-ink-soft tabular-nums">
                {event.checklist.filter((c) => c.done).length} of {event.checklist.length} done
                {" · "}suggested for {event.eventType || "this format"}
              </p>
              <ul className="space-y-1">
                {event.checklist.map((item, index) => (
                  <li key={`${index}-${item.label}`}>
                    {/* A form per row rather than a client component:
                                            the page stays a Server Component and this
                                            works with JS off. */}
                    <form action={toggleChecklistItem}>
                      <input type="hidden" name="eventId" value={eventId} />
                      <input type="hidden" name="index" value={index} />
                      <button
                        type="submit"
                        aria-pressed={item.done}
                        className="flex w-full items-start gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-xs border ${
                            item.done ? "border-ink bg-ink text-ink-invert" : "border-line-loud"
                          }`}
                        >
                          {item.done ? <Check className="h-3 w-3" /> : null}
                        </span>
                        <span
                          className={`text-sm ${item.done ? "text-ink-soft line-through" : "text-ink"}`}
                        >
                          {item.label}
                        </span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </DetailCard>
          ) : null}
        </div>

        <div className="space-y-4">
          <OverviewCards
            cards={buildOverviewCards(MODULE_MANIFESTS, shellCtx, "side")}
            eventId={eventId}
            organizerId={organizer_id}
          />

          <DetailCard icon={<Clock size={16} />} title="Timestamps">
            <div className="space-y-5">
              <InfoRow label="Created at" value={formatDateTime(event.createdAt)} />
              <InfoRow label="Updated at" value={formatDateTime(event.updatedAt)} />
              <InfoRow
                label="Event start"
                value={
                  event.schedule?.startDate
                    ? `${formatDate(event.schedule.startDate)}, ${formatTime(event.schedule.startTime)}`
                    : "N/A"
                }
              />
              <InfoRow
                label="Event end"
                value={
                  event.schedule?.endDate
                    ? `${formatDate(event.schedule.endDate)}, ${formatTime(event.schedule.endTime)}`
                    : "N/A"
                }
              />
            </div>
          </DetailCard>

          {event.galleryImages && event.galleryImages.length > 0 && (
            <DetailCard icon={<ImageIcon size={16} />} title="Gallery">
              <div className="grid grid-cols-2 gap-3">
                {event.galleryImages.map((url: string, i: number) => (
                  <div
                    key={i}
                    className="relative aspect-square overflow-hidden rounded-xl bg-muted"
                  >
                    {isVideoUrl(url) ? (
                      <video src={url} controls className="h-full w-full object-cover" />
                    ) : (
                      // Same need as the banner: a gallery cropped square
                      // to a quarter-width tile is a thumbnail, not a view
                      // of the picture. Videos already have their own
                      // fullscreen control, so they are left alone.
                      <ImageLightbox
                        src={url}
                        alt={`Gallery image ${i + 1}`}
                        className="h-full w-full"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                      </ImageLightbox>
                    )}
                  </div>
                ))}
              </div>
            </DetailCard>
          )}

          {event.promoVideoUrl && (
            <DetailCard icon={<ImageIcon size={16} />} title="Promo video">
              {isVideoUrl(event.promoVideoUrl) ? (
                <video src={event.promoVideoUrl} controls className="w-full rounded-xl bg-panel" />
              ) : (
                <a
                  href={event.promoVideoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-ink hover:underline"
                >
                  Watch promo video
                </a>
              )}
            </DetailCard>
          )}
        </div>
      </div>
    </div>
  );
}

function getPercent(value: number, total: number) {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

/**
 * "cuisine-type" -> "Cuisine type". The stored key is a slug of the admin's
 * label, and the label itself is not copied onto the event -- so this rebuilds
 * something readable rather than adding a second copy that can drift.
 */
function humanizeFieldId(fieldId: string): string {
  const words = fieldId.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
