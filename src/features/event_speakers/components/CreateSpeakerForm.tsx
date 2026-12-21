"use client";

// lucide dropped its brand glyphs, so LinkedIn and Twitter get generic marks; the
// inputs carry the actual naming via aria-label and placeholder.
import { Link2, AtSign, Globe, Mail, Phone } from "lucide-react";

import Link from "next/link";
import { useState } from "react";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { MediaUpload } from "@/src/features/media/ui";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { Heading } from "@/src/shared_components/ui/Text";
import { Card } from "@/src/shared_components/ui/Card";
import type { Speaker } from "@/src/services/models/event.model";
import { PHONE_INPUT_PATTERN } from "../speakerForm.logic";

const BIO_LIMIT = 500;

/** Icon-prefixed field: the icon sits in a joined leading cell, not inside the input. */
function PrefixedField({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-stretch">
      <span className="flex shrink-0 items-center rounded-l-xl border border-r-0 border-line bg-muted px-3 text-xs font-medium text-ink-soft">
        {icon}
      </span>
      {children}
    </div>
  );
}

/**
 * Add or edit a speaker. Rendered as a normal page (it used to be a fixed overlay
 * taller than the viewport, which clipped its top and hid the close button).
 * Sessions are linked from the agenda, which owns dates and times.
 */
export default function CreateSpeakerForm({
  handle_speaker_submission,
  sessions = [],
  eventId,
  cancelHref,
  speaker,
  selectedSessionIds = [],
}: {
  handle_speaker_submission: (formData: FormData) => void | Promise<void>;
  eventId?: string;
  sessions?: { id: string; title: string }[];
  /** Where Cancel goes (the speakers list). */
  cancelHref: string;
  /** Present when editing. */
  speaker?: Speaker;
  selectedSessionIds?: string[];
}) {
  const [photoUrl, setPhotoUrl] = useState<string>(speaker?.profileImage || "");
  const [bio, setBio] = useState<string>(speaker?.bio || "");
  const editing = Boolean(speaker);

  // Joins onto the prefix cell above, so it drops its own left radius and border.
  const prefixedInput = `${fieldClass} rounded-l-none`;

  return (
    <Card className="w-full p-6 sm:p-8">
      <Heading level={2} size="xl" className="mb-6">
        {editing ? `Edit ${speaker?.name}` : "Add speaker"}
      </Heading>

      <form action={handle_speaker_submission}>
        {speaker ? <input type="hidden" name="speakerId" value={speaker.speakerId} /> : null}
        <div className="grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-2">
          <div className="space-y-6">
            <div className="flex flex-col items-center justify-center rounded-xl border border-line p-8">
              <MediaUpload
                kind="speaker_photo"
                eventId={eventId}
                accept="image/*"
                value={photoUrl || null}
                label="Upload photo"
                onUploaded={setPhotoUrl}
                buttonClassName="relative flex h-24 w-24 flex-col items-center justify-center gap-1 overflow-hidden rounded-full border-2 border-dashed border-line-loud bg-canvas text-ink-soft transition hover:border-ink disabled:opacity-60"
              />
              {/* Uploaded avatar URL rides the form's server action. */}
              <input type="hidden" name="profileImage" value={photoUrl} />
            </div>

            <div>
              <label htmlFor="speaker-name" className={labelClass}>
                Full name *
              </label>
              <input
                id="speaker-name"
                name="speakerName"
                type="text"
                defaultValue={speaker?.name}
                placeholder="e.g. Sarah Jenkins"
                className={`${fieldClass} mt-1.5`}
                maxLength={120}
                required
              />
            </div>
            <div>
              <label htmlFor="speaker-title" className={labelClass}>
                Title / designation *
              </label>
              <input
                id="speaker-title"
                name="title"
                type="text"
                defaultValue={speaker?.designation}
                placeholder="e.g. Chief Innovation Officer"
                className={`${fieldClass} mt-1.5`}
                maxLength={160}
                required
              />
            </div>
            <div>
              <label htmlFor="speaker-company" className={labelClass}>
                Company / organization *
              </label>
              <input
                id="speaker-company"
                name="company"
                type="text"
                defaultValue={speaker?.company}
                placeholder="e.g. Acme Tech Global"
                className={`${fieldClass} mt-1.5`}
                maxLength={160}
                required
              />
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <div className="mb-1.5 flex items-end justify-between">
                <label htmlFor="speaker-bio" className={labelClass}>
                  Biography
                </label>
                <span className="text-xs font-medium text-ink-soft tabular-nums">
                  {bio.length} / {BIO_LIMIT}
                </span>
              </div>
              <textarea
                id="speaker-bio"
                name="bio"
                maxLength={BIO_LIMIT}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell us about the speaker..."
                className={`${fieldClass} h-[132px] resize-none`}
              />
            </div>

            <div>
              <span className={labelClass}>Social profiles</span>
              <div className="mt-1.5 space-y-3">
                <PrefixedField icon={<Link2 size={16} />}>
                  <input
                    name="linkedin"
                    type="url"
                    defaultValue={speaker?.linkedin}
                    aria-label="LinkedIn URL"
                    placeholder="LinkedIn URL"
                    className={prefixedInput}
                  />
                </PrefixedField>
                <PrefixedField icon={<AtSign size={16} />}>
                  <input
                    name="twitter"
                    type="url"
                    defaultValue={speaker?.twitter}
                    aria-label="X / Twitter URL"
                    placeholder="X / Twitter URL"
                    className={prefixedInput}
                  />
                </PrefixedField>
                <PrefixedField icon={<Globe size={16} />}>
                  <input
                    name="website"
                    type="url"
                    defaultValue={speaker?.website}
                    aria-label="Website URL"
                    placeholder="Website URL"
                    className={prefixedInput}
                  />
                </PrefixedField>
              </div>
            </div>

            <div>
              <span className={labelClass}>Sessions</span>
              {sessions.length ? (
                <div className="mt-1.5 flex flex-col gap-2 rounded-xl border border-line p-3">
                  {sessions.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        name="sessionIds"
                        value={s.id}
                        defaultChecked={selectedSessionIds.includes(s.id)}
                      />
                      {s.title}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-ink-soft">
                  No agenda sessions yet. Add sessions on the Agenda tab, then link the speaker here
                  or pick speakers there.
                </p>
              )}
            </div>
          </div>
        </div>

        <hr className="my-8 border-line" />

        <div>
          <span className={labelClass}>Direct contact</span>
          <div className="mt-4 flex flex-col gap-4 md:flex-row md:gap-8">
            <div className="flex items-center gap-3 text-ink-soft">
              <Mail size={18} aria-hidden="true" />
              <input
                type="email"
                name="email"
                defaultValue={speaker?.email}
                aria-label="Email address"
                placeholder="Email address"
                className={`${fieldClass} w-64`}
              />
            </div>
            <div className="flex items-center gap-3 text-ink-soft">
              <Phone size={18} aria-hidden="true" />
              <input
                type="tel"
                name="phone"
                defaultValue={speaker?.phone}
                pattern={PHONE_INPUT_PATTERN}
                title="Digits, spaces, dashes and brackets, with an optional leading +"
                aria-label="Phone number"
                placeholder="+92 300 1234567"
                className={`${fieldClass} w-64`}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-ink-soft">
            For your team only. The public event page never shows a speaker&apos;s email or phone.
          </p>
        </div>

        <div className="mt-8 flex justify-end gap-3 border-t border-line pt-6">
          <Link href={cancelHref} className={buttonClass("secondary")}>
            Cancel
          </Link>
          <SubmitButton pendingText="Saving…" className={buttonClass("primary")}>
            {editing ? "Save changes" : "Save speaker"}
          </SubmitButton>
        </div>
      </form>
    </Card>
  );
}
