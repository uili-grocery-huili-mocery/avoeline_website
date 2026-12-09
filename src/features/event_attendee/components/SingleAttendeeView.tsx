"use client";

import type { DbRow } from "@/src/lib/dbRow";
import { Registration } from "@/src/services/models/reg.type";

import {
  Mail,
  Phone,
  CheckCircle2,
  X,
  CreditCard,
  Tag,
  Award,
  MessageSquare,
  Star,
  ChevronDown,
} from "lucide-react";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useKeyChange } from "@/src/lib/useKeyChange";
// clientRequestId: one UUID per form mount (T8)
import { useRouter } from "next/navigation";
import { MemberEmailForm } from "./EventEmailPanels";
import { DrawerTabs } from "./DrawerTabs";
import { answerText } from "@/src/lib/customFields";
import type { CustomFieldOption } from "@/src/services/models/event.model";
import type { ReactNode } from "react";
import { AttendeeClientSideProp } from "./AttendeeClientSide";
import { formatDateMedium, formatDateTime } from "@/src/lib/datetime";
import { formatCurrency } from "@/src/lib/money";
import { statusMeta } from "@/src/lib/status";
import { StatusBadge } from "@/src/shared_components/ui/StatusBadge";
import { useToast } from "@/src/shared_components/ui/Toast";
import { ConfirmDialog, ConfirmSubmit } from "@/src/shared_components/ui/ConfirmDialog";
import { ImageLightbox } from "@/src/shared_components/ui/ImageLightbox";
import { buttonClass } from "@/src/lib/ui";
import { setCheckIn } from "@/src/features/event_attendee/actions/checkIn.action";
import { decideRegistration } from "@/src/features/access/actions";
import { updateAttendeeDetailsAction } from "@/src/features/event_attendee/actions/updateAttendeeDetails.action";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import type { ActionResult } from "@/src/lib/action";
import { fieldClass, labelClass } from "@/src/lib/ui";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { newClientRequestId } from "@/src/lib/clientRequestId";
import { hackathonTeamCodesVisible } from "../roster";
import { registrantIdentity } from "@/src/features/event_attendee/registrantIdentity";
import { approveDisabledReason } from "@/src/features/event_attendee/approveDisabledReason";
import { paymentProofPlatformUrl } from "@/src/features/event_attendee/approveDisabledReason";
import { Card } from "@/src/shared_components/ui/Card";

interface SingleAttendeeViewProps {
  combined_data: AttendeeClientSideProp;
  onClose: () => void;
  update_registration?: (updatedRegistration: Registration) => Promise<void> | void;
  /** From the event's access settings; decides where a paid registration lands. */
  requiresApproval?: boolean;
  variant?: "full" | "member";
  eventId?: string;
  organizerId?: string;
  competitionName?: string;
  questions?: CustomFieldOption[];
  hidePayment?: boolean;
  eventEndsAtIso?: string | null;
  checkInByNames?: Record<string, string>;
  teamCodes?: {
    joinCode: string | null;
    accessCode: string | null;
    trackName: string;
    feeStatus: string | null;
    teamPayment: string | null;
    leadRegistration: Registration;
  } | null;
}

const STATUS_OPTIONS: Registration["status"][] = [
  "pending",
  "confirmed",
  "checked_in",
  "attended",
  "cancelled",
  "no_show",
  "awaiting_payment",
];

const PAYMENT_STATUS_OPTIONS: Registration["payment"]["paymentStatus"][] = [
  "pending",
  "completed",
  "failed",
  "refunded",
];

/**
 * Values worth stopping for. These were one scroll-wheel tick away on a
 * focused <select> that wrote straight to Postgres -- cancelling a
 * registration or marking a payment refunded took a single accidental gesture.
 */
const SERIOUS_STATUS = new Set<string>(["cancelled", "no_show"]);
const SERIOUS_PAYMENT = new Set<string>(["refunded", "failed"]);

export function SingleAttendeeView({
  combined_data,
  onClose,
  update_registration,
  requiresApproval = false,
  variant = "full",
  eventId,
  organizerId,
  competitionName,
  questions = [],
  hidePayment = false,
  eventEndsAtIso = null,
  checkInByNames = {},
  teamCodes = null,
}: SingleAttendeeViewProps) {
  // 1. Safely extract core data
  const a = combined_data?.a || ({} as DbRow);
  const u = combined_data?.user || ({} as DbRow);
  const r = combined_data?.register || ({} as DbRow);
  const proofDriveUrl = combined_data?.proofDriveUrl ?? null;
  const proofUrl =
    paymentProofPlatformUrl(r?.payment?.proofPath) || combined_data?.proofUrl || null;
  const proofLooksPdf = /\.pdf($|\?)/i.test(String(proofUrl || ""));

  // State for local registration updates
  const [registration, setRegistration] = useState<Registration>(r);
  // The server copy changes after a decision / payment / check-in + router.refresh();
  // without re-syncing, the panel kept showing the old status (e.g. still "Waiting on
  // your approval" after Approve). Optimistic edits stay until the server catches up.
  const serverVersion = [
    r?.registrationId,
    r?.updatedAt,
    r?.status,
    r?.payment?.paymentStatus,
    r?.checkIn?.checkedIn,
    (r?.statusHistory ?? []).length,
  ].join("|");
  if (useKeyChange(serverVersion)) setRegistration(r);
  const [isUpdating, setIsUpdating] = useState(false);
  // A change waiting on the confirmation dialog. The selects stay controlled
  // by `registration`, so cancelling snaps them back on its own.
  const [pending, setPending] = useState<{ kind: "status" | "payment"; value: string } | null>(
    null,
  );
  const [drawerTab, setDrawerTab] = useState<"details" | "communication">("details");
  const [composeKey, setComposeKey] = useState(0);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAnswers, setEditAnswers] = useState<Record<string, string>>({});
  const [resendConfirmation, setResendConfirmation] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editPending, startEditTransition] = useTransition();
  const [rejectReason, setRejectReason] = useState("");
  const [decideRequestId] = useState(() => newClientRequestId());
  const [checkInRequestId] = useState(() => newClientRequestId());
  const toast = useToast();
  const router = useRouter();

  const identity = registrantIdentity(registration, u);
  const contactName = identity.name === "Unknown" ? "" : identity.name;
  const contactEmail = identity.email;
  const contactPhone = identity.phone;
  const fullName = identity.name === "Unknown" ? "Unknown Attendee" : identity.name;
  const email = contactEmail || "No email provided";
  const phone = contactPhone || "No phone provided";

  const editableQuestions = questions.filter((q) => {
    const t = String(q.type || "").toLowerCase();
    return t !== "file" && t !== "file_upload";
  });

  function startEdit() {
    setEditName(contactName);
    setEditEmail(contactEmail);
    setEditPhone(contactPhone);
    const answers: Record<string, string> = {};
    for (const q of editableQuestions) {
      const raw = registration.customResponses?.[q.fieldId];
      answers[q.fieldId] = raw == null ? "" : String(raw);
    }
    setEditAnswers(answers);
    setResendConfirmation(false);
    setEditError(null);
    setEditing(true);
  }

  function saveDetails() {
    if (!eventId || !registration.registrationId) return;
    setEditError(null);
    startEditTransition(async () => {
      const customAnswers: Record<string, string | number | boolean> = {};
      for (const [key, value] of Object.entries(editAnswers)) {
        customAnswers[key] = value;
      }
      const result = await updateAttendeeDetailsAction({
        eventId,
        registrationId: registration.registrationId,
        name: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        customAnswers,
        resendConfirmation,
      });
      if (!result.ok) {
        setEditError(result.error.message);
        toast.error(result.error.message);
        return;
      }
      const next: Registration = {
        ...registration,
        attendee: {
          name: result.data.attendee.name,
          email: result.data.attendee.email,
          phone: result.data.attendee.phone,
        },
        customResponses: result.data.customAnswers,
      };
      setRegistration(next);
      setEditing(false);
      toast.success(
        result.data.resent ? "Details saved and confirmation resent." : "Attendee details saved.",
      );
      router.refresh();
    });
  }

  const organization = a?.academic?.university || "Not Provided";
  const currency = registration?.payment?.currency || "PKR";

  const amountPaid = registration?.payment?.amountPaid ?? 0;
  const finalPrice = registration?.finalPrice ?? amountPaid;
  const ticketType = registration?.pricingTier || "General";
  const accessTier = registration?.tier || "";
  const discount = registration?.discountApplied;

  const [checkInState, checkInAction] = useActionState<ActionResult | null, FormData>(
    setCheckIn,
    null,
  );
  useEffect(() => {
    if (checkInState?.success) router.refresh();
  }, [checkInState, router]);
  const [decisionState, decisionAction] = useActionState<ActionResult | null, FormData>(
    async (_prev: ActionResult | null, fd: FormData) => decideRegistration(fd),
    null,
  );
  // Like check-in: re-read the registration after a decision, or the panel keeps
  // showing "Waiting on your approval" for a registration that is already decided.
  useEffect(() => {
    if (decisionState?.success) router.refresh();
  }, [decisionState, router]);

  const isCheckedIn =
    Boolean(registration?.checkIn?.checkedIn) || registration?.status === "checked_in";

  const checkInTime = registration?.checkIn?.checkInTime
    ? formatDateTime(registration.checkIn.checkInTime)
    : null;
  const checkInMethod = registration?.checkIn?.checkInMethod
    ? registration.checkIn.checkInMethod.replace("_", " ")
    : "—";
  const checkedInById = registration?.checkIn?.checkedInBy || null;
  const checkedInBy =
    (checkedInById && checkInByNames[checkedInById]) ||
    (checkedInById ? `${checkedInById.slice(0, 8)}…` : null);

  const department = a?.academic?.department;
  const gradYear = a?.academic?.graduationYear;
  const member = variant === "member";
  const showTeamCodes =
    teamCodes &&
    hackathonTeamCodesVisible(
      { payment: teamCodes.teamPayment, feeStatus: teamCodes.feeStatus },
      teamCodes.leadRegistration,
    );
  const codesEndNote = eventEndsAtIso && showTeamCodes ? formatDateMedium(eventEndsAtIso) : null;
  const statusHistory = [...(registration?.statusHistory || [])].sort((a, b) =>
    String(a.timestamp).localeCompare(String(b.timestamp)),
  );
  const answerFileUrls = combined_data?.answerFileUrls ?? null;
  const customAnswers = questions
    .map((q) => {
      const text = answerText(q, registration.customResponses);
      const fileUrl = answerFileUrls?.[q.fieldId];
      if (fileUrl) {
        return { label: q.label, value: text || "Download", href: fileUrl };
      }
      return { label: q.label, value: text, href: undefined as string | undefined };
    })
    .filter((row) => row.value);
  const ticketPath =
    eventId && registration.registrationId
      ? `/events/${eventId}/ticket/${registration.registrationId}`
      : null;
  const approveBlock = approveDisabledReason({
    isPaid: !hidePayment,
    status: registration.status,
    proofPath: registration.payment?.proofPath,
    paymentStatus: registration.payment?.paymentStatus,
  });

  /**
   * Commit an optimistic update, and put the old value back if the write
   * fails. Previously the local state was set before the await and never
   * reverted, so a failed write left the screen showing a status Postgres
   * had refused -- and the only trace was a console.error.
   */
  const commit = async (updated: Registration, what: string) => {
    const previous = registration;
    setRegistration(updated);

    if (!update_registration) return;

    setIsUpdating(true);
    try {
      await update_registration(updated);
      toast.success(`${what} updated.`);
    } catch (err) {
      console.error(`Failed to update ${what.toLowerCase()}:`, err);
      setRegistration(previous);
      toast.error(`Could not update the ${what.toLowerCase()}. Nothing was changed.`);
    } finally {
      setIsUpdating(false);
    }
  };

  const withStatus = (newStatus: Registration["status"]): Registration => ({
    ...registration,
    status: newStatus,
    statusHistory: [
      ...(registration.statusHistory || []),
      { status: newStatus, timestamp: new Date().toISOString() },
    ],
  });

  /**
   * Verifying a payment also confirms the registration.
   *
   * These were independent, so marking a payment "completed" left the
   * registration sitting at awaiting_payment forever -- the organizer had
   * verified the transfer while the attendee's own ticket still told them their
   * place was only held pending payment. The two fields describe one fact.
   *
   * Only promotes FROM awaiting_payment: someone already checked_in or attended
   * must not be demoted to merely confirmed by a late payment reconciliation.
   * The reverse direction (a payment later failing or being refunded) is
   * deliberately left alone -- a refund can follow a cancellation as easily as
   * cause one, and guessing which would be inventing policy.
   */
  const withPaymentStatus = (
    newPaymentStatus: Registration["payment"]["paymentStatus"],
  ): Registration => {
    const confirms = newPaymentStatus === "completed" && registration.status === "awaiting_payment";

    // On an event that vets registrations, money clearing does not confirm
    // anyone -- it moves them into the approval queue. Without this the
    // requiresApproval toggle had no effect at all on a paid event: payment
    // verification promoted straight past it to confirmed.
    const nextStatus = requiresApproval ? ("pending" as const) : ("confirmed" as const);

    return {
      ...registration,
      payment: { ...registration.payment, paymentStatus: newPaymentStatus },
      ...(confirms
        ? {
            status: nextStatus,
            statusHistory: [
              ...(registration.statusHistory || []),
              { status: nextStatus, timestamp: new Date().toISOString() },
            ],
          }
        : {}),
    };
  };

  const handleStatusChange = (newStatus: Registration["status"]) => {
    // Only the consequential ones ask. Confirming every change would train
    // people to click through the dialog without reading it.
    if (SERIOUS_STATUS.has(newStatus)) {
      setPending({ kind: "status", value: newStatus });
      return;
    }
    void commit(withStatus(newStatus), "Registration status");
  };

  /** Says what actually happened, since verifying a payment can also confirm. */
  const paymentLabel = (newPaymentStatus: Registration["payment"]["paymentStatus"]): string =>
    newPaymentStatus === "completed" && registration.status === "awaiting_payment"
      ? "Payment and registration"
      : "Payment status";

  const handlePaymentStatusChange = (
    newPaymentStatus: Registration["payment"]["paymentStatus"],
  ) => {
    if (SERIOUS_PAYMENT.has(newPaymentStatus)) {
      setPending({ kind: "payment", value: newPaymentStatus });
      return;
    }
    void commit(withPaymentStatus(newPaymentStatus), paymentLabel(newPaymentStatus));
  };

  const confirmPending = () => {
    if (!pending) return;
    const { kind, value } = pending;
    setPending(null);
    if (kind === "status") {
      void commit(withStatus(value as Registration["status"]), "Registration status");
    } else {
      void commit(
        withPaymentStatus(value as Registration["payment"]["paymentStatus"]),
        paymentLabel(value as Registration["payment"]["paymentStatus"]),
      );
    }
  };

  return (
    <div className="relative flex flex-col gap-5 p-5">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close attendee details"
          className="absolute right-4 top-4 rounded-lg p-1 text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <X size={18} aria-hidden="true" />
        </button>
      )}

      <header className="pr-8">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-2xl text-ink">{fullName}</h3>
          <StatusBadge status={registration.status} size="sm" marker="dot" />
        </div>
        <p className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
          <Mail size={14} className="text-ink-faint" aria-hidden="true" />
          {email}
        </p>
        <p className="mt-1 flex items-center gap-2 text-sm text-ink-soft tabular-nums">
          <Phone size={14} className="text-ink-faint" aria-hidden="true" />
          {phone}
        </p>
        {eventId && registration.registrationId ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              onClick={() => {
                setDrawerTab("details");
                startEdit();
              }}
            >
              Edit details
            </button>
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              onClick={() => {
                setDrawerTab("communication");
                setComposeKey((k) => k + 1);
              }}
            >
              Send email
            </button>
          </div>
        ) : null}
      </header>

      <DrawerTabs
        tab={drawerTab}
        onTab={setDrawerTab}
        details={
          <div className="flex flex-col gap-6">
            {editing && eventId && registration.registrationId ? (
              <Card as="section" className="p-4">
                <Heading>Edit attendee</Heading>
                <div className="space-y-3">
                  <div>
                    <label className={labelClass} htmlFor="edit-attendee-name">
                      Name
                    </label>
                    <input
                      id="edit-attendee-name"
                      className={`${fieldClass} mt-1`}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      disabled={editPending}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="edit-attendee-email">
                      Email
                    </label>
                    <input
                      id="edit-attendee-email"
                      type="email"
                      className={`${fieldClass} mt-1`}
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      disabled={editPending}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="edit-attendee-phone">
                      Phone
                    </label>
                    <input
                      id="edit-attendee-phone"
                      className={`${fieldClass} mt-1`}
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      disabled={editPending}
                    />
                  </div>
                  {editableQuestions.length ? (
                    <div className="space-y-3 border-t border-line pt-3">
                      <p className={labelClass}>Form answers</p>
                      {editableQuestions.map((q) => (
                        <div key={q.fieldId}>
                          <label className={labelClass} htmlFor={`edit-answer-${q.fieldId}`}>
                            {q.label}
                          </label>
                          <input
                            id={`edit-answer-${q.fieldId}`}
                            className={`${fieldClass} mt-1`}
                            value={editAnswers[q.fieldId] ?? ""}
                            onChange={(e) =>
                              setEditAnswers((prev) => ({ ...prev, [q.fieldId]: e.target.value }))
                            }
                            disabled={editPending}
                          />
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <label className="flex items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={resendConfirmation}
                      onChange={(e) => setResendConfirmation(e.target.checked)}
                      disabled={editPending}
                    />
                    Resend confirmation email
                  </label>
                  {editError ? <FormFeedback error={editError} /> : null}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={buttonClass("primary", "sm")}
                      onClick={saveDetails}
                      disabled={editPending}
                    >
                      {editPending ? "Saving…" : "Save details"}
                    </button>
                    <button
                      type="button"
                      className={buttonClass("secondary", "sm")}
                      onClick={() => {
                        setEditing(false);
                        setEditError(null);
                      }}
                      disabled={editPending}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </Card>
            ) : null}

            {!member ? (
              <section>
                <label className={labelClass} htmlFor="attendee-registration-status">
                  Registration status
                </label>
                <div className="relative mt-2">
                  <select
                    id="attendee-registration-status"
                    value={registration.status || "pending"}
                    disabled={isUpdating}
                    onChange={(e) => handleStatusChange(e.target.value as Registration["status"])}
                    className={`${fieldClass} appearance-none pr-9 capitalize`}
                  >
                    {STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {status.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={14}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft"
                    aria-hidden="true"
                  />
                </div>
              </section>
            ) : null}

            <section>
              <Heading>Ticket</Heading>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Ticket type" value={ticketType} />
                {accessTier && accessTier !== ticketType ? (
                  <Field label="Tier" value={accessTier} />
                ) : null}
                {member ? null : (
                  <Field label="Final price" value={formatCurrency(finalPrice, currency)} />
                )}
                {competitionName ? <Field label="Competition" value={competitionName} /> : null}
                {registration?.registrationSource && (
                  <Field label="Source" value={registration.registrationSource.replace("_", " ")} />
                )}
              </div>
              {ticketPath ? (
                <p className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                  <a
                    href={ticketPath}
                    className="font-medium text-ink underline"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Public ticket / status
                  </a>
                  <button
                    type="button"
                    className="text-xs font-medium text-ink-soft underline hover:text-ink"
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        typeof window !== "undefined"
                          ? `${window.location.origin}${ticketPath}`
                          : ticketPath,
                      );
                      toast.success("Ticket link copied.");
                    }}
                  >
                    Copy link
                  </button>
                </p>
              ) : null}
            </section>

            {showTeamCodes && (teamCodes!.joinCode || teamCodes!.accessCode) ? (
              <section className="rounded-xl border border-line bg-muted/30 p-4">
                <Heading>Team codes ({teamCodes!.trackName})</Heading>
                {teamCodes!.joinCode ? (
                  <p className="font-mono text-sm text-ink">
                    Join <span className="text-ink-soft">{teamCodes!.joinCode}</span>
                  </p>
                ) : null}
                {teamCodes!.accessCode ? (
                  <p className="mt-1 font-mono text-sm text-ink">
                    Dashboard access <span className="text-ink-soft">{teamCodes!.accessCode}</span>
                  </p>
                ) : null}
                {codesEndNote ? (
                  <p className="mt-2 text-xs text-ink-soft">
                    Valid until the last phase closes or the event ends ({codesEndNote}).
                  </p>
                ) : null}
              </section>
            ) : null}

            {registration?.status === "pending" ? (
              <Card as="section" className="p-4">
                <p className="text-sm font-medium text-ink">Waiting on your approval</p>
                <p className="mt-1 text-xs text-ink-soft">
                  This event holds new registrations until you decide. They are emailed either way.
                </p>
                {decisionState?.error ? (
                  <FormFeedback error={decisionState.error} className="mt-3" />
                ) : null}
                <form action={decisionAction} className="mt-3 space-y-3">
                  <input type="hidden" name="eventId" value={registration.eventId} />
                  <input type="hidden" name="registrationId" value={registration.registrationId} />
                  <input type="hidden" name="clientRequestId" value={decideRequestId} />
                  <div>
                    <label className={labelClass} htmlFor="reject-reason">
                      Reject reason
                    </label>
                    <textarea
                      id="reject-reason"
                      name="reason"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      rows={2}
                      className={`${fieldClass} mt-1`}
                      placeholder="Required when rejecting"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <SubmitButton
                      name="decision"
                      value="approve"
                      disabled={Boolean(approveBlock)}
                      title={approveBlock || undefined}
                      className={buttonClass("primary", "sm")}
                      pendingText="Approving…"
                    >
                      Approve
                    </SubmitButton>
                    <ConfirmSubmit
                      name="decision"
                      value="reject"
                      title={`Reject ${registration.attendee?.name || "this registration"}?`}
                      description="They are emailed with your reason, and their seat is released to anyone on the waitlist."
                      confirmLabel="Reject registration"
                      className={buttonClass("destructive", "sm")}
                      disabled={!rejectReason.trim()}
                    >
                      Reject
                    </ConfirmSubmit>
                  </div>
                </form>
              </Card>
            ) : null}

            {registration?.status === "waitlisted" ? (
              <Card as="section" className="p-4">
                <p className="text-sm font-medium text-ink">
                  On the waitlist
                  {registration.waitlistPosition
                    ? ` — position ${registration.waitlistPosition}`
                    : ""}
                </p>
                <p className="mt-1 text-xs text-ink-soft">
                  Promoted automatically, in order, when a place frees up.
                </p>
              </Card>
            ) : null}

            <Card as="section" className="flex flex-wrap items-center gap-3 p-4">
              <CheckCircle2
                size={20}
                className={`shrink-0 ${isCheckedIn ? "text-ink" : "text-ink-faint"}`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  {isCheckedIn
                    ? `Checked in${checkInTime ? ` at ${checkInTime}` : ""}`
                    : "Not checked in"}
                </p>
                <p className="text-xs capitalize text-ink-soft">
                  {isCheckedIn
                    ? `Method: ${checkInMethod}${checkedInBy ? ` · by ${checkedInBy}` : ""}`
                    : "Mark them in when they arrive"}
                </p>
              </div>
              {/* A plain form, so this works with JS off and needs no state here.
                    The action takes an id and a boolean -- the timestamp and the
                    operator are the server's to decide. */}
              <form action={checkInAction} className="ml-auto">
                <input
                  type="hidden"
                  name="registrationId"
                  value={registration?.registrationId ?? ""}
                />
                <input type="hidden" name="checkedIn" value={isCheckedIn ? "false" : "true"} />
                <input type="hidden" name="clientRequestId" value={checkInRequestId} />
                <SubmitButton
                  className={buttonClass(isCheckedIn ? "secondary" : "primary", "sm")}
                  pendingText={isCheckedIn ? "Undoing…" : "Checking in…"}
                >
                  {isCheckedIn ? "Undo check-in" : "Check in"}
                </SubmitButton>
              </form>
              {checkInState?.error ? (
                <FormFeedback error={checkInState.error} className="w-full" />
              ) : null}
            </Card>

            {statusHistory.length ? (
              <section>
                <Heading>Status history</Heading>
                <ol className="space-y-2">
                  {statusHistory.map((entry, idx) => (
                    <li
                      key={`${entry.status}-${entry.timestamp}-${idx}`}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <StatusBadge status={entry.status} size="sm" marker="dot" />
                      <span className="tabular-nums text-xs text-ink-soft">
                        {formatDateTime(entry.timestamp)}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}

            {department || gradYear || (organization && organization !== "Not Provided") ? (
              <section>
                <Heading>Details</Heading>
                <div className="grid grid-cols-2 gap-4">
                  {department ? <Field label="Department" value={department} /> : null}
                  {gradYear ? <Field label="Graduation year" value={String(gradYear)} /> : null}
                  {!member && organization && organization !== "Not Provided" ? (
                    <Field label="Organization" value={organization} />
                  ) : null}
                </div>
              </section>
            ) : null}

            {customAnswers.length ? (
              <section>
                <Heading>Form answers</Heading>
                <div className="grid grid-cols-2 gap-4">
                  {customAnswers.map((row) =>
                    row.href ? (
                      <div key={row.label}>
                        <p className={labelClass}>{row.label}</p>
                        <a
                          href={row.href}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-sm font-medium text-ink underline"
                        >
                          Download file
                        </a>
                      </div>
                    ) : (
                      <Field key={row.label} value={row.value} label={row.label} />
                    ),
                  )}
                </div>
              </section>
            ) : null}

            {!member && !hidePayment ? (
              <section>
                <Heading icon={<CreditCard size={14} />}>Payment and pricing</Heading>

                <div className="grid grid-cols-2 gap-4">
                  <Field
                    label="Payment method"
                    value={registration?.payment?.paymentMethod?.replace("_", " ") || "N/A"}
                  />
                  <div>
                    <label className={labelClass} htmlFor="attendee-payment-status">
                      Payment status
                    </label>
                    <div className="relative mt-1">
                      <select
                        id="attendee-payment-status"
                        value={registration?.payment?.paymentStatus || "pending"}
                        disabled={isUpdating}
                        onChange={(e) =>
                          handlePaymentStatusChange(
                            e.target.value as Registration["payment"]["paymentStatus"],
                          )
                        }
                        className={`${fieldClass} appearance-none pr-9 capitalize`}
                      >
                        {PAYMENT_STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        size={14}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>

                {/* Sits directly under the payment-status control because it is the
                    evidence for it: the organizer looks at the screenshot, then moves
                    the status. Shown only when a proof exists -- an empty frame reads
                    as a broken image rather than "nothing was sent". */}
                {proofUrl ? (
                  <div className="mt-4">
                    <p className={labelClass}>Payment proof</p>
                    {proofLooksPdf ? (
                      <a
                        href={proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1.5 inline-flex text-sm font-medium text-ink underline"
                      >
                        Open PDF proof
                      </a>
                    ) : (
                      <ImageLightbox
                        src={proofUrl}
                        alt="Payment screenshot supplied by the attendee"
                        className="mt-1.5 aspect-video w-full bg-muted"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={proofUrl}
                          alt=""
                          className="absolute inset-0 h-full w-full object-contain"
                        />
                      </ImageLightbox>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <a
                        href={proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-medium text-ink underline"
                      >
                        Open proof
                      </a>
                      {proofDriveUrl ? (
                        <a
                          href={proofDriveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-ink underline"
                        >
                          Open in Drive
                        </a>
                      ) : null}
                    </div>
                    {!proofLooksPdf ? (
                      <p className="mt-1.5 text-xs text-ink-soft">
                        Click to enlarge before verifying.
                      </p>
                    ) : null}
                  </div>
                ) : registration?.status === "awaiting_payment" || !hidePayment ? (
                  <p className="mt-4 text-xs text-ink-soft">
                    No payment proof was uploaded with this registration.
                  </p>
                ) : null}

                <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm tabular-nums">
                  {discount && (
                    <div className="flex items-center justify-between text-ink-soft">
                      <dt>Original price</dt>
                      <dd className="line-through">
                        {formatCurrency(discount.originalPrice, currency)}
                      </dd>
                    </div>
                  )}

                  {discount && (
                    <div className="flex items-center justify-between text-ink">
                      <dt className="flex items-center gap-1.5 capitalize">
                        <Tag size={12} aria-hidden="true" /> {discount.type} discount
                      </dt>
                      <dd>-{discount.percentage}%</dd>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-ink">
                    <dt>Final price</dt>
                    <dd>{formatCurrency(finalPrice, currency)}</dd>
                  </div>

                  <div className="flex items-center justify-between font-medium text-ink">
                    <dt>Amount paid</dt>
                    <dd>{formatCurrency(amountPaid, currency)}</dd>
                  </div>

                  {finalPrice > amountPaid && (
                    <div className="flex items-center justify-between font-medium text-ink">
                      <dt>Balance due</dt>
                      <dd>{formatCurrency(finalPrice - amountPaid, currency)}</dd>
                    </div>
                  )}
                </dl>
              </section>
            ) : null}

            {registration?.registrationId ? (
              <section>
                <Heading>Ticket &amp; QR</Heading>
                {registration.shortCode ? (
                  <p className="mb-2 font-mono text-sm tracking-wide text-ink">
                    {registration.shortCode}
                  </p>
                ) : null}
                {registration.qrCode?.imageUrl ? (
                  <ImageLightbox src={registration.qrCode.imageUrl} alt={`QR for ${fullName}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={registration.qrCode.imageUrl}
                      alt=""
                      className="h-40 w-40 rounded-xl bg-white object-contain p-2"
                    />
                  </ImageLightbox>
                ) : null}
                <p className="mt-1.5 text-xs text-ink-soft">
                  On-demand door QR (signed check-in token).{" "}
                  {ticketPath ? (
                    <a
                      href={ticketPath}
                      className="underline underline-offset-2"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open ticket
                    </a>
                  ) : null}
                </p>
              </section>
            ) : null}

            {registration?.certificate && (
              <section className={registration.certificate.issued ? "" : "opacity-70"}>
                <Heading icon={<Award size={14} />}>Certificate</Heading>
                <p className="text-sm text-ink-soft">
                  {registration.certificate.issued ? "Issued" : "Not issued"}
                  {registration.certificate.type ? ` · ${registration.certificate.type}` : ""}
                  {registration.certificate.issueDate
                    ? ` · ${formatDateTime(registration.certificate.issueDate)}`
                    : ""}
                </p>
              </section>
            )}

            {registration?.feedbackSubmitted && (
              <section>
                <Heading icon={<Star size={14} />}>Feedback</Heading>
                <Field
                  label="Rating"
                  value={registration.rating ? `${registration.rating} / 5` : "Not rated"}
                />
              </section>
            )}
          </div>
        }
        communication={
          <div className="flex flex-col gap-6">
            {eventId && registration.registrationId ? (
              <MemberEmailForm
                key={`${registration.registrationId}-${composeKey}`}
                eventId={eventId}
                organizerId={organizerId}
                registrationId={registration.registrationId}
                startOpen={composeKey > 0}
                hidePayment={hidePayment}
              />
            ) : null}

            <section>
              <Heading icon={<MessageSquare size={14} />}>History</Heading>
              {registration?.communications && registration.communications.length > 0 ? (
                <ul className="space-y-2">
                  {registration.communications.map((comm, idx) => (
                    <li key={idx} className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm capitalize text-ink">
                          {comm.type.replace("_", " ")}
                        </p>
                        <p className="truncate text-xs capitalize text-ink-soft tabular-nums">
                          {comm.channel} • {formatDateTime(comm.sentAt)}
                        </p>
                      </div>
                      <StatusBadge status={comm.status} size="sm" marker="dot" />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-soft">Nothing has been sent to this attendee yet.</p>
              )}
            </section>
          </div>
        }
      />

      <ConfirmDialog
        open={pending !== null}
        title={
          pending?.kind === "status"
            ? `Mark ${fullName} as ${statusMeta(pending.value).label.toLowerCase()}?`
            : `Mark this payment ${statusMeta(pending?.value).label.toLowerCase()}?`
        }
        description={
          pending?.kind === "status"
            ? "This changes the attendee's registration and is recorded in their status history. They may lose access to the event."
            : "This changes the recorded payment state for this registration. Make sure it matches what actually happened with the money."
        }
        confirmLabel="Yes, change it"
        busy={isUpdating}
        onConfirm={confirmPending}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}

/** Panel sub-heading. A rule instead of yet another card inside the drawer. */
function Heading({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <h4 className="mb-3 flex items-center gap-2 border-b border-line pb-2 text-2xs font-medium uppercase text-ink-soft">
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      {children}
    </h4>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className={labelClass}>{label}</p>
      <p className="mt-1 break-words text-sm capitalize text-ink tabular-nums">{value}</p>
    </div>
  );
}
