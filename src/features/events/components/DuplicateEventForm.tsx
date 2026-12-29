"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { duplicateEvent } from "@/src/features/events/actions/duplicateEvent.action";
import { Modal } from "@/src/shared_components/ui/Modal";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { COPY_PARTS, NEVER_COPIED, copyTitle } from "../copyEvent.logic";

/**
 * F3: "Duplicate" opens a window to choose what to copy and the new start date. All
 * copied dates move by the same number of days.
 */
export function DuplicateEventForm({
  eventId,
  organizerId,
  title,
  returnTo,
  startDate = "",
  compact = false,
  menuItem = false,
}: {
  eventId: string;
  organizerId: string;
  title: string;
  returnTo: string;
  /** Current start date (YYYY-MM-DD), the default for the copy's new start date. */
  startDate?: string;
  compact?: boolean;
  menuItem?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const start = /^\d{4}-\d{2}-\d{2}/.test(startDate) ? startDate.slice(0, 10) : "";
  const formId = `copy-event-${eventId}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          menuItem
            ? "block w-full px-3 py-2 text-left text-sm hover:bg-muted"
            : compact
              ? buttonClass("ghost", "sm")
              : buttonClass("secondary", "sm")
        }
      >
        {menuItem ? (
          "Duplicate"
        ) : compact ? (
          <>
            <Copy size={16} aria-hidden="true" />
            <span className="sr-only">Duplicate {title}</span>
          </>
        ) : (
          "Duplicate event"
        )}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Copy ${title}`}
        description="Choose what to bring along. The copy is a draft you can edit before publishing."
        maxWidth="lg"
      >
        <form id={formId} action={duplicateEvent} className="flex flex-col gap-4">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="organizerId" value={organizerId} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <input type="hidden" name="copyChoices" value="1" />
          <div>
            <label className={labelClass} htmlFor={`${formId}-title`}>
              Name of the copy
            </label>
            <input
              id={`${formId}-title`}
              name="title"
              defaultValue={copyTitle(title)}
              maxLength={300}
              className={fieldClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${formId}-date`}>
              New start date
            </label>
            <input
              id={`${formId}-date`}
              name="newStartDate"
              type="date"
              defaultValue={start}
              className={`${fieldClass} max-w-xs`}
            />
            <p className="mt-1 text-xs text-ink-soft">
              Every copied date (registration, tickets, promo codes, agenda, competitions) moves by
              the same number of days.
            </p>
          </div>
          <fieldset>
            <legend className={labelClass}>Copy</legend>
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              {COPY_PARTS.map((p) => (
                <label key={p.key} className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    name="parts"
                    value={p.key}
                    defaultChecked
                    className="h-4 w-4 accent-current"
                  />
                  {p.label}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-ink-soft">{NEVER_COPIED}</p>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <SubmitButton pendingText="Copying…" className={buttonClass("primary", "sm")}>
              Copy event
            </SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
