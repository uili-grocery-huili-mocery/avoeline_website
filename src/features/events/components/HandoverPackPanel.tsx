"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { makeHandoverPack, type HandoverResult } from "../actions/handover.action";

/** F10: one button makes the handover ZIP link (24 hours, owner only, every download logged). */
export function HandoverPackPanel({ eventId }: { eventId: string }) {
  const [state, formAction] = useActionState<HandoverResult | null, FormData>(
    makeHandoverPack,
    null,
  );
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="eventId" value={eventId} />
      <p className="text-sm text-ink-soft">
        A ZIP for the next committee: attendee list, money summary, sponsor contacts, vendors, team
        list, certificates list, agenda and your notes. Only you can download it, the link lasts 24
        hours, and each download is recorded.
      </p>
      <div>
        <label className={labelClass} htmlFor="handover-notes">
          Notes for the next team (optional)
        </label>
        <textarea
          id="handover-notes"
          name="notes"
          rows={4}
          maxLength={5000}
          className={fieldClass}
        />
      </div>
      <div>
        <SubmitButton pendingText="Making…" className={buttonClass("primary", "sm")}>
          Make handover pack
        </SubmitButton>
      </div>
      {state?.ok ? (
        <p className="text-sm text-ink">
          Ready until{" "}
          {new Date(state.expiresAt).toLocaleString("en-GB", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
          :{" "}
          <a href={state.url} className="font-medium text-primary underline underline-offset-2">
            Download the ZIP
          </a>
        </p>
      ) : null}
      {state && !state.ok ? <FormFeedback error={state.error} /> : null}
    </form>
  );
}
