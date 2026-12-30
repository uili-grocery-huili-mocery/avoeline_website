import { notFound } from "next/navigation";
import Link from "next/link";
import { assertEventActor } from "@/src/features/events/server";
import { attendanceReportFor } from "@/src/features/event_attendee/server";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { PageShell } from "@/src/shared_components/ui/PageShell";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { MetricTile } from "@/src/shared_components/ui/MetricTile";
import { DataTable, type Column } from "@/src/shared_components/ui/DataTable";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import { buttonClass } from "@/src/lib/ui";
import { formatDateMedium } from "@/src/lib/datetime";

export const metadata = { title: "Attendance" };

type TierRow = { tier: string; signups: number; checkedIn: number; noShows: number };

/** F11 (doc 30 §7): attendance report. Counts only — no attendee names. */
export default async function AttendancePage({
  params,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
}) {
  const { organizer_id, eventId } = await params;
  if (!(await assertEventActor(eventId, "attendees"))) notFound();
  const report = await attendanceReportFor(eventId);
  const rate = report.totals.signups
    ? Math.round((report.totals.checkedIn / report.totals.signups) * 100)
    : 0;

  const columns: Column<TierRow>[] = [
    { key: "tier", header: "Ticket type", cell: (r) => r.tier },
    { key: "signups", header: "Sign-ups", align: "right", cell: (r) => r.signups },
    { key: "checkedIn", header: "Checked in", align: "right", cell: (r) => r.checkedIn },
    { key: "noShows", header: "No-shows", align: "right", cell: (r) => r.noShows },
  ];

  return (
    <PageShell width="6xl">
      <PageHeader
        eyebrow="Event · Attendees"
        title="Attendance"
        description="Sign-ups, check-ins and no-shows by ticket type, and when people arrived. Multi-day events count one check-in per person per day."
        actions={
          <Link
            href={`/organizer/${organizer_id}/events/${eventId}/attendees`}
            className={buttonClass("secondary", "sm")}
          >
            Back to attendees
          </Link>
        }
      />
      <section className="mt-8 grid grid-cols-2 gap-y-8 border-y border-line py-8 lg:grid-cols-4 lg:divide-x lg:divide-line">
        <MetricTile
          label="Sign-ups"
          value={`${report.totals.signups}`}
          sublabel="People holding a place"
        />
        <MetricTile
          label="Checked in"
          value={`${report.totals.checkedIn}`}
          sublabel={`${rate}% of sign-ups`}
        />
        <MetricTile
          label="No-shows"
          value={`${report.totals.noShows}`}
          sublabel="Signed up, never checked in"
        />
        <MetricTile
          label="Days with check-ins"
          value={`${report.days.length}`}
          sublabel={report.timeZone}
        />
      </section>

      <Card title="By ticket type" className="mt-8">
        {report.byTier.length ? (
          <DataTable
            caption="Attendance by ticket type"
            rows={report.byTier}
            columns={columns}
            getKey={(r) => r.tier}
          />
        ) : (
          <CardBody>
            <EmptyState
              title="No sign-ups yet"
              description="Numbers appear here once people register."
            />
          </CardBody>
        )}
      </Card>

      <Card title="Arrivals by hour" className="mt-8">
        <CardBody>
          {report.days.length ? (
            <div className="space-y-6">
              {report.days.map((d) => {
                const max = Math.max(...d.byHour.map((h) => h.count), 1);
                return (
                  <div key={d.day}>
                    <p className="text-sm font-medium text-ink">
                      {formatDateMedium(d.day)} · {d.checkedIn} checked in
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {d.byHour.map((h) => (
                        <li
                          key={h.hour}
                          className="grid grid-cols-[4rem_1fr_3rem] items-center gap-3 text-xs text-ink-soft"
                        >
                          <span className="tabular-nums">{String(h.hour).padStart(2, "0")}:00</span>
                          <span className="h-2 rounded-full bg-muted">
                            <span
                              className="block h-2 rounded-full bg-primary"
                              style={{ width: `${Math.round((h.count / max) * 100)}%` }}
                            />
                          </span>
                          <span className="text-right tabular-nums text-ink">{h.count}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="No check-ins yet"
              description="Scan tickets at the desk to see arrival times here."
            />
          )}
        </CardBody>
      </Card>
    </PageShell>
  );
}
