import { getCertsOfEventByRegistration } from "@/src/features/certificates/server";
import { issueCertificatesAction } from "@/src/features/certificates/actions";
import { registrantIdentity } from "@/src/features/event_attendee";
import { emailCertificatesLegacy } from "@/src/features/certificates/actions";
import { rankTeamMembersForCertificates } from "@/src/features/certificates";
import { RegService } from "@/src/services/registeration.service";
import { UserService } from "@/src/services/user.service";
import CertificateIssuanceClient, { type AttendeeCertProp } from "./certificateClient";
import { StorageUsageBanner } from "@/src/features/files/server";
import { assertEventViewer } from "@/src/features/events/server";
import { ReadOnlyModuleBanner } from "@/src/features/permissions/ui";
import { notFound } from "next/navigation";
import { Heading } from "@/src/shared_components/ui/Text";

export const metadata = { title: "Certificates" };

export default async function CertificateIssuancePage({
  params,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
}) {
  const { organizer_id, eventId } = await params;

  // S9: a lapsed module stays readable (read-only window); actions still need full access.
  const owned = await assertEventViewer(eventId, "certificates");
  if (!owned) notFound();

  const { getEventModuleAccessLevel } = await import("@/src/features/permissions/server");
  const certLevel = await getEventModuleAccessLevel(organizer_id, eventId, "certificates");
  if (certLevel === "none") {
    const { LockedModulePanel } = await import("@/src/features/permissions/ui");
    return <LockedModulePanel moduleKey="certificates" />;
  }

  const { getModuleQuota } = await import("@/src/features/plans/server");
  const { QuotaNotice } = await import("@/src/features/plans/ui");
  const [regs, certQuota] = await Promise.all([
    RegService.getRegsOfEvent(eventId),
    getModuleQuota({ organizerId: organizer_id, kind: "certificates", eventId }),
  ]);

  const rankByReg = new Map<string, { teamName: string; competitionName?: string; rank: number }>();
  try {
    const { listTeamsOfEvent } = await import("@/src/features/hackathon/server");
    const teams = await listTeamsOfEvent(eventId);
    if (teams.length) {
      const trackIds = [...new Set(teams.map((t) => t.trackId).filter(Boolean))];
      const trackNames = new Map<string, string>();
      if (trackIds.length) {
        const { supabaseAdmin } = await import("@/data/supabase");
        const { TABLES } = await import("@/data/collections");
        const { data } = await supabaseAdmin
          .from(TABLES.HACKATHON_TRACKS)
          .select("id, name")
          .in("id", trackIds);
        for (const row of data ?? []) {
          trackNames.set(String(row.id), String(row.name || ""));
        }
      }
      const ranked = rankTeamMembersForCertificates(
        teams.map((t) => ({
          id: t.id,
          name: t.name,
          trackId: t.trackId,
          trackName: trackNames.get(t.trackId) || "",
          scores: t.scores,
          memberRegistrationIds: t.memberRegistrationIds,
          members: t.members,
        })),
      );
      for (const r of ranked) {
        rankByReg.set(r.registrationId, {
          teamName: r.teamName,
          competitionName: r.competitionName,
          rank: r.rank,
        });
      }
    }
  } catch {
    /* non-hackathon or soft-fail */
  }

  let attendeesWithData: AttendeeCertProp[] = [];
  if (regs.length) {
    const [usersById, certByRegistration] = await Promise.all([
      UserService.getUsersByIds(regs.map((r) => r.userId).filter(Boolean)),
      getCertsOfEventByRegistration(eventId),
    ]);

    attendeesWithData = regs
      .filter((r) => r.status !== "cancelled" && r.status !== "rejected")
      .map((r) => {
        const user = usersById.get(String(r.userId));
        const meta = rankByReg.get(r.registrationId);
        const confirmed =
          r.status === "confirmed" ||
          r.status === "checked_in" ||
          r.status === "attended" ||
          !!r.checkIn?.checkedIn;
        return {
          registrationId: r.registrationId,
          // Registration snapshot first: the linked account may be the organizer's own.
          name: registrantIdentity(r, user).name,
          email: registrantIdentity(r, user).email,
          checkedIn: !!r.checkIn?.checkedIn || r.status === "checked_in" || r.status === "attended",
          confirmed,
          certStatus: certByRegistration.get(r.registrationId) ?? null,
          teamName: meta?.teamName,
          competitionName: meta?.competitionName,
          rank: meta?.rank,
        };
      });
  }

  async function handleGenerateCertificates(
    selectedAttendeeIds: string[],
    roles: Record<string, string> = {},
    opts?: {
      archiveToDrive?: boolean;
      recipientMeta?: Record<
        string,
        { teamName?: string; competitionName?: string; rank?: string }
      >;
    },
  ) {
    "use server";
    const result = await issueCertificatesAction({
      eventId,
      registrationIds: selectedAttendeeIds,
      roles,
      recipientMeta: opts?.recipientMeta,
      archiveToDrive: opts?.archiveToDrive,
    });
    if (!result.ok) {
      return {
        success: false,
        count: 0,
        failedCount: 0,
        message: result.error.message,
        results: [],
      };
    }
    return {
      success: result.data.success,
      count: result.data.count,
      failedCount: result.data.failedCount,
      message: result.data.message,
      results: [...result.data.results],
    };
  }

  async function handleEmailCertificates(
    resend: boolean,
    opts?: {
      includeDriveLink?: boolean;
      acknowledgeDriveShareWarning?: boolean;
      connectionId?: string | null;
    },
  ) {
    "use server";
    return emailCertificatesLegacy(eventId, resend, opts);
  }

  const { listConnections } = await import("@/src/features/connections/server");
  const conns = await listConnections({
    ownerType: "user",
    ownerId: organizer_id,
    includeQuota: false,
  });
  const driveConnected = conns.some(
    (c) =>
      c.status === "active" &&
      (c.capabilities || []).some((cap) => cap.capability === "drive.files" && cap.enabled),
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="mb-1 text-xs font-medium text-ink-soft">Event · Certificates</p>
        <Heading level={2} size="xl">
          Certificates
        </Heading>
        <p className="mt-1 text-sm text-ink-soft">
          Issue and email credentials for registrants of this event.
        </p>
      </div>
      <StorageUsageBanner organizerId={organizer_id} />
      <QuotaNotice quota={certQuota} modulesHref={`/organizer/${organizer_id}/modules`} />
      {certLevel === "read" ? (
        <ReadOnlyModuleBanner
          moduleName="Certificates"
          modulesHref={`/organizer/${organizer_id}/modules`}
          what="issued certificates, verification and downloads"
        />
      ) : null}
      <CertificateIssuanceClient
        attendees={attendeesWithData}
        eventId={eventId}
        organizerId={organizer_id}
        driveConnected={driveConnected}
        hasScoreboardRanks={rankByReg.size > 0}
        onGenerateCertificates={handleGenerateCertificates}
        onEmailCertificates={handleEmailCertificates}
      />
    </div>
  );
}
