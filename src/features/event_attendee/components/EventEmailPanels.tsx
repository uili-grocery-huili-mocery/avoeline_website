"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Modal } from "@/src/shared_components/ui/Modal";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import {
  DEFAULT_EVENT_EMAILS,
  EMAIL_BLOCK_LABELS,
  EMAIL_INCLUDE_BLOCKS,
  EMAIL_TOKEN_MENU,
  toggleEmailBlockInBody,
  type EmailIncludeBlock,
  type EventEmailKind,
  type EventEmailTemplate,
} from "../emailTypes";
import {
  previewBulkAttendeeEmailAction,
  previewComposerEmailAction,
  saveEventEmailTemplateAction,
  sendBulkAttendeeEmailAction,
  sendMemberEmailAction,
} from "../actions/eventEmail.action";
import type { ActionResult } from "@/src/lib/action";
import { useSearchParams } from "next/navigation";
import { CapacityStrip } from "@/src/features/connections/components/CapacityStrip";
import { CapacityDialog } from "@/src/features/connections/components/CapacityDialog";
import { SenderPicker } from "@/src/features/connections/components/SenderPicker";
import type { PreviewSendResult } from "@/src/features/connections";
import { useEffect } from "react";

function TokenInsertMenu({
  onInsert,
  hidePayment,
}: {
  onInsert: (token: string) => void;
  hidePayment?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className="text-xs font-medium text-ink-soft">Insert token</span>
      {EMAIL_TOKEN_MENU.filter((t) => !(hidePayment && t.paymentOnly)).map((t) => (
        <button
          key={t.token}
          type="button"
          className="rounded-md border border-line bg-muted px-2 py-0.5 text-xs text-ink hover:bg-paper"
          onClick={() => onInsert(t.token)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function IncludeChecklist({
  blocks,
  setBlocks,
  body,
  setBody,
  showTeamBlocks,
  showMemberQrOption,
}: {
  blocks: EmailIncludeBlock[];
  setBlocks: (next: EmailIncludeBlock[]) => void;
  body: string;
  setBody: (next: string) => void;
  showTeamBlocks: boolean;
  showMemberQrOption?: boolean;
}) {
  const options = EMAIL_INCLUDE_BLOCKS.filter((b) => {
    if (b === "email_members_qr") return Boolean(showMemberQrOption);
    if (!showTeamBlocks && (b === "team_name" || b === "team_members" || b === "competition")) {
      return false;
    }
    return true;
  });
  return (
    <fieldset className="flex flex-wrap gap-3">
      <legend className={labelClass}>Include in email</legend>
      {options.map((block) => (
        <label key={block} className="flex items-center gap-1.5 text-xs text-ink">
          <input
            type="checkbox"
            name="block"
            value={block}
            checked={blocks.includes(block)}
            onChange={(e) => {
              const enabled = e.target.checked;
              setBlocks(enabled ? [...blocks, block] : blocks.filter((b) => b !== block));
              setBody(toggleEmailBlockInBody(body, block, enabled));
            }}
          />
          {EMAIL_BLOCK_LABELS[block]}
        </label>
      ))}
    </fieldset>
  );
}

/** @deprecated Prefer EmailConnectionRequiredBanner */
export function ResendTestBanner({ show }: { show: boolean }) {
  return <EmailConnectionRequiredBanner show={show} organizerId={undefined} />;
}

export function EmailConnectionRequiredBanner({
  show,
  organizerId,
}: {
  show: boolean;
  organizerId?: string;
}) {
  if (!show) return null;
  const href = organizerId ? `/organizer/${organizerId}/settings/connections` : null;
  return (
    <p
      role="status"
      className="rounded-xl border border-warning-line bg-warning-soft px-4 py-3 text-sm text-warning"
    >
      Connect Google to send attendee emails
      {href ? (
        <>
          {" "}
          —{" "}
          <a className="font-medium underline" href={href}>
            Connect Google
          </a>
          .
        </>
      ) : (
        ". Open Settings → Connections to connect your Google account."
      )}{" "}
      Platform Resend is not used for attendee mail.
    </p>
  );
}

export function RegistrationEmailsModal({
  eventId,
  organizerId,
  templates,
  hidePayment,
}: {
  eventId: string;
  organizerId: string;
  templates: EventEmailTemplate[];
  hidePayment?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Exclude<EventEmailKind, "custom">>("registration_received");
  const saved = templates.find((t) => t.kind === kind);
  const fallback = DEFAULT_EVENT_EMAILS[kind];
  const [subject, setSubject] = useState(saved?.subject || fallback.subject);
  const [body, setBody] = useState(saved?.body || fallback.body);
  const [blocks, setBlocks] = useState<EmailIncludeBlock[]>(
    saved?.includeBlocks?.length ? saved.includeBlocks : fallback.includeBlocks,
  );
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewSubject, setPreviewSubject] = useState<string>("");
  const [, saveTemplate, savingTemplate] = useActionState(async (_prev: null, fd: FormData) => {
    await saveEventEmailTemplateAction(fd);
    return null;
  }, null);
  const [previewPending, startPreview] = useTransition();
  const [senderConnectionId, setSenderConnectionId] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    const fd = new FormData();
    fd.set("eventId", eventId);
    fd.set("kind", kind);
    fd.set("subject", subject);
    fd.set("body", body);
    for (const b of blocks) fd.append("block", b);
    startPreview(async () => {
      const r = await previewComposerEmailAction(fd);
      if (r.success) {
        setPreviewHtml(r.html || "");
        setPreviewSubject(r.subject || "");
      }
    });
  }, [open, eventId, kind, subject, body, blocks]);

  function switchKind(next: Exclude<EventEmailKind, "custom">) {
    const row = templates.find((t) => t.kind === next);
    const def = DEFAULT_EVENT_EMAILS[next];
    setKind(next);
    setSubject(row?.subject || def.subject);
    setBody(row?.body || def.body);
    setBlocks(row?.includeBlocks?.length ? row.includeBlocks : def.includeBlocks);
  }

  function insertToken(token: string) {
    const el = bodyRef.current;
    if (!el) {
      setBody((b) => b + token);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <>
      <button
        type="button"
        className={buttonClass("secondary", "sm")}
        onClick={() => setOpen(true)}
      >
        Registration emails
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Registration emails"
        description="Sent automatically to the team lead (or solo attendee). Extra members do not get these. Requires a Google connection."
        maxWidth="2xl"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              onClick={() => setOpen(false)}
            >
              Close
            </button>
            <SubmitButton
              form="reg-email-template-form"
              pending={savingTemplate}
              className={buttonClass("primary", "sm")}
            >
              Save template
            </SubmitButton>
          </div>
        }
      >
        <form id="reg-email-template-form" action={saveTemplate} className="space-y-4">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="organizerId" value={organizerId} />
          <input
            type="hidden"
            name="returnTo"
            value={`/organizer/${organizerId}/events/${eventId}/attendees`}
          />
          <input type="hidden" name="kind" value={kind} />
          <div className="flex gap-2">
            <button
              type="button"
              className={buttonClass(
                kind === "registration_received" ? "primary" : "secondary",
                "sm",
              )}
              onClick={() => switchKind("registration_received")}
            >
              On submit
            </button>
            <button
              type="button"
              className={buttonClass(
                kind === "registration_confirmed" ? "primary" : "secondary",
                "sm",
              )}
              onClick={() => switchKind("registration_confirmed")}
            >
              After confirm + pay
            </button>
          </div>
          <div>
            <label className={labelClass} htmlFor="email-subject">
              Subject
            </label>
            <input
              id="email-subject"
              name="subject"
              className={`${fieldClass} mt-1`}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="email-body">
              Body
            </label>
            <textarea
              id="email-body"
              name="body"
              ref={bodyRef}
              rows={8}
              className={`${fieldClass} mt-1`}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <div className="mt-2">
              <TokenInsertMenu onInsert={insertToken} hidePayment={hidePayment} />
            </div>
          </div>
          <IncludeChecklist
            blocks={blocks}
            setBlocks={setBlocks}
            body={body}
            setBody={setBody}
            showTeamBlocks
            showMemberQrOption={kind === "registration_confirmed"}
          />
          <p className="text-xs text-ink-soft">
            Checking a box inserts a block into the body (you can edit it). Unchecking removes that
            block. “Also email each member…” does not change the body — it sends a separate QR mail
            after confirmation.
          </p>
          <SenderPicker
            eventId={eventId}
            value={senderConnectionId}
            onChange={setSenderConnectionId}
          />
          <CapacityStrip ownerId={organizerId} kind={kind} eventId={eventId} />
          <div className="rounded-xl border border-line bg-muted/30 p-3">
            <p className={labelClass}>Live preview{previewPending ? "…" : ""}</p>
            <p className="mt-1 text-sm font-medium text-ink">{previewSubject || subject}</p>
            {previewHtml ? (
              <iframe
                title="Registration email preview"
                className="mt-2 h-80 w-full rounded-lg border border-line bg-paper"
                srcDoc={previewHtml}
              />
            ) : (
              <p className="mt-2 text-xs text-ink-soft">Preview loads from the server renderer.</p>
            )}
          </div>
        </form>
      </Modal>
    </>
  );
}

export function BulkAttendeeEmailModal({
  eventId,
  organizerId,
  hasTeams,
  hidePayment,
}: {
  eventId: string;
  organizerId?: string;
  hasTeams?: boolean;
  hidePayment?: boolean;
}) {
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [kind, setKind] = useState<EventEmailKind>("custom");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [blocks, setBlocks] = useState<EmailIncludeBlock[]>(["ticket_url", "event_details"]);
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewMeta, setPreviewMeta] = useState<{ count: number; emails: string[] } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [capacityPreview, setCapacityPreview] = useState<PreviewSendResult | null>(null);
  const [resolvedRecipients, setResolvedRecipients] = useState<
    Array<{ email: string; registrationId?: string | null }>
  >([]);
  const [capDialogOpen, setCapDialogOpen] = useState(false);
  const [selectionCap, setSelectionCap] = useState<number | null>(null);
  const [senderConnectionId, setSenderConnectionId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [state, action, sending] = useActionState<
    (ActionResult & { sent?: number }) | null,
    FormData
  >(sendBulkAttendeeEmailAction, null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  function filterHiddens() {
    return (
      <>
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="value" value={searchParams.get("value") ?? ""} />
        <input type="hidden" name="status" value={searchParams.get("status") ?? "all"} />
        <input type="hidden" name="payment" value={searchParams.get("payment") ?? "all"} />
        <input type="hidden" name="checkin" value={searchParams.get("checkin") ?? "all"} />
        <input type="hidden" name="track" value={searchParams.get("track") ?? "all"} />
        <input
          type="hidden"
          name="sendMode"
          value={selectionCap != null ? "selection_cap" : "send_and_schedule"}
        />
        {selectionCap != null ? (
          <input type="hidden" name="selectionCap" value={String(selectionCap)} />
        ) : null}
        {senderConnectionId ? (
          <input type="hidden" name="connectionId" value={senderConnectionId} />
        ) : null}
      </>
    );
  }

  function insertToken(token: string) {
    const el = bodyRef.current;
    if (!el) {
      setBody((b) => b + token);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
  }

  function runPreview() {
    const fd = new FormData();
    fd.set("eventId", eventId);
    fd.set("kind", kind);
    fd.set("subject", subject);
    fd.set("body", body);
    fd.set(
      "recipientMode",
      hasTeams
        ? String(
            (document.getElementById("bulk-recipients") as HTMLSelectElement | null)?.value ||
              "leads",
          )
        : "members",
    );
    for (const key of ["value", "status", "payment", "checkin", "track"] as const) {
      fd.set(key, searchParams.get(key) ?? (key === "value" ? "" : "all"));
    }
    for (const b of blocks) fd.append("block", b);
    setPreviewError(null);
    startTransition(async () => {
      const result = await previewBulkAttendeeEmailAction(fd);
      if (!result.success) {
        setPreviewHtml("");
        setPreviewMeta(null);
        setPreviewError(result.error || "Preview failed.");
        return;
      }
      setPreviewHtml(result.html || "");
      setPreviewMeta({ count: result.count || 0, emails: result.sampleEmails || [] });
      if (result.capacityPreview) setCapacityPreview(result.capacityPreview);
      if (result.recipients) setResolvedRecipients(result.recipients);
      setSelectionCap(null);
    });
  }

  return (
    <>
      <button type="button" className={buttonClass("primary", "sm")} onClick={() => setOpen(true)}>
        Email these results
      </button>
      {organizerId && capacityPreview && capDialogOpen ? (
        <CapacityDialog
          open={capDialogOpen}
          onClose={() => setCapDialogOpen(false)}
          ownerId={organizerId}
          kind={kind}
          subject={subject || "Event update"}
          html={previewHtml || undefined}
          eventId={eventId}
          recipients={
            selectionCap != null ? resolvedRecipients.slice(0, selectionCap) : resolvedRecipients
          }
          preview={capacityPreview}
          onSelectionCap={(cap) => {
            setSelectionCap(cap);
            setConfirming(true);
          }}
          onDone={() => {
            setOpen(false);
            setConfirming(false);
            setCapDialogOpen(false);
          }}
        />
      ) : null}
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          setConfirming(false);
        }}
        title="Email these results"
        description="Uses the search and filters on the attendee list. Preview first, then confirm. Requires Google."
        maxWidth="2xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              onClick={runPreview}
              disabled={pending}
            >
              {pending ? "Previewing…" : "Refresh preview"}
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                className={buttonClass("secondary", "sm")}
                onClick={() => {
                  setOpen(false);
                  setConfirming(false);
                }}
              >
                Cancel
              </button>
              {!confirming ? (
                <button
                  type="button"
                  className={buttonClass("primary", "sm")}
                  disabled={pending}
                  onClick={() => {
                    runPreview();
                    setConfirming(true);
                  }}
                >
                  Preview & continue
                </button>
              ) : capacityPreview &&
                organizerId &&
                previewMeta &&
                previewMeta.count > capacityPreview.sendNow ? (
                <button
                  type="button"
                  className={buttonClass("primary", "sm")}
                  disabled={!previewMeta || previewMeta.count < 1}
                  onClick={() => setCapDialogOpen(true)}
                >
                  Review capacity ({previewMeta.count})
                </button>
              ) : (
                <SubmitButton
                  form="bulk-email-form"
                  pending={sending}
                  className={buttonClass("primary", "sm")}
                  disabled={!previewMeta || previewMeta.count < 1}
                >
                  Confirm send
                  {previewMeta
                    ? ` (${selectionCap != null ? selectionCap : previewMeta.count})`
                    : ""}
                </SubmitButton>
              )}
            </div>
          </div>
        }
      >
        <form id="bulk-email-form" action={action} className="space-y-4">
          {filterHiddens()}
          <SenderPicker
            eventId={eventId}
            value={senderConnectionId}
            onChange={setSenderConnectionId}
          />
          {organizerId ? (
            <CapacityStrip ownerId={organizerId} kind={kind} eventId={eventId} />
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="bulk-email-type">
                Email type
              </label>
              <select
                id="bulk-email-type"
                name="kind"
                className={`${fieldClass} mt-1`}
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as EventEmailKind);
                  setConfirming(false);
                }}
              >
                <option value="registration_received">Registration received</option>
                <option value="registration_confirmed">Registration confirmed</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            {hasTeams ? (
              <div>
                <label className={labelClass} htmlFor="bulk-recipients">
                  Recipients
                </label>
                <select
                  id="bulk-recipients"
                  name="recipientMode"
                  className={`${fieldClass} mt-1`}
                  defaultValue="leads"
                  onChange={() => setConfirming(false)}
                >
                  <option value="leads">Team leads (and solos)</option>
                  <option value="members">Every matching member</option>
                </select>
              </div>
            ) : (
              <input type="hidden" name="recipientMode" value="members" />
            )}
          </div>
          <div>
            <label className={labelClass} htmlFor="bulk-subject">
              Subject
            </label>
            <input
              id="bulk-subject"
              name="subject"
              className={`${fieldClass} mt-1`}
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setConfirming(false);
              }}
              placeholder="Subject"
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="bulk-body">
              Body
            </label>
            <textarea
              id="bulk-body"
              name="body"
              ref={bodyRef}
              rows={6}
              className={`${fieldClass} mt-1`}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setConfirming(false);
              }}
              placeholder="Body"
            />
            <div className="mt-2">
              <TokenInsertMenu onInsert={insertToken} hidePayment={hidePayment} />
            </div>
          </div>
          <IncludeChecklist
            blocks={blocks}
            setBlocks={(next) => {
              setBlocks(next);
              setConfirming(false);
            }}
            body={body}
            setBody={(next) => {
              setBody(next);
              setConfirming(false);
            }}
            showTeamBlocks={!!hasTeams}
          />
          {previewError ? <FormFeedback error={previewError} /> : null}
          {state?.error ? <FormFeedback error={state.error} /> : null}
          {state?.success && state.sent ? (
            <p className="text-xs text-ink-soft">Sent {state.sent}.</p>
          ) : null}
          {previewMeta ? (
            <div className="rounded-xl border border-line bg-muted/40 px-3 py-2 text-xs text-ink-soft">
              <p>
                <span className="font-medium text-ink">{previewMeta.count}</span> recipients. First{" "}
                {previewMeta.emails.length}: {previewMeta.emails.join(", ") || "—"}
              </p>
              {selectionCap != null && capacityPreview ? (
                <p className="mt-1 font-medium text-ink">
                  Selection capped: {selectionCap} / {capacityPreview.sendNow}
                </p>
              ) : null}
            </div>
          ) : null}
          {previewHtml ? (
            <div>
              <p className={labelClass}>Preview (sample recipient)</p>
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={previewHtml}
                className="mt-1 h-48 w-full rounded-xl border border-line bg-paper"
              />
            </div>
          ) : null}
          {confirming ? (
            <p className="text-sm font-medium text-ink">
              {previewMeta
                ? `Ready to send to ${previewMeta.count} recipient${previewMeta.count === 1 ? "" : "s"}. This cannot be undone.`
                : "Refresh the preview, then confirm send."}
            </p>
          ) : null}
        </form>
      </Modal>
    </>
  );
}

/** @deprecated inline cards — prefer RegistrationEmailsModal + BulkAttendeeEmailModal */
export function EventEmailTemplatesCard(props: {
  eventId: string;
  organizerId: string;
  templates: EventEmailTemplate[];
  hidePayment?: boolean;
}) {
  return <RegistrationEmailsModal {...props} />;
}

/** @deprecated */
export function BulkAttendeeEmail(props: {
  eventId: string;
  hasTeams?: boolean;
  hidePayment?: boolean;
}) {
  return <BulkAttendeeEmailModal {...props} />;
}

export function MemberEmailForm({
  eventId,
  registrationId,
  organizerId,
  startOpen = false,
  hidePayment: _hidePayment,
}: {
  eventId: string;
  registrationId: string;
  organizerId?: string;
  startOpen?: boolean;
  hidePayment?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const [senderConnectionId, setSenderConnectionId] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<EventEmailKind>("registration_confirmed");
  const [blocks, setBlocks] = useState<EmailIncludeBlock[]>([
    "ticket_url",
    "qr_code",
    "event_details",
  ]);
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewSubject, setPreviewSubject] = useState("");
  const [previewPending, startPreview] = useTransition();
  const [state, action] = useActionState<ActionResult | null, FormData>(
    sendMemberEmailAction,
    null,
  );

  useEffect(() => {
    if (!open) return;
    const fd = new FormData();
    fd.set("eventId", eventId);
    fd.set("registrationId", registrationId);
    fd.set("kind", kind);
    if (subject) fd.set("subject", subject);
    if (body) fd.set("body", body);
    for (const b of blocks) fd.append("block", b);
    startPreview(async () => {
      const r = await previewComposerEmailAction(fd);
      if (r.success) {
        setPreviewHtml(r.html || "");
        setPreviewSubject(r.subject || "");
      }
    });
  }, [open, eventId, registrationId, kind, subject, body, blocks]);

  if (!open) {
    return (
      <button
        type="button"
        className={buttonClass("secondary", "sm")}
        onClick={() => setOpen(true)}
      >
        Send email
      </button>
    );
  }
  return (
    <form action={action} className="space-y-3 rounded-xl border border-line p-5">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="registrationId" value={registrationId} />
      {senderConnectionId ? (
        <input type="hidden" name="connectionId" value={senderConnectionId} />
      ) : null}
      {blocks.map((b) => (
        <input key={b} type="hidden" name="block" value={b} />
      ))}
      <SenderPicker eventId={eventId} value={senderConnectionId} onChange={setSenderConnectionId} />
      {organizerId ? <CapacityStrip ownerId={organizerId} kind={kind} eventId={eventId} /> : null}
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">Compose</p>
        <button
          type="button"
          className="text-xs text-ink-soft hover:text-ink"
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      </div>
      <div>
        <label className={labelClass} htmlFor={`email-type-${registrationId}`}>
          Email type
        </label>
        <select
          id={`email-type-${registrationId}`}
          name="kind"
          className={`${fieldClass} mt-1`}
          value={kind}
          onChange={(e) => setKind(e.target.value as EventEmailKind)}
        >
          <option value="registration_received">Registration received</option>
          <option value="registration_confirmed">Registration confirmed</option>
          <option value="custom">Custom</option>
        </select>
      </div>
      <div>
        <label className={labelClass} htmlFor={`email-subject-${registrationId}`}>
          Subject override
        </label>
        <input
          id={`email-subject-${registrationId}`}
          name="subject"
          className={`${fieldClass} mt-1`}
          placeholder="Leave blank to use the template"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor={`email-body-${registrationId}`}>
          Body override
        </label>
        <textarea
          id={`email-body-${registrationId}`}
          name="body"
          rows={3}
          className={`${fieldClass} mt-1`}
          placeholder="Leave blank to use the template"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <IncludeChecklist
        blocks={blocks}
        setBlocks={setBlocks}
        body={body}
        setBody={setBody}
        showTeamBlocks
      />
      <div className="rounded-lg border border-line bg-muted/30 p-2">
        <p className={labelClass}>Live preview{previewPending ? "…" : ""}</p>
        <p className="mt-1 text-xs font-medium text-ink">{previewSubject || "—"}</p>
        {previewHtml ? (
          <iframe
            title="Member email preview"
            className="mt-2 h-64 w-full rounded-lg border border-line bg-paper"
            srcDoc={previewHtml}
          />
        ) : (
          <p className="mt-1 text-xs text-ink-soft">Preview loads from the server renderer.</p>
        )}
      </div>
      {state?.error ? <FormFeedback error={state.error} /> : null}
      {state?.success ? <p className="text-xs text-ink-soft">Sent.</p> : null}
      <SubmitButton className={buttonClass("primary", "sm")}>Send</SubmitButton>
    </form>
  );
}
