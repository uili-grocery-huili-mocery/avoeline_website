"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import type { ActionResult } from "@/src/lib/action";
import { editMyDetailsAction, transferTicketAction } from "../../actions/selfService.action";

export type EditableField = {
  key: string;
  label: string;
  value: string;
  type: string;
  options: string[];
};

/** F7: change the answers the organizer allows. */
export function EditMyDetailsForm({
  eventId,
  registrationId,
  fields,
  lockLabel,
}: {
  eventId: string;
  registrationId: string;
  fields: EditableField[];
  lockLabel?: string;
}) {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(
    editMyDetailsAction,
    null,
  );
  return (
    <form action={formAction} className="mt-4 space-y-4">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="registrationId" value={registrationId} />
      {fields.map((f) =>
        f.options.length && (f.type === "dropdown" || f.type === "select" || f.type === "radio") ? (
          <div key={f.key}>
            <label className={labelClass} htmlFor={`ss-${f.key}`}>
              {f.label}
            </label>
            <select
              id={`ss-${f.key}`}
              name={`f_${f.key}`}
              defaultValue={f.value}
              className={fieldClass}
            >
              {f.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div key={f.key}>
            <label className={labelClass} htmlFor={`ss-${f.key}`}>
              {f.label}
            </label>
            <input
              id={`ss-${f.key}`}
              name={`f_${f.key}`}
              defaultValue={f.value}
              maxLength={500}
              className={fieldClass}
            />
          </div>
        ),
      )}
      {lockLabel ? <p className="text-xs text-ink-soft">{lockLabel}</p> : null}
      <SubmitButton pendingText="Saving…" className={buttonClass("primary", "sm")}>
        Save my details
      </SubmitButton>
      {state?.success ? <FormFeedback success="Your details are saved." /> : null}
      {state && !state.success && state.error ? <FormFeedback error={state.error} /> : null}
    </form>
  );
}

/** F7: pass the ticket on. Needs the new person's name and email, and the current email. */
export function TransferTicketForm({
  eventId,
  registrationId,
}: {
  eventId: string;
  registrationId: string;
}) {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(
    transferTicketAction,
    null,
  );
  if (state?.success) {
    return (
      <p className="mt-4 text-sm font-medium text-ink">
        Done. The new person has an email with their own ticket. This ticket, its QR code and short
        code no longer work.
      </p>
    );
  }
  return (
    <form action={formAction} className="mt-4 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="registrationId" value={registrationId} />
      <div>
        <label className={labelClass} htmlFor="tt-name">
          New person&rsquo;s name
        </label>
        <input id="tt-name" name="newName" required maxLength={120} className={fieldClass} />
      </div>
      <div>
        <label className={labelClass} htmlFor="tt-email">
          New person&rsquo;s email
        </label>
        <input id="tt-email" name="newEmail" type="email" required className={fieldClass} />
      </div>
      <div className="sm:col-span-2">
        <label className={labelClass} htmlFor="tt-confirm">
          Your email (the one on this ticket)
        </label>
        <input
          id="tt-confirm"
          name="confirmEmail"
          type="email"
          required
          autoComplete="email"
          className={fieldClass}
        />
        <p className="mt-1 text-xs text-ink-soft">
          Passing it on is final: your QR code and short code stop working at once. No money moves
          through Avoeline.
        </p>
      </div>
      <div className="sm:col-span-2">
        <SubmitButton pendingText="Passing it on…" className={buttonClass("secondary", "sm")}>
          Pass on my ticket
        </SubmitButton>
        {state && !state.success && state.error ? <FormFeedback error={state.error} /> : null}
      </div>
    </form>
  );
}
