"use client";

import { Clock, MapPin, ChevronDown, X, CheckCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { createAgendaAction } from "@/src/features/agendas/actions/createAgenda.action";
import { CalendarSyncControls } from "@/src/features/connections/components/CalendarSyncControls";
import { parseScheduleDateTime } from "@/src/lib/datetime";
import { Speaker } from "@/src/services/models/event.model";
import { DateField } from "@/src/shared_components/DateField";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { Heading } from "@/src/shared_components/ui/Text";
import { Card } from "@/src/shared_components/ui/Card";

interface CreateAgendaFormProps {
  eventId: string;
  organizerId: string;
  activeSpeakers?: Speaker[];
  /**
   * Attendee tiers this event offers. Empty for events that are not tiered, in
   * which case the restriction control is not rendered at all -- a gate you
   * cannot open is worse than no gate.
   */
  attendeeTiers?: string[];
}

export default function CreateAgendaForm({
  eventId,
  organizerId,
  activeSpeakers,
  attendeeTiers = [],
}: CreateAgendaFormProps) {
  const router = useRouter();

  const boundAction = createAgendaAction.bind(null, eventId, organizerId);
  const [state, formAction, isPending] = useActionState(boundAction, null);
  const [titleSnap, setTitleSnap] = useState("");
  const [dateSnap, setDateSnap] = useState("");
  const [startSnap, setStartSnap] = useState("");
  const [endSnap, setEndSnap] = useState("");
  const [locSnap, setLocSnap] = useState("");
  const [descSnap, setDescSnap] = useState("");
  const [wantCal, setWantCal] = useState(false);

  // Navigating during render is a side effect in the render phase: React can
  // call this twice, and the push fires before the tree has committed. It
  // belongs in an effect. When calendar sync was requested, pause so the
  // organizer can sync before leaving.
  useEffect(() => {
    if (state?.success && !(wantCal && state.itemId)) {
      router.push(`/organizer/${organizerId}/events/${eventId}/agenda`);
    }
  }, [state?.success, state?.itemId, wantCal, router, organizerId, eventId]);

  // Left padding clears the icon sitting inside the field.
  const iconFieldClass = `${fieldClass} pl-11`;

  if (state?.success && wantCal && state.itemId) {
    const start = parseScheduleDateTime(dateSnap, startSnap);
    const end =
      parseScheduleDateTime(dateSnap, endSnap) ||
      (start ? new Date(start.getTime() + 60 * 60 * 1000) : null);
    return (
      <Card radius="2xl" className="w-full max-w-4xl space-y-4 px-8 py-6">
        <Heading level={2} size="xl">
          Session saved
        </Heading>
        <p className="text-sm text-ink-soft">
          Sync it to Google Calendar now, or skip and open the agenda.
        </p>
        {start && end ? (
          <CalendarSyncControls
            entityType="agenda_item"
            entityId={state.itemId}
            summary={titleSnap || "Session"}
            description={descSnap || undefined}
            location={locSnap || undefined}
            startIso={start.toISOString()}
            endIso={end.toISOString()}
            timeZone="Asia/Karachi"
            showMeet
          />
        ) : null}
        <button
          type="button"
          className={buttonClass("primary", "md")}
          onClick={() => router.push(`/organizer/${organizerId}/events/${eventId}/agenda`)}
        >
          Done
        </button>
      </Card>
    );
  }

  return (
    <Card radius="2xl" className="w-full max-w-4xl">
      <div className="flex items-center justify-between border-b border-line px-8 py-6">
        <Heading level={2} size="xl">
          Add New Session
        </Heading>
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Close"
          className={buttonClass("ghost", "sm")}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form
        action={formAction}
        onSubmit={(e) => {
          const fd = new FormData(e.currentTarget);
          setTitleSnap(String(fd.get("title") || ""));
          setDateSnap(String(fd.get("date") || ""));
          setStartSnap(String(fd.get("startTime") || ""));
          setEndSnap(String(fd.get("endTime") || ""));
          setLocSnap(String(fd.get("location") || ""));
          setDescSnap(String(fd.get("description") || ""));
          setWantCal(String(fd.get("addToCalendar") || "") === "true");
        }}
      >
        <div className="max-h-[75vh] space-y-5 overflow-y-auto px-8 py-6">
          {state?.error && <FormFeedback error={state.error} />}

          <div>
            <label htmlFor="agenda-title" className={labelClass}>
              Session Title <span aria-hidden="true">*</span>
            </label>
            <input
              id="agenda-title"
              type="text"
              name="title"
              required
              placeholder="e.g., Opening Ceremony"
              className={`${fieldClass} mt-1.5`}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="agenda-type" className={labelClass}>
                Session Type <span aria-hidden="true">*</span>
              </label>
              <div className="relative mt-1.5">
                <select
                  id="agenda-type"
                  name="sessionType"
                  required
                  className={`${fieldClass} appearance-none pr-10`}
                >
                  <option value="talk">Talk</option>
                  <option value="workshop">Workshop</option>
                  <option value="panel">Panel</option>
                  <option value="keynote">Keynote</option>
                  <option value="networking">Networking</option>
                  <option value="break">Break</option>
                  <option value="qna">Q&amp;A</option>
                  <option value="registration">Registration</option>
                  <option value="closing">Closing</option>
                </select>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-3 my-auto text-ink-soft"
                />
              </div>
            </div>

            <div>
              <label htmlFor="agenda-status" className={labelClass}>
                Status
              </label>
              <div className="relative mt-1.5">
                <select
                  id="agenda-status"
                  name="status"
                  className={`${fieldClass} appearance-none pr-10`}
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="tentative">Tentative</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="completed">Completed</option>
                </select>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-3 my-auto text-ink-soft"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="agenda-date" className={labelClass}>
                Date <span aria-hidden="true">*</span>
              </label>
              {/* No leading icon: DateField already renders its own calendar button. */}
              <div className="mt-1.5">
                <DateField
                  id="agenda-date"
                  name="date"
                  required
                  className={`${fieldClass} pr-10`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="agenda-start" className={labelClass}>
                Start Time <span aria-hidden="true">*</span>
              </label>
              <div className="relative mt-1.5">
                <Clock
                  size={18}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3.5 my-auto text-ink-soft"
                />
                <input
                  id="agenda-start"
                  type="time"
                  name="startTime"
                  required
                  className={`${iconFieldClass} tabular-nums`}
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="agenda-end" className={labelClass}>
              End Time <span aria-hidden="true">*</span>
            </label>
            <div className="relative mt-1.5 w-full md:w-1/2">
              <Clock
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-3.5 my-auto text-ink-soft"
              />
              <input
                id="agenda-end"
                type="time"
                name="endTime"
                required
                className={`${iconFieldClass} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="agenda-location" className={labelClass}>
              Location / Room
            </label>
            <div className="relative mt-1.5">
              <MapPin
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-3.5 my-auto text-ink-soft"
              />
              <input
                id="agenda-location"
                type="text"
                name="location"
                placeholder="e.g., Main Hall A"
                className={iconFieldClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Speakers</label>
            {activeSpeakers?.length ? (
              <div className="mt-1.5 flex flex-col gap-2 rounded-xl border border-line p-3">
                {activeSpeakers.map((x) => (
                  <label key={x.speakerId} className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" name="speakerIds" value={x.speakerId} />
                    {x.name}
                  </label>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-sm text-ink-soft">
                No speakers added to this event yet — add one from the Speakers tab to attach it to
                a session.
              </p>
            )}
          </div>

          {attendeeTiers.length ? (
            <div>
              <span className={labelClass}>Who can see this session</span>
              <p className="mt-1 text-xs text-ink-soft">
                Tick none to show it to everyone. Ticking tiers restricts it to those attendees.
              </p>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                {attendeeTiers.map((tier) => (
                  <label key={tier} className="flex items-center gap-2 text-sm text-ink">
                    {/* Same name for every box, so the action reads them
                                            with getAll -- the pattern speakerNames already uses. */}
                    <input
                      type="checkbox"
                      name="tiers"
                      value={tier}
                      className="h-4 w-4 accent-current"
                    />
                    {tier}
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <label htmlFor="agenda-description" className={labelClass}>
              Description
            </label>
            <textarea
              id="agenda-description"
              name="description"
              rows={3}
              placeholder="Provide a brief overview of what attendees can expect..."
              className={`${fieldClass} mt-1.5 resize-none`}
            />
          </div>

          <label className="flex items-start gap-2.5 text-sm text-ink">
            <input
              type="checkbox"
              name="addToCalendar"
              value="true"
              className="mt-0.5 h-4 w-4 shrink-0 accent-current"
            />
            <span>
              Add to calendar
              <span className="block text-xs text-ink-soft">
                Marks this session for calendar sync. After saving, use Connections → Calendar sync
                on the session if you want a Google event.
              </span>
            </span>
          </label>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-line px-8 py-5 md:flex-row md:justify-end">
          <button
            type="button"
            className={buttonClass("secondary", "md")}
            onClick={() => router.back()}
          >
            Cancel
          </button>
          <button type="submit" disabled={isPending} className={buttonClass("primary", "md")}>
            {isPending ? (
              <>
                <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Saving…
              </>
            ) : (
              <>
                <CheckCircle size={16} aria-hidden="true" />
                Save Session
              </>
            )}
          </button>
        </div>
      </form>
    </Card>
  );
}
