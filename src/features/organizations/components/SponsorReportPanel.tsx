"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { CopyShortCode } from "@/src/features/registration/ui";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import {
  createSponsorReportLinkAction,
  toggleSponsorReportLink,
  type SponsorLinkResult,
} from "../actions/sponsorReport.action";

type Link = { id: string; sponsorId: string; enabled: boolean; expiresAt: string };

/**
 * F5: one private report link per sponsor — sign-ups, check-ins, benefits delivered and
 * photos you choose. No attendee names. Switch it off any time; it expires after 90 days.
 */
export function SponsorReportPanel({
  eventId,
  origin,
  sponsors,
  links,
  gallery,
}: {
  eventId: string;
  origin: string;
  sponsors: Array<{ id: string; name: string }>;
  links: Link[];
  gallery: string[];
}) {
  const [state, formAction] = useActionState<SponsorLinkResult | null, FormData>(
    createSponsorReportLinkAction,
    null,
  );
  // The server sends only links that are on and not expired.
  const live = links;
  return (
    <div className="space-y-6">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="eventId" value={eventId} />
        <div>
          <label className={labelClass} htmlFor="sr-sponsor">
            Sponsor
          </label>
          <select id="sr-sponsor" name="sponsorId" required className={`${fieldClass} max-w-md`}>
            {sponsors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        {gallery.length ? (
          <fieldset>
            <legend className={labelClass}>Photos to include (up to 6)</legend>
            <div className="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {gallery.slice(0, 18).map((src) => (
                <label
                  key={src}
                  className="relative block cursor-pointer overflow-hidden rounded-lg border border-line"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="aspect-square w-full object-cover" />
                  <input
                    type="checkbox"
                    name="photos"
                    value={src}
                    className="absolute left-1.5 top-1.5 h-4 w-4"
                    aria-label="Include this photo"
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="text-xs text-ink-soft">
            Add photos to the event gallery to include them in reports.
          </p>
        )}
        <SubmitButton pendingText="Making link…" className={buttonClass("primary", "sm")}>
          Make report link
        </SubmitButton>
        {state?.ok ? (
          <div className="rounded-lg border border-line p-3 text-sm">
            <p className="font-medium text-ink">Copy this link now — it is shown only once.</p>
            <CopyShortCode code={`${origin}${state.url}`} />
          </div>
        ) : null}
        {state && !state.ok ? <FormFeedback error={state.error} /> : null}
      </form>

      {live.length ? (
        <ul className="divide-y divide-line rounded-lg border border-line text-sm">
          {live.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="text-ink">
                {sponsors.find((s) => s.id === l.sponsorId)?.name ?? "Sponsor"} · link on until{" "}
                {new Date(l.expiresAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}
              </span>
              <form action={toggleSponsorReportLink}>
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="linkId" value={l.id} />
                <input type="hidden" name="enabled" value="0" />
                <button type="submit" className={buttonClass("ghost", "sm")}>
                  Turn off
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
