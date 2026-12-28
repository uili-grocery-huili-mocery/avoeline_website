"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { buttonClass } from "@/src/lib/ui";
import type { ActionResult } from "@/src/lib/action";
import { keepWaitlistSeat } from "../actions/keepSeat.action";

/** F9: confirm a place given from the waitlist before the claim deadline. */
export function KeepSeatButton({
  eventId,
  registrationId,
}: {
  eventId: string;
  registrationId: string;
}) {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(keepWaitlistSeat, null);
  if (state?.success) {
    return <p className="mt-3 text-sm font-medium text-ink">Your seat is kept. See you there.</p>;
  }
  return (
    <form action={formAction} className="mt-3 flex flex-col gap-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="registrationId" value={registrationId} />
      <div>
        <SubmitButton pendingText="Keeping…" className={buttonClass("primary", "sm")}>
          Keep my seat
        </SubmitButton>
      </div>
      {state && !state.success && state.error ? <FormFeedback error={state.error} /> : null}
    </form>
  );
}
