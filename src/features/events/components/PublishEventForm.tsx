import Link from "next/link";
import { publishEvent } from "@/src/features/events/actions/publishEvent.action";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { buttonClass } from "@/src/lib/ui";

/** S8 · "Publish" for a draft, with the same legal confirmations as the wizard. */
export function PublishEventForm({
  eventId,
  organizerId,
  returnTo,
}: {
  eventId: string;
  organizerId: string;
  returnTo: string;
}) {
  return (
    <details className="relative">
      <summary className={buttonClass("primary", "sm", "cursor-pointer list-none")}>
        Publish
      </summary>
      <form
        action={publishEvent}
        className="absolute right-0 z-20 mt-2 w-80 space-y-3 rounded-xl border border-line bg-paper p-4 text-left shadow-lg"
      >
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="organizerId" value={organizerId} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <p className="text-sm text-ink">
          Publishing makes the public page live and opens registration.
        </p>
        <label className="flex items-start gap-2 text-xs text-ink-soft">
          <input type="checkbox" name="confirmRights" required className="mt-0.5" />
          <span>
            I have the rights to use all uploaded images and content for this event (
            <Link href="/content-rights" target="_blank" className="underline">
              content rights
            </Link>
            ).
          </span>
        </label>
        <label className="flex items-start gap-2 text-xs text-ink-soft">
          <input type="checkbox" name="agreeToTerms" required className="mt-0.5" />
          <span>
            I agree to the{" "}
            <Link href="/terms" target="_blank" className="underline">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/organizer-agreement" target="_blank" className="underline">
              Organizer Agreement
            </Link>
            .
          </span>
        </label>
        <SubmitButton className={buttonClass("primary", "sm", "w-full")}>Publish now</SubmitButton>
      </form>
    </details>
  );
}
