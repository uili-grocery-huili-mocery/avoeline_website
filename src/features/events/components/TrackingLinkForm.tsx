"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import type { ActionResult } from "@/src/lib/action";
import { createTrackingLink } from "../actions/trackingLinks.action";

/** F6: add a tracking link — a name, and an optional code (made from the name if empty). */
export function TrackingLinkForm({ eventId, disabled }: { eventId: string; disabled?: boolean }) {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(
    createTrackingLink,
    null,
  );
  return (
    <form
      action={formAction}
      className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto] sm:items-end"
    >
      <input type="hidden" name="eventId" value={eventId} />
      <div>
        <label className={labelClass} htmlFor="tl-label">
          Name
        </label>
        <input
          id="tl-label"
          name="label"
          maxLength={80}
          required
          placeholder="Instagram story"
          className={fieldClass}
          disabled={disabled}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="tl-code">
          Code (optional)
        </label>
        <input
          id="tl-code"
          name="code"
          maxLength={40}
          placeholder="instagram-story"
          pattern="[a-z0-9][a-z0-9-]{1,39}"
          className={fieldClass}
          disabled={disabled}
        />
      </div>
      <SubmitButton
        pendingText="Adding…"
        className={buttonClass("primary", "md")}
        disabled={disabled}
      >
        Add link
      </SubmitButton>
      <div className="sm:col-span-3">
        {state?.success ? <FormFeedback success="Link added." /> : null}
        {state && !state.success && state.error ? <FormFeedback error={state.error} /> : null}
      </div>
    </form>
  );
}
