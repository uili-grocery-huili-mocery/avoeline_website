"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { DateTimeLocalField } from "@/src/shared_components/DateTimeLocalField";
import { buttonClass, labelClass } from "@/src/lib/ui";
import type { ActionResult } from "@/src/lib/action";
import type { SelfServiceSettings } from "@/src/lib/selfService.logic";
import { saveSelfServiceSettings } from "../actions/selfService.action";

/** F7: which answers attendees may change, until when, and whether tickets can be passed on. */
export function SelfServiceSettingsForm({
  eventId,
  settings,
  lockLocal,
  candidates,
}: {
  eventId: string;
  settings: SelfServiceSettings;
  /** lockAt as "YYYY-MM-DDTHH:mm" in the event's timezone. */
  lockLocal: string;
  candidates: Array<{ key: string; label: string }>;
}) {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(
    saveSelfServiceSettings,
    null,
  );
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="eventId" value={eventId} />
      <fieldset>
        <legend className={labelClass}>Answers attendees can change themselves</legend>
        {candidates.length ? (
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            {candidates.map((c) => (
              <label key={c.key} className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  name="editableKeys"
                  value={c.key}
                  defaultChecked={settings.editableKeys.includes(c.key)}
                  className="h-4 w-4 accent-current"
                />
                {c.label}
              </label>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-sm text-ink-soft">
            Add questions to the registration form first.
          </p>
        )}
        <p className="mt-1 text-xs text-ink-soft">
          Name and email change only by passing the ticket on.
        </p>
      </fieldset>
      <div>
        <label className={labelClass} htmlFor="ss-lock">
          Lock changes from (optional)
        </label>
        <DateTimeLocalField
          id="ss-lock"
          name="lockAt"
          defaultValue={lockLocal}
          defaultTime="23:59"
          className="max-w-md"
        />
      </div>
      <label className="flex items-start gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          name="transfers"
          defaultChecked={settings.transfers}
          className="mt-0.5 h-4 w-4 accent-current"
        />
        <span>Let attendees pass their ticket on to someone else (not after check-in)</span>
      </label>
      <label className="flex items-start gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          name="allowTeams"
          defaultChecked={settings.allowTeams}
          className="mt-0.5 h-4 w-4 accent-current"
        />
        <span>Also allow it for team and group places (off for hackathon teams by default)</span>
      </label>
      <div className="flex justify-end border-t border-line pt-5">
        <SubmitButton pendingText="Saving…" className={buttonClass("primary")}>
          Save self-service settings
        </SubmitButton>
      </div>
      {state?.success ? <FormFeedback success="Self-service settings saved." /> : null}
      {state && !state.success && state.error ? <FormFeedback error={state.error} /> : null}
    </form>
  );
}
