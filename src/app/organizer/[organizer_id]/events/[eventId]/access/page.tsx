import { notFound } from "next/navigation";
import { revealEventAccessCode } from "@/src/lib/eventAccessCode";
import { Mail } from "lucide-react";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { DataTable, CellStack, type Column } from "@/src/shared_components/ui/DataTable";
import { StatusBadge } from "@/src/shared_components/ui/StatusBadge";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import { ConfirmSubmit } from "@/src/shared_components/ui/ConfirmDialog";
import { buttonClass } from "@/src/lib/ui";
import { formatDate } from "@/src/lib/datetime";
import { absoluteUrl } from "@/src/lib/appUrl";
import { eventPath } from "@/src/lib/readableUrls.server";
import { assertEventViewer, assertOwnedEvent } from "@/src/features/events/server";
import { LockedModulePanel } from "@/src/features/permissions/ui";
import { getEventGuestList, accessTypeOf } from "@/src/features/access/server";
import { AccessSettingsForm } from "@/src/features/access/ui";
import { GuestListPanel } from "@/src/features/access/ui";
import { HowAccessWorks } from "@/src/features/access/ui";
import { GuestEmailComposer } from "@/src/features/access/ui";
import { removeGuest, revokeInvite } from "@/src/features/access/actions";
import {
  inviteDisplayStatus,
  type EventInvite,
  type InviteDisplayStatus,
} from "@/src/features/access";
import { eventIsHackathon } from "@/src/features/hackathon/server";
import { TiersPromosOnAccess } from "@/src/features/ticketing/server";
import { requireConnectedSender } from "@/src/features/email/server";
import Link from "next/link";
import { Heading } from "@/src/shared_components/ui/Text";
import {
  getSeatTimerSettings,
  listActiveFields,
  selfServiceFor,
} from "@/src/features/registration/server";
import { SelfServiceSettingsForm } from "@/src/features/registration/ui";
import { resolveIanaTimeZone, toEventLocalInput } from "@/src/lib/datetime";

const SS_SKIP = new Set(["name", "email", "payment_screenshot"]);

export const metadata = { title: "Access" };

function statusBadgeProps(status: InviteDisplayStatus): {
  status: "confirmed" | "in_progress" | "pending" | "cancelled" | "rejected";
  label: string;
} {
  switch (status) {
    case "registered":
      return { status: "confirmed", label: "Registered" };
    case "opened":
      return { status: "in_progress", label: "Opened" };
    case "expired":
      return { status: "cancelled", label: "Expired" };
    case "revoked":
      return { status: "rejected", label: "Revoked" };
    case "not_registered":
      return { status: "pending", label: "Not registered" };
    default:
      return { status: "pending", label: "Pending" };
  }
}

export default async function EventAccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
  searchParams?: Promise<{ e?: string; ok?: string }>;
}) {
  const { eventId, organizer_id } = await params;
  const sp = searchParams ? await searchParams : {};

  // Phase E: Invites & Access follows the plan. Read-only during a lapse window (writes
  // re-check in the actions); the owner sees the locked panel once it is off.
  const event = await assertEventViewer(eventId, "access");
  if (!event) {
    if (await assertOwnedEvent(eventId)) return <LockedModulePanel moduleKey="access_control" />;
    notFound();
  }

  // F7: self-service settings and the questions attendees could be allowed to change.
  const [selfService, formFieldsForSs] = await Promise.all([
    selfServiceFor(eventId),
    listActiveFields(eventId).catch(() => []),
  ]);
  const selfServiceCandidates = [
    { key: "phone", label: "Phone" },
    ...formFieldsForSs
      .filter((f) => !f.isSystem && !f.archivedAt && !SS_SKIP.has(f.key))
      .map((f) => ({ key: f.key, label: f.label })),
  ];

  const [guests, origin, sender] = await Promise.all([
    getEventGuestList(eventId),
    eventPath(eventId).then((p) => absoluteUrl(p)),
    requireConnectedSender(event.organizerId, { eventId }),
  ]);

  const accessType = accessTypeOf(event);
  const showWhitelistTools =
    accessType === "private" || accessType === "hybrid" || accessType === "tiered";
  const showInviteTools = accessType === "invite_only" || accessType === "tiered";
  const showGuests = showWhitelistTools || showInviteTools;
  const showGatedNote = accessType === "hybrid";
  const guestKinds: Array<"whitelist" | "invite"> = [
    ...(showWhitelistTools ? (["whitelist"] as const) : []),
    ...(showInviteTools ? (["invite"] as const) : []),
  ];

  const whitelist = guests.filter((g) => g.kind === "whitelist");
  const invites = guests.filter((g) => g.kind === "invite");
  const registered = guests.filter((g) => g.registeredAt).length;
  const opened = invites.filter((g) => g.openedAt && !g.registeredAt).length;

  const whitelistColumns: Column<EventInvite>[] = [
    {
      key: "who",
      header: "Guest",
      width: "w-[40%] max-w-0",
      cell: (g) => <CellStack primary={g.email} secondary={g.name || undefined} />,
    },
    {
      key: "tier",
      header: "Tier",
      cell: (g) => g.tier || "—",
    },
    {
      key: "state",
      header: "Status",
      cell: (g) => {
        const props = statusBadgeProps(inviteDisplayStatus(g));
        return <StatusBadge status={props.status} label={props.label} size="sm" />;
      },
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (g) => (
        <form action={removeGuest}>
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="guestId" value={g.id} />
          <ConfirmSubmit
            title={`Remove ${g.email}?`}
            description="They will no longer be able to register, unless the event is open to everyone."
            confirmLabel="Remove guest"
            className={buttonClass("destructive", "sm")}
          >
            Remove
          </ConfirmSubmit>
        </form>
      ),
    },
  ];

  const inviteColumns: Column<EventInvite>[] = [
    {
      key: "who",
      header: "Guest",
      width: "w-[28%] max-w-0",
      cell: (g) => <CellStack primary={g.email} secondary={g.name || undefined} />,
    },
    ...(accessType === "tiered"
      ? [
          {
            key: "tier",
            header: "Tier",
            cell: (g: EventInvite) => g.tier || "—",
          } satisfies Column<EventInvite>,
        ]
      : []),
    {
      key: "state",
      header: "Status",
      cell: (g) => {
        const props = statusBadgeProps(inviteDisplayStatus(g));
        return <StatusBadge status={props.status} label={props.label} size="sm" />;
      },
    },
    {
      key: "limits",
      header: "Expiry",
      cell: (g) =>
        [g.expiresAt ? `Expires ${formatDate(g.expiresAt)}` : "", g.singleUse ? "Single use" : ""]
          .filter(Boolean)
          .join(" · ") || "—",
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (g) => {
        const display = inviteDisplayStatus(g);
        const link = g.token ? `${origin}?invite=${g.token}` : null;
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {link && display !== "revoked" ? (
              <code className="max-w-40 truncate rounded bg-muted px-1.5 py-0.5 text-xs text-ink-soft">
                {link}
              </code>
            ) : null}
            {display !== "revoked" && display !== "registered" ? (
              <form action={revokeInvite}>
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="guestId" value={g.id} />
                <ConfirmSubmit
                  title={`Revoke invite for ${g.email}?`}
                  description="Their invite link stops working immediately. Anyone who already registered keeps their place."
                  confirmLabel="Revoke invite"
                  className={buttonClass("secondary", "sm")}
                >
                  Revoke
                </ConfirmSubmit>
              </form>
            ) : null}
            <form action={removeGuest}>
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="guestId" value={g.id} />
              <ConfirmSubmit
                title={`Delete ${g.email}?`}
                description="Removes the row from the list entirely."
                confirmLabel="Delete"
                className={buttonClass("destructive", "sm")}
              >
                Delete
              </ConfirmSubmit>
            </form>
          </div>
        );
      },
    },
  ];

  const hackathon = await eventIsHackathon(event);
  const showTiersPromos = event.requiresRegistration !== false;
  let step = 1;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="mb-1 text-xs font-medium text-ink-soft">Event · Access & ticketing</p>
        <Heading level={2} size="xl">
          Access
        </Heading>
        <p className="mt-1 text-sm text-ink-soft">
          Who can register, guest lists, and ticket SKUs for this event.
        </p>
      </div>

      <HowAccessWorks />

      <Card title={`Step ${step++} — Access settings`}>
        <CardBody>
          <AccessSettingsForm
            eventId={eventId}
            visibility={accessType}
            accessCode={await revealEventAccessCode(eventId)}
            access={event.access}
            {...await getSeatTimerSettings(eventId).then((t) => ({
              paymentHoldHours: t.holdHours,
              waitlistClaimHours: t.claimHours,
            }))}
          />
          {showGatedNote ? (
            <p className="mt-3 text-xs text-ink-soft">
              Hybrid: pick gated tiers in the form above. Guests unlock those tiers via whitelist or
              access code; a validated invite link also unlocks them.
            </p>
          ) : null}
          <p className="mt-4 text-xs text-ink-soft">
            Custom registration questions live on the{" "}
            <Link
              href={`/organizer/${organizer_id}/events/${eventId}/attendees`}
              className="underline underline-offset-2"
            >
              Attendees
            </Link>{" "}
            tab (Registration form).
          </p>
        </CardBody>
      </Card>

      {/* F7: attendees edit their own details / pass their ticket on. */}
      <Card title="Attendee self-service">
        <CardBody>
          <SelfServiceSettingsForm
            eventId={eventId}
            settings={selfService}
            lockLocal={
              selfService.lockAt
                ? toEventLocalInput(
                    selfService.lockAt,
                    resolveIanaTimeZone(event.schedule?.timezone),
                  )
                : ""
            }
            candidates={selfServiceCandidates}
          />
        </CardBody>
      </Card>

      {showGuests ? (
        <Card
          title={`Step ${step++} — ${
            showInviteTools && !showWhitelistTools
              ? "Invites"
              : showWhitelistTools && !showInviteTools
                ? "Whitelist"
                : "Guests"
          }`}
        >
          <CardBody>
            <GuestListPanel eventId={eventId} kinds={guestKinds} />
          </CardBody>
        </Card>
      ) : null}

      {showGuests ? (
        <Card title={`Step ${step++} — Email guests`}>
          <CardBody>
            <GuestEmailComposer
              eventId={eventId}
              organizerId={event.organizerId}
              eventUrl={origin}
              guests={guests.map((g) => ({
                id: g.id,
                email: g.email,
                name: g.name,
                kind: g.kind,
                token: g.token,
                openedAt: g.openedAt,
                registeredAt: g.registeredAt,
                revokedAt: g.revokedAt,
                expiresAt: g.expiresAt,
                singleUse: g.singleUse,
              }))}
              senderConnected={!!sender.connected}
            />
          </CardBody>
        </Card>
      ) : null}

      {showTiersPromos ? (
        <TiersPromosOnAccess
          eventId={eventId}
          organizerId={organizer_id}
          error={sp.e}
          success={sp.ok}
          isHackathon={hackathon}
          title={`Step ${step++} — Tiers & promos`}
        />
      ) : null}

      {showWhitelistTools ? (
        <Card
          title="Whitelist"
          action={
            <span className="text-xs text-ink-soft tabular-nums">
              {whitelist.length} total · {whitelist.filter((g) => g.registeredAt).length} registered
            </span>
          }
        >
          <DataTable
            caption="Whitelist entries"
            rows={whitelist}
            columns={whitelistColumns}
            getKey={(g) => g.id}
            empty={
              <div className="p-6">
                <EmptyState
                  icon={<Mail size={28} />}
                  title="No whitelist yet"
                  description="Add addresses that may register for this event."
                />
              </div>
            }
          />
        </Card>
      ) : null}

      {showInviteTools ? (
        <Card
          title="Invite links"
          action={
            <span className="text-xs text-ink-soft tabular-nums">
              {invites.length} total · {opened} opened · {registered} registered
            </span>
          }
        >
          <div className="border-b border-line px-5 py-3 text-xs text-ink-soft">
            Pending → Opened → Registered. Expired and revoked are derived at read.
          </div>
          <DataTable
            caption="Invite links"
            rows={invites}
            columns={inviteColumns}
            getKey={(g) => g.id}
            empty={
              <div className="p-6">
                <EmptyState
                  icon={<Mail size={28} />}
                  title="No invites yet"
                  description="Create personal invite links you can track and revoke."
                />
              </div>
            }
          />
        </Card>
      ) : null}
    </div>
  );
}
