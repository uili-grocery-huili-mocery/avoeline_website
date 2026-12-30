import { Suspense } from "react";
import { AuthService } from "@/src/features/auth/server";
import { AnalyticsService } from "@/src/services/anaylService";
import { MetricTile } from "@/src/shared_components/ui/MetricTile";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { Bot, Plus, ScanLine, Receipt, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/src/lib/ui";

import { TodaysSchedule } from "@/src/features/dashboard/ui";
import { RecentRegistrations } from "@/src/features/dashboard/ui";
import { RegistrationTrendChartLazy as RegistrationTrendChart } from "@/src/features/dashboard/ui";
import { CurrentUserData } from "@/src/services/models/user.type";
import { redirect } from "next/navigation";
import { EventsTable, NeedsAttention } from "@/src/features/dashboard/ui";
import { getDashboardAttention } from "@/src/features/dashboard/server";
import { GettingStartedCard } from "@/src/features/dashboard/ui";
import { checkInRate, gettingStartedComplete, gettingStartedSteps } from "@/src/features/dashboard";
import { hasActiveOrganizerEmailConnection } from "@/src/features/email/server";
import { hasModuleAccess } from "@/src/features/permissions/server";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { accountPlanState } from "@/src/features/plans/server";
import { PlanLapseNotice } from "@/src/features/plans/ui";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ params }: { params: Promise<{ organizer_id: string }> }) {
  const { organizer_id } = await params;

  const u: CurrentUserData | null = await AuthService.getCurrentUser();

  if (u === null) {
    redirect("/auth/signup");
  }

  const isPlatformAdmin = u.role === "platform_admin" || u.userType === "admin";
  const isSelf = u.userId === organizer_id;
  const isManagedOrg =
    u.role === "department_admin" &&
    (u.orgId === organizer_id || u.managedOrgIds?.includes(organizer_id));

  if (!isPlatformAdmin && !isSelf && !isManagedOrg) {
    redirect("/access-denied?reason=unauthorized_organizer");
  }

  const displayName = u.name?.trim() || u.email?.split("@")[0]?.trim() || "";
  // Phase E: the AI Planner follows the plan like every other module.
  const [plannerOn, planState] = await Promise.all([
    hasModuleAccess(organizer_id, "ai_planner").catch(() => false),
    // Plan ending / read-only notice, for the account owner only.
    isSelf ? accountPlanState(organizer_id).catch(() => null) : Promise.resolve(null),
  ]);

  return (
    <div className="px-4 py-8 font-sans text-ink sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1240px] space-y-6">
        {planState ? (
          <PlanLapseNotice state={planState} planHref={`/organizer/${organizer_id}/plan`} />
        ) : null}
        <PageHeader
          eyebrow="Organizer"
          title={displayName ? `Welcome back, ${displayName}` : "Welcome back"}
          description="Here is what needs you today."
          actions={
            <>
              {plannerOn ? (
                <Link
                  href={`/organizer/${organizer_id}/chatbot`}
                  className={buttonClass("secondary", "md")}
                >
                  <Bot size={16} aria-hidden="true" />
                  Chat with AI
                </Link>
              ) : null}
              <Link
                href={`/organizer/${organizer_id}/events/create`}
                className={buttonClass("primary", "md")}
              >
                <Plus size={16} aria-hidden="true" />
                Create event
              </Link>
            </>
          }
        />

        <Suspense fallback={<StatsSkeleton />}>
          <DashboardStats organizerId={organizer_id} />
        </Suspense>

        <Suspense fallback={null}>
          <DashboardConnectionsChecklist organizerId={organizer_id} />
        </Suspense>

        <Suspense fallback={<WidgetSkeleton height="h-72" />}>
          <DashboardMain organizerId={organizer_id} />
        </Suspense>
      </div>
    </div>
  );
}

async function DashboardStats({ organizerId }: { organizerId: string }) {
  const [{ stats, checkIn }, attention] = await Promise.all([
    AnalyticsService.getDashboardData(organizerId),
    getDashboardAttention(organizerId),
  ]);

  const rate = checkInRate(checkIn.total, checkIn.checkedIn);
  const registrationsSublabel =
    stats.teamsCount > 0
      ? `${stats.teamsCount} ${stats.teamsCount === 1 ? "team" : "teams"} · ${stats.peopleCount.toLocaleString("en-US")} ${stats.peopleCount === 1 ? "person" : "people"}`
      : `across ${stats.activeEvents} active ${stats.activeEvents === 1 ? "event" : "events"}`;

  return (
    <Card className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
      <MetricTile
        label="Registrations"
        value={stats.registrations}
        icon={<Users size={14} />}
        sublabel={registrationsSublabel}
      />
      <MetricTile
        label="Payment proofs to review"
        value={attention.proofsToReview.toLocaleString("en-US")}
        icon={<Receipt size={14} />}
        sublabel={
          attention.proofsOverADay > 0
            ? `${attention.proofsOverADay.toLocaleString("en-US")} waiting over 24 hours`
            : "None waiting over a day"
        }
      />
      <MetricTile
        label="Revenue"
        value={stats.revenue}
        icon={<Wallet size={14} />}
        sublabel="Paid across all registrations"
      />
      <MetricTile
        label="Check-in rate"
        value={rate == null ? "—" : `${rate}%`}
        icon={<ScanLine size={14} />}
        sublabel={
          checkIn.total > 0
            ? `${checkIn.checkedIn.toLocaleString("en-US")} of ${checkIn.total.toLocaleString("en-US")} checked in`
            : "No registrations yet"
        }
      />
    </Card>
  );
}

async function DashboardMain({ organizerId }: { organizerId: string }) {
  const [{ todayEvents, upcomingEvents, recentReg, regTrend }, attention] = await Promise.all([
    AnalyticsService.getDashboardData(organizerId),
    getDashboardAttention(organizerId),
  ]);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
        <Card
          title="Registrations, last 7 days"
          action={
            <Link
              href={`/organizer/${organizerId}/analytics`}
              className={buttonClass("ghost", "sm")}
            >
              Analytics
            </Link>
          }
        >
          <CardBody>
            <RegistrationTrendChart data={regTrend} />
          </CardBody>
        </Card>
        <Card title="Needs attention">
          <CardBody>
            <NeedsAttention items={attention.items} />
          </CardBody>
        </Card>
      </section>

      <Card
        title="Your events"
        action={
          <Link href={`/organizer/${organizerId}/events`} className={buttonClass("ghost", "sm")}>
            View all
          </Link>
        }
      >
        <EventsTable events={upcomingEvents} organizerId={organizerId} />
      </Card>

      <section
        className={
          todayEvents.length > 0
            ? "grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
            : undefined
        }
      >
        {todayEvents.length > 0 ? (
          <Card title="Today's schedule">
            <CardBody>
              <TodaysSchedule events={todayEvents} />
            </CardBody>
          </Card>
        ) : null}
        <Card
          title="Recent registrations"
          action={
            <Link
              href={`/organizer/${organizerId}/analytics`}
              className={buttonClass("ghost", "sm")}
            >
              View all
            </Link>
          }
        >
          <div className="pb-1">
            <RecentRegistrations registerations={recentReg} organizerId={organizerId} />
          </div>
        </Card>
      </section>
    </div>
  );
}

function StatsSkeleton() {
  return (
    <section role="status" aria-label="Loading statistics">
      <Card className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="border-line p-5 not-last:border-r sm:p-6">
            <div className="h-3 w-20 animate-pulse rounded-md bg-muted-strong" />
            <div className="mt-3 h-9 w-24 animate-pulse rounded-md bg-muted-strong" />
          </div>
        ))}
      </Card>
    </section>
  );
}

function WidgetSkeleton({ height }: { height: string }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={`${height} animate-pulse rounded-2xl bg-muted-strong`}
    />
  );
}

/**
 * S8 · Getting-started checklist (Gmail → first event → publish → first sign-up →
 * check-in → certificates). Hidden once every step is done or the organizer hides it.
 */
async function DashboardConnectionsChecklist({ organizerId }: { organizerId: string }) {
  const { data: user } = await supabaseAdmin
    .from(TABLES.USERS)
    .select("extra")
    .eq("id", organizerId)
    .maybeSingle();
  const extra = (user?.extra || {}) as { connections_checklist_dismissed_at?: string };
  if (extra.connections_checklist_dismissed_at) return null;

  const head = { count: "exact" as const, head: true };
  const [emailConnected, { data: events }, regs, checkedIn, certs] = await Promise.all([
    hasActiveOrganizerEmailConnection(organizerId),
    supabaseAdmin
      .from(TABLES.EVENTS)
      .select("id, title, status, created_at")
      .eq("organizer_id", organizerId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id", head)
      .eq("organizer_id", organizerId)
      .limit(1),
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id", head)
      .eq("organizer_id", organizerId)
      .eq("checked_in", true)
      .limit(1),
    supabaseAdmin
      .from(TABLES.CERTIFICATES)
      .select("id", head)
      .eq("organizer_id", organizerId)
      .limit(1),
  ]);

  const steps = gettingStartedSteps(organizerId, {
    gmailConnected: emailConnected,
    events: (events ?? []).map((e) => ({
      id: String(e.id),
      title: String(e.title || ""),
      status: String(e.status || ""),
      createdAt: e.created_at ? String(e.created_at) : null,
    })),
    hasRegistration: (regs.count ?? 0) > 0,
    hasCheckIn: (checkedIn.count ?? 0) > 0,
    hasCertificate: (certs.count ?? 0) > 0,
  });
  if (gettingStartedComplete(steps)) return null;
  return <GettingStartedCard organizerId={organizerId} steps={steps} />;
}
