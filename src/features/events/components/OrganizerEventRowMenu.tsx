"use client";

import { useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { buttonClass } from "@/src/lib/ui";
import { ArchiveEventForm } from "@/src/features/events/components/ArchiveEventForm";
import { DeleteEventForm } from "@/src/features/events/components/DeleteEventForm";
import { DuplicateEventForm } from "@/src/features/events/components/DuplicateEventForm";
import { Card } from "@/src/shared_components/ui/Card";

export function OrganizerEventRowMenu({
  eventId,
  organizerId,
  title,
  returnTo,
  archived,
  registrationCount,
  startDate = "",
}: {
  eventId: string;
  organizerId: string;
  title: string;
  returnTo: string;
  archived: boolean;
  registrationCount: number;
  /** F3: default new start date in the copy window. */
  startDate?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      // A dialog opened from the menu (e.g. the copy window) renders outside it.
      if ((e.target as Element | null)?.closest?.('[role="dialog"]')) return;
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className={buttonClass("ghost", "sm")}
        aria-label={`More actions for ${title}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {open ? (
        <Card className="absolute right-0 z-20 mt-1 w-44 py-1 shadow-lg">
          <DuplicateEventForm
            eventId={eventId}
            organizerId={organizerId}
            title={title}
            returnTo={returnTo}
            startDate={startDate}
            menuItem
          />
          <ArchiveEventForm
            eventId={eventId}
            organizerId={organizerId}
            title={title}
            returnTo={returnTo}
            archived={archived}
            menuItem
          />
          <DeleteEventForm
            eventId={eventId}
            organizerId={organizerId}
            title={title}
            returnTo={returnTo}
            registrationCount={registrationCount}
            menuItem
          />
        </Card>
      ) : null}
    </div>
  );
}
