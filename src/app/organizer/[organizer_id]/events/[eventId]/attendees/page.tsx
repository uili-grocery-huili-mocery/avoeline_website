import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { registrantIdentity } from "@/src/features/event_attendee";
import { eventIsHackathon, listTeamsOfEvent, listTracks } from "@/src/features/hackathon/server";
import { AssignLeftoverTeams } from "@/src/features/hackathon/ui";
import { AssignCompetitionsPanel } from "@/src/features/hackathon/ui";
import { hackathonDashPath } from "@/src/features/hackathon";
import {
  AttendeeService,
  emptyAttendeeForUser,
  userFromRegistration,
} from "@/src/features/event_attendee/server";
import { AttendeeClientSide } from "@/src/features/event_attendee/ui";
import type { AttendeeClientSideProp } from "@/src/features/event_attendee";
import { RegService } from "@/src/services/registeration.service";
import { EventService } from "@/src/services/event.service";
import { UserService } from "@/src/services/user.service";
import { Registration } from "@/src/services/models/reg.type";
import {
  getSignedUrlsByPath,
  CERTIFICATES_BUCKET,
  PAYMENT_SCREENSHOTS_BUCKET,
} from "@/data/supabase";
import {
  duplicateProofsForEvent,
  fieldsToCustomForm,
  listAllFields,
} from "@/src/features/registration/server";
import { exportEventSheetAction } from "@/src/features/exports/actions";
import { promoteFromWaitlist } from "@/src/features/access/actions";
import { maybeRevealHackathonAccessCodes } from "@/src/features/hackathon/server";
import { maybeAutoEventEmail, listEventEmailTemplates } from "@/src/features/event_attendee/server";
import { occupyingGroupRegs, occupyingHackathonRegs } from "@/src/features/registration";
import { assertEventActor } from "@/src/features/events/server";
import { listRegistrationGroups } from "@/src/features/registration_groups/server";
import { teamFeeDisplay } from "@/src/features/event_attendee";
import { trackDueAmount } from "@/src/features/hackathon";
import { hasActiveOrganizerEmailConnection } from "@/src/features/email/server";
import { AttendeeImportPanel } from "@/src/features/event_attendee/ui";
import { parseScheduleDateTime } from "@/src/lib/datetime";
import { listConnections } from "@/src/features/connections/server";
import { StorageUsageBanner } from "@/src/features/files/server";
import { DeskOfflineList } from "@/src/features/event_attendee/ui";
import { paidForEvent } from "@/src/features/plans/server";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import Link from "next/link";
import { buttonClass } from "@/src/lib/ui";
import { canShareAttending } from "@/src/lib/shareCard.logic";
import { RegistrationQuestionsCard } from "@/src/features/registration/server";
import { getSheetSyncForEvent } from "@/src/features/connections/server";
import { listPhasesForEvent } from "@/src/features/hackathon/server";
import { joinCodeValidUntilIso } from "@/src/features/hackathon";

/** F8: the offline desk list is removed 6 hours after the event ends (or in a day). */
function deskListExpiry(eventEndsAtIso: string | null): string {
  const base = eventEndsAtIso ? Date.parse(eventEndsAtIso) : NaN;
  return new Date(
    Number.isFinite(base) ? base + 6 * 3_600_000 : Date.now() + 86_400_000,
  ).toISOString();
}

export const metadata = { title: "Attendees" };

export default async function AttendeesPage({
  params,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
}) {
  const resolvedParams = await params;
  const event_id = resolvedParams.eventId;
  const organizer_id = resolvedParams.organizer_id;

  // Core row is enough for access / registration / schedule gates (no fat children).
  const eventForAccess = await EventService.getEventCore(event_id);
  if (!eventForAccess) {
    notFound();
  }

  // AUTH-B: ACL before registration PII.
  if (!(await assertEventActor(event_id, "attendees"))) {
    redirect("/access-denied?reason=unauthorized_attendee_list");
  }

  if (eventForAccess.requiresRegistration === false) {
    redirect(
      (await eventIsHackathon(eventForAccess))
        ? hackathonDashPath(eventForAccess.organizerId, event_id)
        : `/organizer/${eventForAccess.organizerId}/events/${event_id}`,
    );
  }

  const eventEndsAtIso =
    parseScheduleDateTime(
      eventForAccess.schedule?.endDate ?? eventForAccess.schedule?.startDate,
      eventForAccess.schedule?.endTime,
    )?.toISOString() ?? null;

  const isHackathon = await eventIsHackathon(eventForAccess);
  // F8: badges are an Event Pass / Pro / Campus feature; the desk list expires with the event.
  const badgesAllowed = await paidForEvent(eventForAccess.organizerId, event_id);
  const deskExpiresAt = deskListExpiry(eventEndsAtIso);
  const groupRegistration = !isHackathon && !!eventForAccess.registration?.groupRegistration;

  const [
    regs,
    sheetConnected,
    hackTracks,
    hackTeams,
    regGroups,
    emailTemplates,
    allFormFields,
    emailConnected,
    phases,
  ] = await Promise.all([
    RegService.getRegsOfEvent(event_id),
    (async () => {
      const conns = await listConnections({
        ownerType: "user",
        ownerId: eventForAccess.organizerId,
      });
      const drive = conns.some((c) =>
        c.capabilities.some((cap) => cap.capability === "drive.files" && cap.enabled),
      );
      if (!drive) return false;
      const syncs = await getSheetSyncForEvent(event_id);
      return syncs.length > 0;
    })(),
    isHackathon ? listTracks(event_id) : Promise.resolve([]),
    isHackathon ? listTeamsOfEvent(event_id) : Promise.resolve([]),
    groupRegistration ? listRegistrationGroups(event_id) : Promise.resolve([]),
    listEventEmailTemplates(event_id),
    listAllFields(event_id).catch(() => []),
    hasActiveOrganizerEmailConnection(eventForAccess.organizerId),
    isHackathon ? listPhasesForEvent(event_id).catch(() => []) : Promise.resolve([]),
  ]);

  const handle_reg_status = async (registeration: Registration) => {
    "use server";
    if (!(await assertEventActor(event_id, "attendees"))) {
      throw new Error("You cannot update registrations for that event.");
    }
    await RegService.updateReg(registeration);

    // Cancelling or rejecting releases a seat, and there are no background
    // jobs here, so promotion has to be a consequence of the write that made
    // room. Never throws -- a failed promotion must not look like a failed
    // status change.
    if (registeration.status === "cancelled" || registeration.status === "rejected") {
      await promoteFromWaitlist(event_id);
    }

    await maybeRevealHackathonAccessCodes(registeration.registrationId);
    await maybeAutoEventEmail(registeration.registrationId);
    revalidatePath(`/organizer/${eventForAccess.organizerId}/events/${event_id}/attendees`);
    revalidatePath(`/organizer/${eventForAccess.organizerId}/events/${event_id}`);
  };

  // No padding and no event title here: the event layout renders both, and this
  // page's job is the Attendees section of it.
  // Bound here so the client never sees an event id it could swap; the action
  // re-checks ownership regardless.
  const handle_export = async () => {
    "use server";
    return exportEventSheetAction({ eventId: event_id, kind: "attendees", format: "xlsx" });
  };

  const joinValidUntilIso = joinCodeValidUntilIso({
    eventEndsAtIso,
    phaseCloses: phases.map((p) => p.closes_at || p.ends_at || null),
  });

  const userIds = regs.map((r) => r.userId).filter(Boolean);
  const checkInActorIds = [
    ...new Set(
      regs
        .map((r) => r.checkIn?.checkedInBy)
        .filter((id): id is string => Boolean(id && String(id).trim())),
    ),
  ];
  const allUserIds = [...new Set([...userIds, ...checkInActorIds])];

  const proofPaths = regs.map((r) => r.payment?.proofPath).filter((p): p is string => !!p);
  const legacyProofs = proofPaths.filter(
    (p) =>
      !p.startsWith("registration/") &&
      !p.startsWith("file:") &&
      !p.startsWith("drive:") &&
      !p.startsWith("/api/files/") &&
      !p.includes("drive.google.com/"),
  );
  const regProofs = proofPaths.filter((p) => p.startsWith("registration/"));
  const { storedFileIdFromProofPath } = await import("@/src/features/event_attendee");
  const { getStoredFilesByIds } = await import("@/src/features/files/server");
  const fileIds = [
    ...new Set(
      proofPaths.map((p) => storedFileIdFromProofPath(p)).filter((id): id is string => Boolean(id)),
    ),
  ];

  const keysWithData = new Set<string>();
  for (const r of regs) {
    const answers = r.customResponses || {};
    for (const [k, v] of Object.entries(answers)) {
      if (v != null && String(v).trim() !== "") keysWithData.add(k);
    }
  }
  const fileKeys = new Set(
    allFormFields
      .filter((f) => f.type === "file" && (!f.archivedAt || keysWithData.has(f.key)))
      .map((f) => f.key),
  );
  const answerFilePaths: string[] = [];
  for (const r of regs) {
    const answers = r.customResponses || {};
    for (const key of fileKeys) {
      const val = answers[key];
      if (typeof val === "string" && val.startsWith("registration/")) answerFilePaths.push(val);
    }
  }
  const extraProofPaths = [
    ...regGroups.map((g) => g.paymentProofPath).filter((p): p is string => !!p),
    ...hackTeams.map((t) => t.feeProofPath).filter((p): p is string => !!p),
  ];

  const [
    usersById,
    attendeesByUser,
    signedLegacy,
    signedReg,
    storedFiles,
    answerFileUrls,
    extraSigned,
  ] = await Promise.all([
    allUserIds.length ? UserService.getUsersByIds(allUserIds) : Promise.resolve(new Map()),
    userIds.length
      ? AttendeeService.getAttendeeProfilesByUserIds(userIds)
      : Promise.resolve(new Map()),
    getSignedUrlsByPath(CERTIFICATES_BUCKET, legacyProofs),
    getSignedUrlsByPath(PAYMENT_SCREENSHOTS_BUCKET, regProofs),
    getStoredFilesByIds(fileIds),
    getSignedUrlsByPath(PAYMENT_SCREENSHOTS_BUCKET, answerFilePaths),
    getSignedUrlsByPath(CERTIFICATES_BUCKET, extraProofPaths),
  ]);

  const storedById = new Map(storedFiles.map((f) => [f.id, f]));
  const proofUrls = new Map<string, string>();
  const proofDriveUrls = new Map<string, string>();
  for (const r of regs) {
    const path = r.payment?.proofPath;
    if (!path) continue;
    if (path.startsWith("file:") || path.startsWith("/api/files/")) {
      const fid = storedFileIdFromProofPath(path);
      if (fid) {
        proofUrls.set(r.registrationId, `/api/files/${fid}`);
        const sf = storedById.get(fid);
        const web = sf?.provider === "drive" ? String(sf.extra?.webUrl || "") : "";
        if (web) proofDriveUrls.set(r.registrationId, web);
      }
      continue;
    }
    if (path.startsWith("drive:") || path.includes("drive.google.com/")) {
      continue;
    }
    const url = signedReg.get(path) ?? signedLegacy.get(path);
    if (url) proofUrls.set(r.registrationId, url);
  }

  const answerFilesByReg = new Map<string, Record<string, string>>();
  for (const r of regs) {
    const answers = r.customResponses || {};
    const map: Record<string, string> = {};
    for (const key of fileKeys) {
      const val = answers[key];
      if (typeof val === "string" && answerFileUrls.has(val)) map[key] = answerFileUrls.get(val)!;
    }
    if (Object.keys(map).length) answerFilesByReg.set(r.registrationId, map);
  }

  // F1: same proof file or transaction ID on another registration of this organizer.
  const duplicateProofs = await duplicateProofsForEvent(eventForAccess.organizerId, event_id);
  // F8: what the offline desk list keeps — name, short code, tier, checked in. Nothing else.
  const deskRows = regs
    .filter((r) => canShareAttending(r.status))
    .map((r) => ({
      n: r.attendee?.name || "—",
      c: r.shortCode || "",
      t: r.pricingTier || r.tier || "General",
      in: Boolean(r.checkIn?.checkedIn),
    }))
    .sort((a, b) => a.n.localeCompare(b.n, "en", { sensitivity: "base" }));

  const attendeesWithUsers: AttendeeClientSideProp[] = regs.map((register) => ({
    a:
      attendeesByUser.get(String(register.userId)) ?? emptyAttendeeForUser(String(register.userId)),
    user: usersById.get(String(register.userId)) ?? userFromRegistration(register),
    register,
    proofUrl: proofUrls.get(register.registrationId) ?? null,
    proofDriveUrl: proofDriveUrls.get(register.registrationId) ?? null,
    answerFileUrls: answerFilesByReg.get(register.registrationId) ?? null,
    duplicateProof: duplicateProofs.get(register.registrationId),
  }));

  const checkInByNames: Record<string, string> = {};
  for (const id of checkInActorIds) {
    const u = usersById.get(id);
    const name = u?.profile?.fullName || u?.email || "";
    if (name) checkInByNames[id] = name;
  }

  const formQuestions =
    allFormFields.length > 0
      ? fieldsToCustomForm(
          allFormFields.filter((f) => {
            if (["name", "email", "phone"].includes(f.key)) return false;
            if (!f.archivedAt) return true;
            return keysWithData.has(f.key);
          }),
        )
      : (eventForAccess.registration?.customForm ?? []);

  const teamedIds = new Set(hackTeams.flatMap((t) => t.members.map((m) => m.registrationId)));
  const leftover = attendeesWithUsers.filter((row) => !teamedIds.has(row.register.registrationId));
  const assignReturn = hackathonDashPath(eventForAccess.organizerId, event_id, "attendees");
  // P11: people not on a team, for "Assign to competitions".
  const assignPeople = leftover
    .filter((row) => !["cancelled", "rejected"].includes(String(row.register.status)))
    .map((row) => ({
      registrationId: row.register.registrationId,
      name: registrantIdentity(row.register, row.user).name,
      email: registrantIdentity(row.register, row.user).email,
      status: String(row.register.status),
      trackId: row.register.hackathonTrackId || null,
      answers: (row.register.customResponses || {}) as Record<string, unknown>,
    }));

  const groups = groupRegistration
    ? regGroups.map((g) => {
        const members = attendeesWithUsers.filter((row) =>
          g.memberIds.includes(row.register.registrationId),
        );
        const lead =
          members.find((m) => m.register.registrationId === g.leadRegistrationId) ?? members[0];
        const proofUrl =
          lead?.proofUrl ??
          (g.paymentProofPath ? (extraSigned.get(g.paymentProofPath) ?? null) : null);
        const fee = teamFeeDisplay({
          leadAmount: lead?.register.finalPrice,
          leadPayment: lead?.register.payment?.paymentStatus ?? g.paymentStatus,
        });
        return {
          id: g.id,
          name: g.groupName,
          members,
          payment: fee.payment,
          accessCode: undefined,
          amount: fee.amount,
          currency: lead?.register.payment?.currency || "PKR",
          proofUrl,
        };
      })
    : undefined;

  const teams = isHackathon
    ? hackTeams.map((t) => {
        const leadId =
          t.members.find((m) => m.isOwner)?.registrationId ?? t.members[0]?.registrationId ?? null;
        const lead = attendeesWithUsers.find((row) => row.register.registrationId === leadId);
        const path = t.feeProofPath || lead?.register.payment?.proofPath;
        const proofUrl = path ? (extraSigned.get(path) ?? lead?.proofUrl ?? null) : null;
        const track = hackTracks.find((tr) => tr.id === t.trackId);
        const fee = teamFeeDisplay({
          feeStatus: t.feeStatus,
          trackFee: track ? trackDueAmount(track) : 0,
          leadAmount: lead?.register.finalPrice,
          leadPayment: lead?.register.payment?.paymentStatus,
        });
        return {
          id: t.id,
          name: t.name,
          trackName: track?.name ?? "Competition",
          accessCode: t.accessCode,
          joinCode: t.joinCode || null,
          memberIds: t.memberRegistrationIds,
          leadId,
          payment: fee.payment,
          feeStatus: t.feeStatus,
          amount: fee.amount,
          currency: lead?.register.payment?.currency || "PKR",
          proofUrl,
          trackId: t.trackId,
          eliminated: t.eliminatedAtRound != null,
          joinCodeRevoked: Boolean(t.joinCodeRevoked),
        };
      })
    : undefined;

  const isFreeEvent =
    eventForAccess.pricing?.isFree === true || Number(eventForAccess.PriceOfTicket ?? 0) <= 0;

  return (
    <>
      <StorageUsageBanner organizerId={eventForAccess.organizerId} />
      <AttendeeClientSide
        attendees={attendeesWithUsers}
        handle_reg_status={handle_reg_status}
        onExport={handle_export}
        occupyingCount={
          isHackathon
            ? occupyingHackathonRegs(regs, hackTeams).length
            : groupRegistration
              ? occupyingGroupRegs(regs, regGroups).length
              : undefined
        }
        defaultGrouped={isHackathon || groupRegistration}
        groups={groups}
        requiresApproval={!!eventForAccess?.access?.requiresApproval}
        eventId={event_id}
        organizerId={eventForAccess.organizerId}
        emailTemplates={emailTemplates}
        questions={formQuestions}
        teams={teams}
        isFree={isFreeEvent}
        emailConnectionMissing={!emailConnected}
        sheetsConnected={sheetConnected}
        exportsHref={`/organizer/${organizer_id}/events/${event_id}/exports`}
        eventEndsAtIso={joinValidUntilIso || eventEndsAtIso}
        checkInByNames={checkInByNames}
        registrationForm={<RegistrationQuestionsCard eventId={event_id} bare />}
        importPanel={<AttendeeImportPanel eventId={event_id} />}
        extra={
          <>
            {/* F8 / F11: desk tools and reports. */}
            <Card title="Desk and reports" className="mb-6">
              <CardBody className="space-y-5">
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/organizer/${organizer_id}/events/${event_id}/attendance`}
                    className={buttonClass("secondary", "sm")}
                  >
                    Attendance report
                  </Link>
                  <a
                    href={`/organizer/${organizer_id}/events/${event_id}/attendees/guest-list`}
                    target="_blank"
                    rel="noopener"
                    className={buttonClass("secondary", "sm")}
                  >
                    Print guest list
                  </a>
                  {badgesAllowed ? (
                    <>
                      <a
                        href={`/organizer/${organizer_id}/events/${event_id}/attendees/badges?layout=a6`}
                        className={buttonClass("secondary", "sm")}
                      >
                        Badges (A6)
                      </a>
                      <a
                        href={`/organizer/${organizer_id}/events/${event_id}/attendees/badges?layout=a4x8`}
                        className={buttonClass("secondary", "sm")}
                      >
                        Badges (8 on A4)
                      </a>
                    </>
                  ) : (
                    <span className="self-center text-xs text-ink-soft">
                      Badges come with Event Pass, Pro and Campus.
                    </span>
                  )}
                </div>
                <DeskOfflineList
                  eventId={event_id}
                  title={eventForAccess.title || "Event"}
                  expiresAt={deskExpiresAt}
                  rows={deskRows}
                />
              </CardBody>
            </Card>
            {isHackathon ? (
              <>
                <AssignCompetitionsPanel
                  eventId={event_id}
                  tracks={hackTracks.map((t) => ({ id: t.id, name: t.name }))}
                  people={assignPeople}
                  questions={formQuestions.map((q) => ({ fieldId: q.fieldId, label: q.label }))}
                />
                <AssignLeftoverTeams
                  eventId={event_id}
                  returnTo={assignReturn}
                  leftover={leftover}
                  tracks={hackTracks.map((t) => ({
                    id: t.id,
                    name: t.name,
                    maxTeamSize: t.maxTeamSize,
                  }))}
                  teams={hackTeams.map((t) => ({
                    id: t.id,
                    name: t.name,
                    trackId: t.trackId,
                    size: t.members.length,
                    maxTeamSize: t.maxTeamSize,
                  }))}
                />
              </>
            ) : null}
          </>
        }
      />
    </>
  );
}
