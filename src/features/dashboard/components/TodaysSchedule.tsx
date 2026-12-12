import { DashboardEvent } from "../types";
import { Clock, MapPin, CalendarClock } from "lucide-react";
import { formatTime } from "@/src/lib/datetime";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import { Meter } from "@/src/shared_components/ui/charts/Meter";

export default function TodaysSchedule({ events }: { events: DashboardEvent[] }) {
  // The "Schedule options" button that used to sit here was a decoy: this is a Server
  // Component, so it could never receive a handler, and at 28px it was under the target
  // floor anyway. A control that does nothing is worse than no control.
  // Headings come from the Card wrapper now, so this renders only its content.
  if (events.length === 0) {
    return (
      <EmptyState
        size="sm"
        icon={<CalendarClock className="h-5 w-5" />}
        title="Nothing scheduled today"
        description="Events starting today will appear here."
      />
    );
  }

  return (
    <ul className="space-y-0">
      {events.map((event, index) => {
        const isActive = event.status === "ACTIVE";

        return (
          <li key={event.id} className="grid grid-cols-[16px_minmax(0,1fr)] gap-3">
            <div className="flex flex-col items-center">
              {/* Filled vs hollow, so the pill's border is never the only thing
                    saying which row is live. */}
              <span
                className={`mt-1.5 w-3.5 h-3.5 rounded-full border-2 ${
                  isActive ? "border-ink bg-ink" : "border-ink-soft bg-paper"
                }`}
              />
              {index < events.length - 1 && (
                <span className="mt-1.5 h-full w-px min-h-12 bg-line-loud" />
              )}
            </div>

            <div className="-mx-2 rounded-lg border-b border-line px-2 pb-4 transition-colors last:border-b-0 hover:bg-muted">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="flex items-center gap-1 text-xs font-medium text-ink">
                    <Clock className="w-3 h-3 text-ink-soft" />
                    {formatTime(event.startDate)} - {formatTime(event.endDate)}
                  </p>
                  <h3 className="mt-1 text-base font-medium text-ink">{event.title}</h3>
                  <p className="mt-0.5 text-xs text-ink-soft flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-ink-soft" />
                    {event.location}
                  </p>

                  {/* registeredCount and maxCapacity ride on every DashboardEvent
                        and this widget never showed them — on the day of an event
                        the fill rate is the one number an organizer wants. */}
                  {event.maxCapacity > 0 ? (
                    <Meter
                      className="mt-3 max-w-56"
                      label="Registered"
                      value={event.registeredCount}
                      max={event.maxCapacity}
                      caption={`${event.registeredCount} of ${event.maxCapacity} seats`}
                    />
                  ) : null}
                </div>

                {/* Bordered, not filled. The inactive border is 1.42:1 on canvas — far under the
                      3:1 component floor, and fine only because this is a static label whose
                      state is carried by the word inside it and by the filled/hollow dot. */}
                <span
                  className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-medium ${
                    isActive
                      ? "border border-primary-line bg-primary-soft text-accent"
                      : "border border-line-loud text-ink-soft"
                  }`}
                >
                  {isActive ? "Live now" : "Upcoming"}
                </span>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
