import Link from "next/link";
import { Building2, GraduationCap, Users, ArrowLeft } from "lucide-react";
import { TeamCreator } from "./TeamCreator";
import { TeamRosterView } from "./TeamRosterView";
import type { OrgDoc, TeamWithMembers } from "../teamEngine.types";
import { Heading } from "@/src/shared_components/ui/Text";
import { Card } from "@/src/shared_components/ui/Card";

interface ClubDetailViewProps {
  club: OrgDoc;
  department: OrgDoc | null;
  committees: TeamWithMembers[];
  currentUserId?: string;
  isOwnerOrAdmin?: boolean;
  backHref?: string;
}

export function ClubDetailView({
  club,
  department,
  committees,
  currentUserId,
  isOwnerOrAdmin = false,
  backHref = "/admin/orgs",
}: ClubDetailViewProps) {
  return (
    <div className="space-y-8">
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Organizations
        </Link>
      </div>

      {/* Club Banner Card */}
      <Card radius="2xl" className="p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft0/10 text-primary dark:text-primary">
              <Building2 className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Heading level={1} size="2xl" className="font-bold">
                  {club.name}
                </Heading>
                <span className="rounded-md bg-primary-soft0/10 px-2 py-0.5 text-2xs font-semibold text-primary dark:text-primary">
                  Student Club
                </span>
              </div>
              {department && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-soft">
                  <GraduationCap className="h-3.5 w-3.5 text-series-2" />
                  Faculty / Dept: <span className="font-medium text-ink">{department.name}</span>
                </p>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* TeamCreator for Club Committees */}
      <TeamCreator
        contextType="club_committee"
        parentRef={club.id}
        orgId={club.id}
        title="Create Club Committee"
        subtitle="Organize your club into working committees (e.g. Executive Board, Media & PR, Event Operations, Finance)."
      />

      {/* List of committees */}
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <Heading level={3} size="lg" className="font-semibold">
            Club Committees ({committees.length})
          </Heading>
        </div>

        {committees.length === 0 ? (
          <Card radius="2xl" className="border-dashed p-10 text-center">
            <Users className="mx-auto h-8 w-8 text-ink-faint" />
            <h4 className="mt-3 font-display text-sm font-semibold text-ink">
              No committees created yet
            </h4>
            <p className="mt-1 text-xs text-ink-soft">
              Use the form above to set up the first committee for this club.
            </p>
          </Card>
        ) : (
          <div className="space-y-6">
            {committees.map((committee) => (
              <TeamRosterView
                key={committee.id}
                team={committee}
                currentUserId={currentUserId}
                isOrganizerOrAdmin={isOwnerOrAdmin}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
