import { formatDate } from "@/src/lib/datetime";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Users, Key } from "lucide-react";
import { AuthService } from "@/src/features/auth/server";
import { TeamEngineService } from "@/src/features/teams/server";
import { TeamRosterView } from "@/src/features/teams/ui";
import { buttonClass } from "@/src/lib/ui";
import type { TeamWithMembers } from "@/src/features/teams";
import { Heading } from "@/src/shared_components/ui/Text";
import { Card } from "@/src/shared_components/ui/Card";

export const metadata = {
  title: "My Teams — Avoeline",
};

export default async function MyTeamsPage() {
  const user = await AuthService.getCurrentUser();
  if (!user?.userId) {
    redirect("/auth/signin?next=/teams");
  }

  // Strictly scoped to the logged-in user's enrolled teams
  const userTeams = await TeamEngineService.getUserTeams(user.userId);

  const teamsWithMembers: TeamWithMembers[] = await Promise.all(
    userTeams.map(async (t) => {
      const members = await TeamEngineService.getTeamMembers(t.id);
      return { ...t, members };
    }),
  );

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14 space-y-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-6">
        <div>
          <div className="flex items-center gap-2 text-2xs font-semibold uppercase tracking-wider text-primary">
            <Users className="h-4 w-4" />
            <span>Team & Collaboration Workspace</span>
          </div>
          <Heading level={1} size="3xl" className="mt-1 font-bold">
            My Teams & Rosters
          </Heading>
          <p className="mt-1 text-sm text-ink-soft">
            Teams you lead or participate in across hackathons, committees, and event rosters.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/teams/join" className={buttonClass("secondary", "md")}>
            <Key className="h-4 w-4 mr-1.5" />
            Join Team by Code
          </Link>
        </div>
      </div>

      {teamsWithMembers.length === 0 ? (
        <Card radius="2xl" className="p-12 text-center">
          <Users className="mx-auto h-12 w-12 text-ink-faint" />
          <Heading level={3} size="base" className="mt-4 font-semibold">
            You have not joined any teams yet
          </Heading>
          <p className="mt-1 text-xs text-ink-soft max-w-sm mx-auto">
            Ask your team lead or organizer for a 6-character team join code, or join from an event
            track page.
          </p>
          <Link href="/teams/join" className={buttonClass("primary", "sm", "mt-6 inline-flex")}>
            <Key className="h-4 w-4 mr-1.5" />
            Enter Team Join Code
          </Link>
        </Card>
      ) : (
        <div className="space-y-8">
          {teamsWithMembers.map((team) => {
            const myMembership = team.members.find((m) => m.userId === user.userId);
            const isLead = myMembership?.role === "lead";

            return (
              <div
                key={team.id}
                className="rounded-2xl border border-line bg-paper p-6 shadow-xs space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Heading level={2} size="xl" className="font-bold">
                        {team.name}
                      </Heading>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-2xs font-semibold uppercase ${isLead ? "bg-warning-soft text-warning dark:bg-warning-soft dark:text-warning-on-ink" : "bg-muted text-ink-soft"}`}
                      >
                        {isLead ? "Team Lead" : "Member"}
                      </span>
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-2xs font-medium text-primary">
                        {team.contextType.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-xs text-ink-soft mt-1">
                      {team.members.length} member{team.members.length === 1 ? "" : "s"} · Created{" "}
                      {formatDate(team.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 rounded-lg border border-line bg-muted/30 px-3 py-1.5 text-xs">
                      <span className="text-ink-soft">Join Code:</span>
                      <span className="font-mono font-bold tracking-wider text-ink">
                        {team.joinCode}
                      </span>
                    </div>
                  </div>
                </div>

                <TeamRosterView
                  team={team}
                  currentUserId={user.userId}
                  isOrganizerOrAdmin={isLead}
                />
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
