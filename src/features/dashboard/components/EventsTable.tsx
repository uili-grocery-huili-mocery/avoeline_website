import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { formatDate } from "@/src/lib/datetime";
import { CellStack, DataTable, type Column } from "@/src/shared_components/ui/DataTable";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import { StatusBadge } from "@/src/shared_components/ui/StatusBadge";
import type { DashboardEvent } from "../types";

/** Cobalt "Your events" table: event, date, status, registered / capacity. */
export default function EventsTable({
  events,
  organizerId,
}: {
  events: DashboardEvent[];
  organizerId: string;
}) {
  const columns: Column<DashboardEvent>[] = [
    {
      key: "event",
      header: "Event",
      cell: (e) => (
        <Link href={`/organizer/${organizerId}/events/${e.id}`} className="hover:underline">
          <CellStack
            primary={e.title}
            secondary={e.location && e.location !== "—" ? e.location : undefined}
          />
        </Link>
      ),
    },
    {
      key: "date",
      header: "Date",
      nowrap: true,
      cell: (e) => <span className="tabular-nums">{formatDate(e.startDate)}</span>,
    },
    { key: "status", header: "Status", cell: (e) => <StatusBadge status={e.status} size="sm" /> },
    {
      key: "registered",
      header: "Registered",
      align: "right",
      cell: (e) => (
        <span className="tabular-nums">
          {e.registeredCount.toLocaleString("en-US")}
          {e.maxCapacity > 0 ? (
            <span className="text-ink-faint"> / {e.maxCapacity.toLocaleString("en-US")}</span>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      rows={events}
      columns={columns}
      getKey={(e) => e.id}
      caption="Your upcoming events"
      empty={
        <div className="p-6">
          <EmptyState
            size="sm"
            icon={<CalendarDays className="h-5 w-5" />}
            title="No upcoming events"
            description="Published events with a future start date will appear here."
          />
        </div>
      }
    />
  );
}
