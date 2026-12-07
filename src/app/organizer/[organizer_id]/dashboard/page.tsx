import { Suspense } from "react";
import { AuthService } from "@/src/features/auth/authService";
import { AnalyticsService } from "@/src/services/anaylService";
import { MetricTile } from "@/src/shared_components/ui/MetricTile";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { Calendar, Plus, Star, Users, Wallet, Bot } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/src/lib/ui";

import TodaysSchedule from "@/src/features/dashboard/components/TodaysSchedule";
import RecentRegistrations from "@/src/features/dashboard/components/RecentRegistrations";
import RegistrationTrendChart from "@/src/features/dashboard/components/RegistrationTrendChart.lazy";
import { CurrentUserData } from "@/src/services/models/user.type";
import { redirect } from "next/navigation";
import UpcomingEvents from "@/src/features/dashboard/components/UpcomingEvents";
import { GettingStartedCard } from "@/src/features/dashboard/components/GettingStartedCard";
import {
  gettingStartedComplete,
  gettingStartedSteps,
} from "@/src/features/dashboard/gettingStarted.logic";
import { hasActiveOrganizerEmailConnection } from "@/src/features/email/organizerEmailConnection.service";
import { hasModuleAccess } from "@/src/features/permissions/server";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";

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
  const plannerOn = await hasModuleAccess(organizer_id, "ai_planner").catch(() => false);

  return (
    <div className="px-4 py-8 font-sans text-ink sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeader
          eyebrow="Console · Workspace overview"
          title={displayName ? `Welcome back, ${displayName}` : "Welcome back"}
          description="Manage your events, registrations, and analytics."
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

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(300px,0.95fr)]">
          <div className="space-y-4">
            <Suspense fallback={<WidgetSkeleton height="h-64" />}>
              <DashboardMain organizerId={organizer_id} />
            </Suspense>
          </div>

          <aside className="space-y-4">
            <Suspense fallback={<WidgetSkeleton height="h-48" />}>
              <DashboardUpcoming organizerId={organizer_id} />
            </Suspense>
          </aside>
        </section>
      </div>
    </div>
  );
}

async function DashboardStats({ organizerId }: { organizerId: string }) {
  const { stats, todayEvents } = await AnalyticsService.getDashboardData(organizerId);

  const registrationsSublabel =
    stats.teamsCount > 0
      ? `${stats.teamsCount} ${stats.teamsCount === 1 ? "team" : "teams"} · ${stats.peopleCount} ${stats.peopleCount === 1 ? "person" : "people"}`
      : `across ${stats.activeEvents} active ${stats.activeEvents === 1 ? "event" : "events"}`;

  const ratingValue = stats.avgRating == null ? "—" : String(stats.avgRating);
  const ratingSublabel = stats.avgRating == null ? "No reviews yet" : "Across your event reviews";

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)]">
      <div className="ink-panel on-ink relative overflow-hidden rounded-xl border border-rail-fg/10 p-6 shadow-xs">
        <p className="text-2xs font-medium uppercase tracking-wider text-white/60">Registrations</p>
        <p className="figure mt-2.5 text-5xl font-bold tracking-tight text-white">
          {stats.registrations}
        </p>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-white/70">
          <Users size={14} aria-hidden="true" />
          {registrationsSublabel}
        </p>
      </div>

      <div className="grid grid-cols-1 rounded-xl border border-line bg-paper shadow-xs sm:grid-cols-3">
        <MetricTile
          label="Active events"
          value={String(stats.activeEvents)}
          icon={<Calendar size={14} />}
          sublabel={
            todayEvents.length > 0 ? `${todayEvents.length} happening today` : "Nothing on today"
          }
        />
        <MetricTile
          label="Revenue"
          value={stats.revenue}
          icon={<Wallet size={14} />}
          sublabel="Paid across all registrations"
        />
        <MetricTile
          label="Avg rating"
          value={ratingValue}
          icon={<Star size={14} />}
          sublabel={ratingSublabel}
        />
      </div>
    </section>
  );
}

async function DashboardMain({ organizerId }: { organizerId: string }) {
  const { todayEvents, recentReg, regTrend } = await AnalyticsService.getDashboardData(organizerId);

  return (
    <div className="space-y-4">
      <Card title="Today's schedule">
        <CardBody>
          <TodaysSchedule events={todayEvents} />
        </CardBody>
      </Card>

      <Card
        title="Registrations this week"
        action={<span className="text-xs text-ink-soft">Last 7 days</span>}
      >
        <CardBody>
          <RegistrationTrendChart data={regTrend} />
        </CardBody>
      </Card>

      <Card
        title="Recent registrations"
        action={
          <Link href={`/organizer/${organizerId}/analytics`} className={buttonClass("ghost", "sm")}>
            View all
          </Link>
        }
      >
        <div className="pb-1">
          <RecentRegistrations registerations={recentReg} organizerId={organizerId} />
        </div>
      </Card>
    </div>
  );
}

async function DashboardUpcoming({ organizerId }: { organizerId: string }) {
  const { upcomingEvents } = await AnalyticsService.getDashboardData(organizerId);
  return (
    <Card
      title="Upcoming events"
      action={
        <Link href={`/organizer/${organizerId}/events`} className={buttonClass("ghost", "sm")}>
          View all
        </Link>
      }
    >
      <CardBody>
        <UpcomingEvents events={upcomingEvents} />
      </CardBody>
    </Card>
  );
}

function StatsSkeleton() {
  return (
    <section
      role="status"
      aria-label="Loading statistics"
      className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)]"
    >
      <div className="h-44 animate-pulse rounded-xl bg-muted-strong" />
      <div className="grid grid-cols-2 rounded-xl border border-line bg-paper sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="border-line p-5 not-last:border-r sm:p-6">
            <div className="h-3 w-20 animate-pulse rounded-md bg-muted-strong" />
            <div className="mt-3 h-9 w-24 animate-pulse rounded-md bg-muted-strong" />
          </div>
        ))}
      </div>
    </section>
  );
}

function WidgetSkeleton({ height }: { height: string }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={`${height} animate-pulse rounded-xl bg-muted-strong`}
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
