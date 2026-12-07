import Link from "next/link";
import { Users } from "lucide-react";
import { EventService } from "@/src/services/event.service";
import { formatCurrency } from "@/src/lib/money";
import type { OverviewCardProps } from "@/src/lib/moduleShell";
import { DetailCard } from "@/src/shared_components/ui/DetailCard";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import { StatusBadge } from "@/src/shared_components/ui/StatusBadge";

/** Overview card (manifest key "registration.recent"): the latest sign-ups. */
export async function RecentRegistrationsCard({ eventId, organizerId }: OverviewCardProps) {
  const [event, recent] = await Promise.all([
    EventService.getEventByID(eventId),
    EventService.getRecentRegEvents(eventId, organizerId),
  ]);
  const currency = event?.pricing?.currency;
  return (
    <DetailCard
      icon={<Users size={16} />}
      title="Recent registrations"
      action={
        <Link
          href={`/organizer/${organizerId}/events/${eventId}/attendees`}
          className="text-xs text-ink-soft hover:text-ink hover:underline"
        >
          View all
        </Link>
      }
    >
      {recent.length === 0 ? (
        <EmptyState
          size="sm"
          icon={<Users className="h-5 w-5" />}
          title="No registrations yet"
          description="Share the event link — sign-ups land here as they come in."
          className="rounded-xl"
        />
      ) : (
        <ul className="-mx-2 space-y-0.5">
          {recent.map((reg, index) => (
            <li
              key={reg.id}
              className="flex items-center gap-4 rounded-lg px-2 py-2 transition-colors hover:bg-muted"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs text-ink-soft tabular-nums">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{reg.attendeeName}</p>
                <p className="truncate text-xs text-ink-soft tabular-nums">
                  {formatCurrency(reg.amountPaid, currency)}
                </p>
              </div>
              <StatusBadge status={reg.status} size="sm" marker="dot" />
            </li>
          ))}
        </ul>
      )}
    </DetailCard>
  );
}
