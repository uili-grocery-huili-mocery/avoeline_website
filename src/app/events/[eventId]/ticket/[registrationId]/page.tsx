import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Clock, Download, Flag, X } from "lucide-react";
import {
  getPublicEvent,
  getRegistrationById,
  isPaidEvent,
  listActiveFields,
  selfServiceFor,
} from "@/src/features/registration/server";
import { selfServiceLocked, ticketTransferBlock } from "@/src/lib/selfService.logic";
import { AgendaService, sessionsForTier } from "@/src/features/agendas/server";
import { StatusBadge } from "@/src/shared_components/ui/StatusBadge";
import { formatDate, formatDateMedium, formatTime } from "@/src/lib/datetime";
import { formatCurrency } from "@/src/lib/money";
import { buttonClass } from "@/src/lib/ui";
import {
  eventIsHackathon,
  getTrack,
  listTracks,
  teamsForRegistration,
} from "@/src/features/hackathon/server";
import { eventLifecycle } from "@/src/lib/eventState";
import { TicketFeedbackForm } from "@/src/features/analytics/ui";
import { TicketCalendarMenu } from "@/src/features/registration/ui";
import {
  CopyShortCode,
  EditMyDetailsForm,
  ShareCardLinks,
  TransferTicketForm,
  type EditableField,
} from "@/src/features/registration/ui";
import { canShareAttending } from "@/src/lib/shareCard.logic";
import {
  owesWithoutProof as owesWithoutProofOf,
  paymentDeadlineLine,
} from "@/src/lib/paymentHold.logic";
import { claimDeadlineLine, hasOpenClaim } from "@/src/lib/waitlistClaim.logic";
import { KeepSeatButton } from "@/src/features/access/ui";
import {
  registrationDisplayCode,
  ticketHeroCopy,
  ticketHeroState,
  ticketShowsQr,
  whatHappensNextLine,
} from "@/src/features/registration";
import { RegService } from "@/src/services/registeration.service";
import { EventService } from "@/src/services/event.service";
import { Heading } from "@/src/shared_components/ui/Text";
import { Card } from "@/src/shared_components/ui/Card";

export const metadata = {
  title: "Your ticket — Avoeline",
};

/**
 * Attendee ticket (capability URL = registration UUID). Short code is display-only.
 */
export default async function TicketPage({
  params,
}: {
  params: Promise<{ eventId: string; registrationId: string }>;
}) {
  const { eventId, registrationId } = await params;

  const [registration, event] = await Promise.all([
    getRegistrationById(registrationId),
    getPublicEvent(eventId),
  ]);

  if (!registration || !event || registration.eventId !== event.id) notFound();

  const [fullEvent, selfService, formFields] = await Promise.all([
    EventService.getEventByID(eventId).catch(() => null),
    selfServiceFor(event.id),
    listActiveFields(event.id).catch(() => []),
  ]);
  // F7: what this person may change or pass on, as the organizer set it.
  const holdsPlace = canShareAttending(registration.status);
  const ssLocked = selfServiceLocked(selfService);
  const editableFields: EditableField[] =
    holdsPlace && !ssLocked
      ? selfService.editableKeys.flatMap((key) => {
          if (key === "phone") {
            return [
              {
                key,
                label: "Phone",
                value: registration.attendee?.phone || "",
                type: "text",
                options: [],
              },
            ];
          }
          const f = formFields.find((x) => x.key === key && !x.archivedAt);
          if (!f) return [];
          const v = registration.customResponses?.[key];
          return [
            {
              key,
              label: f.label,
              value: v == null ? "" : String(v),
              type: String(f.type),
              options: f.options ?? [],
            },
          ];
        })
      : [];
  const canTransfer =
    ticketTransferBlock({
      settings: selfService,
      status: registration.status,
      checkedIn: Boolean(registration.checkIn?.checkedIn),
      inTeam: Boolean(registration.groupId || registration.hackathonRole),
    }) === null;
  const lockLabel = selfService.lockAt
    ? `You can change these until ${new Date(selfService.lockAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" })}.`
    : undefined;
  const attendeeName = registration.attendee?.name || "Attendee";
  const hero = ticketHeroState(registration.status);
  const copy = ticketHeroCopy(registration.status, event.title, registration.waitlistPosition);
  const showQr = ticketShowsQr(registration.status);
  const shortCode = registrationDisplayCode(registration.shortCode);
  const qrImageSrc = showQr ? registration.qrCode?.imageUrl || "" : "";
  const paid = fullEvent ? isPaidEvent(fullEvent) : Number(registration.finalPrice || 0) > 0;
  const requiresApproval = Boolean(
    fullEvent?.approvalRequired ?? fullEvent?.access?.requiresApproval,
  );
  const owesWithoutProof = owesWithoutProofOf(registration);
  const deadlineLine = owesWithoutProof
    ? paymentDeadlineLine(registration.paymentDueAt, event.schedule?.timezone)
    : "";
  // F9: promoted from the waitlist into a free seat — must be kept before the deadline.
  const claimOpen = registration.status === "confirmed" && hasOpenClaim(registration.claimDueAt);
  const claimLine = claimOpen
    ? claimDeadlineLine(registration.claimDueAt, event.schedule?.timezone)
    : "";
  const nextLine = whatHappensNextLine({
    status: registration.status,
    isFree: !paid,
    requiresApproval,
  });

  const hackathon = await eventIsHackathon(event);
  const preferredTrack = registration.hackathonTrackId
    ? await getTrack(registration.hackathonTrackId)
    : null;
  const tracks = hackathon ? await listTracks(event.id) : [];
  const teams = hackathon ? await teamsForRegistration(registration.registrationId) : [];
  const team = teams.find((t) => t.eventId === event.id) || teams[0] || null;
  const teamAccessCode = team?.accessCode ?? null;
  const isLead = registration.hackathonRole === "team_lead" || registration.groupRole === "lead";

  let memberTickets: Array<{
    name: string;
    shortCode: string;
    qrImageSrc: string;
    isSelf: boolean;
  }> = [];
  if (showQr && isLead && team?.memberRegistrationIds?.length) {
    const regs = await RegService.getRegsByIds(team.memberRegistrationIds).catch(() => []);
    memberTickets = regs
      .filter((r) => r.eventId === event.id)
      .map((r) => ({
        name: r.attendee?.name || "Member",
        shortCode: registrationDisplayCode(r.shortCode),
        qrImageSrc: r.qrCode?.imageUrl || "",
        isSelf: r.registrationId === registration.registrationId,
      }));
  }

  const sessions = sessionsForTier(
    await AgendaService.getSessionsByEventId(eventId),
    registration.tier,
  );

  const HeroIcon =
    hero === "confirmed" ? Check : hero === "rejected" || hero === "cancelled" ? X : Clock;

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col items-center text-center">
        <span
          className={`mb-6 flex size-14 items-center justify-center rounded-full ${
            hero === "confirmed"
              ? "bg-ink text-ink-invert"
              : hero === "rejected" || hero === "cancelled"
                ? "bg-muted text-ink-soft"
                : "bg-muted text-ink"
          }`}
          aria-hidden="true"
        >
          <HeroIcon className="h-7 w-7" strokeWidth={hero === "confirmed" ? 3 : 2} />
        </span>

        <Heading level={1} size="2xl">
          {copy.title}
        </Heading>
        <p className="mt-2 max-w-md text-sm text-ink-soft">{copy.note}</p>
        <div className="mt-5">
          <TicketCalendarMenu
            registrationStatus={registration.status}
            event={{
              id: event.id,
              title: event.title,
              shortDescription: event.shortDescription || "",
              schedule: {
                startDate: event.schedule?.startDate || "",
                endDate: event.schedule?.endDate || event.schedule?.startDate || "",
                startTime: event.schedule?.startTime || "",
                endTime: event.schedule?.endTime || "",
                timezone: event.schedule?.timezone || "Asia/Karachi",
                formatLabel: String(event.format || ""),
              },
              location: {
                venueName: event.location?.venueName || "",
                address: event.location?.address || "",
                city: event.location?.city || "",
                mapsUrl: event.mapsUrl || event.mapUrl || "",
              },
              sharePath: `/events/${event.id}`,
            }}
          />
        </div>
      </div>

      <Card as="section" radius="2xl" className="mt-8 p-6">
        <Heading level={2} size="base">
          Details
        </Heading>
        <dl className="mt-4 space-y-3 text-sm">
          <Detail label="Event" value={event.title} />
          <Detail
            label="When"
            value={`${formatDateMedium(event.schedule?.startDate)} · ${formatTime(event.schedule?.startTime)}${
              event.schedule?.timezone ? ` (${event.schedule.timezone})` : ""
            }`}
          />
          <Detail
            label="Venue"
            value={
              [event.location?.venueName, event.location?.city].filter(Boolean).join(", ") || "—"
            }
          />
          <Detail label="Ticket" value={registration.pricingTier || "—"} />
          {preferredTrack ? <Detail label="Competition" value={preferredTrack.name} /> : null}
          <Detail
            label="Price"
            value={formatCurrency(
              registration.finalPrice,
              registration.payment?.currency || "PKR",
              "Free",
            )}
          />
          <div className="flex items-start justify-between gap-4">
            <dt className="text-ink-soft">Status</dt>
            <dd>
              <StatusBadge status={registration.status} size="sm" />
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-ink-soft">Short code</dt>
            <dd>
              <CopyShortCode code={shortCode === "—" ? "" : shortCode} />
            </dd>
          </div>
        </dl>
      </Card>

      {editableFields.length ? (
        <Card as="section" radius="2xl" className="mt-6 p-6">
          <Heading level={2} size="base">
            Edit my details
          </Heading>
          <EditMyDetailsForm
            eventId={event.id}
            registrationId={registration.registrationId}
            fields={editableFields}
            lockLabel={lockLabel}
          />
        </Card>
      ) : null}

      {canTransfer ? (
        <Card as="section" radius="2xl" className="mt-6 p-6">
          <Heading level={2} size="base">
            Pass on my ticket
          </Heading>
          <p className="mt-2 text-sm text-ink-soft">
            Can&rsquo;t make it? Give your place to someone else.
          </p>
          <TransferTicketForm eventId={event.id} registrationId={registration.registrationId} />
        </Card>
      ) : null}

      {canShareAttending(registration.status) ? (
        <Card as="section" radius="2xl" className="mt-6 p-6">
          <Heading level={2} size="base">
            Tell people you&rsquo;re going
          </Heading>
          <p className="mt-2 text-sm text-ink-soft">
            A picture for Instagram, WhatsApp or LinkedIn with the event name, date and banner.
          </p>
          <ShareCardLinks
            basePath={`/events/${event.id}/ticket/${registration.registrationId}/share-card`}
            fileStem={
              String(event.title || "event")
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "")
                .slice(0, 60) || "event"
            }
          />
        </Card>
      ) : null}

      <Card as="section" radius="2xl" className="mt-6 p-6">
        <Heading level={2} size="base">
          What happens next
        </Heading>
        <p className="mt-2 text-sm text-ink-soft">{nextLine}</p>
        {claimLine ? (
          <div className="mt-4 rounded-lg border border-warning-line bg-warning-soft px-4 py-3 text-sm text-ink">
            <p className="font-medium">{claimLine}</p>
            <KeepSeatButton eventId={event.id} registrationId={registration.registrationId} />
          </div>
        ) : null}
        {owesWithoutProof && shortCode !== "—" ? (
          // F2: the payment code to quote on the bank transfer, and the seat deadline.
          <div className="mt-4 rounded-lg border border-warning-line bg-warning-soft px-4 py-3 text-sm text-ink">
            <p className="flex flex-wrap items-center gap-2">
              <span>Write this code in your transfer note:</span>
              <CopyShortCode code={shortCode} />
            </p>
            {deadlineLine ? <p className="mt-2 font-medium">{deadlineLine}</p> : null}
          </div>
        ) : null}
      </Card>

      {showQr && qrImageSrc ? (
        <Card as="section" radius="2xl" className="mt-6 p-6">
          <Heading level={2} size="base">
            Your QR
          </Heading>
          <div className="mt-4 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrImageSrc}
              alt={`Entry QR code for ${attendeeName}`}
              className="size-56 rounded-xl bg-white p-3"
            />
            <a
              href={qrImageSrc}
              download={`${shortCode || "ticket"}-qr.png`}
              className={`${buttonClass("secondary", "sm")} mt-4`}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download QR
            </a>
            <p className="mt-3 text-xs text-ink-soft">Show this at the entrance.</p>
          </div>
        </Card>
      ) : null}

      {team && (team.name || preferredTrack) ? (
        <Card as="section" radius="2xl" className="mt-6 p-6">
          <Heading level={2} size="base">
            Team
          </Heading>
          <dl className="mt-3 space-y-2 text-sm">
            {team.name ? <Detail label="Team" value={team.name} /> : null}
            {preferredTrack ? <Detail label="Competition" value={preferredTrack.name} /> : null}
          </dl>
          {memberTickets.length ? (
            <ul className="mt-6 space-y-6">
              {memberTickets.map((m) => (
                <li
                  key={m.shortCode + m.name}
                  className="border-t border-line pt-4 first:border-0 first:pt-0"
                >
                  <p className="text-sm font-medium text-ink">
                    {m.name}
                    {m.isSelf ? " (you)" : ""}
                  </p>
                  <p className="mt-1 font-mono text-xs text-ink-soft">{m.shortCode}</p>
                  {m.qrImageSrc ? (
                    <div className="mt-3 flex flex-col items-start gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.qrImageSrc}
                        alt={`QR for ${m.name}`}
                        className="size-40 rounded-xl bg-white p-2"
                      />
                      <a
                        href={m.qrImageSrc}
                        download={`${m.shortCode || "member"}-qr.png`}
                        className={buttonClass("ghost", "sm")}
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download
                      </a>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}

      {sessions.length ? (
        <Card as="section" radius="2xl" className="mt-8 p-6">
          <Heading level={2} size="base">
            Your schedule
            {registration.tier ? (
              <span className="ml-2 text-2xs font-medium uppercase text-ink-soft">
                {registration.tier}
              </span>
            ) : null}
          </Heading>
          <ul className="mt-4 space-y-3">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex gap-4 border-b border-line pb-3 last:border-b-0 last:pb-0"
              >
                <div className="w-28 shrink-0 text-xs text-ink-soft tabular-nums">
                  <span className="block text-ink">{formatTime(session.startTime)}</span>
                  <span>{formatDate(session.date)}</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{session.title}</p>
                  <p className="text-xs text-ink-soft">{session.location}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {(() => {
        const life = eventLifecycle(event.status, event.schedule);
        const showFeedback =
          (life === "completed" || life === "ongoing") &&
          !["cancelled", "rejected"].includes(registration.status);
        if (!showFeedback) return null;
        return (
          <TicketFeedbackForm
            eventId={event.id}
            registrationId={registration.registrationId}
            alreadySubmitted={Boolean(registration.feedbackSubmitted)}
          />
        );
      })()}

      {hackathon && tracks.length ? (
        <Card as="section" radius="2xl" className="mt-8 p-6">
          <Heading level={2} size="base" className="flex items-center gap-2">
            <Flag className="h-4 w-4" aria-hidden="true" />
            Hackathon dashboard
          </Heading>
          {hero === "confirmed" && teamAccessCode ? (
            <p className="mt-2 text-sm text-ink-soft">
              Your team access code is ready. Anyone on the team can use it at the enter page.
            </p>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">
              Your team is registered. The organizer will share one team access code after approval
              and payment confirmation.
            </p>
          )}
          <p className="mt-4">
            <Link href={`/events/${event.id}/enter`} className={buttonClass("primary", "sm")}>
              Enter access code
            </Link>
          </p>
        </Card>
      ) : null}

      <p className="mt-6 text-center text-xs text-ink-soft">
        Keep this link — it is the only way back to your ticket.
      </p>
    </main>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-ink-soft">{label}</dt>
      <dd className="min-w-0 break-words text-right text-ink">{value}</dd>
    </div>
  );
}
