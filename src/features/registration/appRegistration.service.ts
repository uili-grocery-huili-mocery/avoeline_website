import "server-only";

import { revalidatePath } from "next/cache";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { payStatusFromDb, payStatusToDb, regStatusFromDb, regStatusToDb } from "@/data/statusMaps";
import { logger } from "@/src/lib/logger";
import { rateLimit } from "@/src/lib/rateLimit";
import { listTracks } from "@/src/features/hackathon/server";
import { assertOrganizerGmail } from "@/src/features/connections/server";
import { maybeAutoEventEmail } from "@/src/features/event_attendee/server";
import { listActiveFields } from "./forms/formFields.service";
import { buildRegistrationSchema } from "./forms/buildRegistrationSchema";
import { splitSystemAnswers } from "./forms/answers.logic";
import { createPublicRegistration, getPublicEvent, isPaidEvent } from "./registration.service";
import {
  mapRegistrationValidationMessage,
  REGISTRATION_REFUSAL_MESSAGE,
} from "./registrationErrors";
import { verifyOwnRegistrationUpload } from "./registrationUpload.service";
import {
  appRegistrationBodySchema,
  buildAppAnswers,
  ticketStage,
  type TicketStage,
} from "./appRegistration.logic";

export type AppRegistrationOk = {
  registrationId: string;
  shortCode: string;
  /** confirmed | pending | waitlisted (see ticketStage for what to show). */
  status: string;
  paymentStatus: string;
  stage: TicketStage;
  amountDue: number;
  currency: string;
  waitlistPosition: number | null;
  /** Organizer's bank/wallet text, only while a payment is owed. */
  paymentInstructions: string | null;
  paymentProofSent: boolean;
  /** True when this account was already registered (safe retry): nothing new was created. */
  alreadyRegistered: boolean;
};

export type AppRegistrationResult =
  | { ok: true; data: AppRegistrationOk }
  | { ok: false; status: number; code: string; message: string };

const fail = (status: number, code: string, message: string): AppRegistrationResult => ({
  ok: false,
  status,
  code,
  message,
});

/**
 * Register the signed-in account for an event from the mobile app.
 *
 * Same rules as the website form (`registerAttendeeAction`): every decision — access
 * (code / invite / guest list), registration window, capacity and waitlist, tier,
 * promo or badge discount, plan limits, approval — is made by createPublicRegistration.
 * Differences, all stricter:
 *   - the account must have a confirmed email, and the registration is always for that
 *     email (an app user can't register someone else);
 *   - uploaded files must have been uploaded by this account for this event;
 *   - competitions (hackathon tracks/teams) and group registration stay on the website.
 */
export async function registerSignedInAttendee(input: {
  eventId: string;
  body: unknown;
  account: { userId: string; email: string; name: string; emailConfirmed: boolean };
  ip: string;
  userAgent: string;
}): Promise<AppRegistrationResult> {
  const { eventId, account } = input;

  const limited = rateLimit(`app-register:${account.userId}`, 10, 60);
  if (!limited.ok) {
    return fail(429, "RATE_LIMITED", `Too many attempts. Try again in ${limited.retryAfterSec}s.`);
  }

  if (!account.emailConfirmed || !account.email) {
    return fail(403, "EMAIL_UNCONFIRMED", "Confirm your email address before registering.");
  }

  const parsedBody = appRegistrationBodySchema.safeParse(input.body ?? {});
  if (!parsedBody.success) {
    const issue = parsedBody.error.issues[0];
    const message =
      issue?.path?.[0] === "acceptTerms"
        ? "Accept the Terms and Privacy Policy to register."
        : mapRegistrationValidationMessage(issue?.message);
    return fail(400, "BAD_REQUEST", message);
  }
  const body = parsedBody.data;

  const event = await getPublicEvent(eventId);
  if (!event) return fail(404, "NOT_FOUND", REGISTRATION_REFUSAL_MESSAGE.event_not_found);

  const tracks = await listTracks(event.id);
  if (tracks.length) {
    return fail(
      422,
      "WEB_ONLY",
      "Competition entries and teams are made on the website for now. Open the event online to enter.",
    );
  }

  const fields = await listActiveFields(event.id);
  if (!fields.length) {
    return fail(422, "INVALID", "This event has no registration form configured yet.");
  }

  // Same organizer gate as the web form: paid events and file questions send mail
  // through the organizer's Gmail, so it must be connected.
  const paidEvent = isPaidEvent(event);
  const needsGmail =
    paidEvent || fields.some((f) => f.type === "file" || f.key === "payment_screenshot");
  if (needsGmail) {
    const gate = await assertOrganizerGmail(event.organizerId);
    if (!gate.ok) return fail(422, "INVALID", gate.error);
  }

  const { answers, fileRefs, badFileField } = buildAppAnswers(fields, body, {
    name: account.name,
    email: account.email,
  });
  if (badFileField) {
    const label = fields.find((f) => f.key === badFileField)?.label ?? "File";
    return fail(400, "BAD_REQUEST", `${label}: upload the file again.`);
  }

  const parsed = buildRegistrationSchema(fields).safeParse(answers);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const key = issue?.path?.[0];
    const fieldLabel =
      typeof key === "string" ? fields.find((f) => f.key === key)?.label : undefined;
    return fail(422, "INVALID", mapRegistrationValidationMessage(issue?.message, { fieldLabel }));
  }

  for (const ref of fileRefs) {
    if (!(await verifyOwnRegistrationUpload(ref, event.id, account.userId))) {
      return fail(
        422,
        "INVALID",
        "An uploaded file could not be verified. Please upload it again.",
      );
    }
  }

  const { name, phone, custom, proofPath } = splitSystemAnswers(answers);

  const result = await createPublicRegistration(
    event.id,
    {
      name,
      email: account.email,
      phone,
      tier: body.tier,
      customResponses: custom,
      promoCode: body.promoCode ?? "",
      ticketTierId: body.ticketTierId ?? "",
    },
    {
      proofPath,
      userId: account.userId,
      metadata: {
        ipAddress: input.ip,
        userAgent: input.userAgent.slice(0, 300),
        deviceType: "mobile",
      },
    },
    { token: body.inviteToken || null, code: body.accessCode || null, unlockToken: null },
  );

  if (!result.ok) {
    if (result.refusal === "already_registered") {
      const existing = await existingRegistration(event.id, account);
      if (existing) return { ok: true, data: { ...existing, alreadyRegistered: true } };
    }
    const status = result.refusal === "event_not_found" ? 404 : 422;
    return fail(status, result.refusal.toUpperCase(), REGISTRATION_REFUSAL_MESSAGE[result.refusal]);
  }

  // Confirmation email, consent records and the organizer's sheet: best effort, never
  // undo a registration that exists.
  await maybeAutoEventEmail(result.registrationId).catch((err) =>
    logger.warn("[appRegistration] confirmation email", { err: String(err) }),
  );
  try {
    const { recordLegalAcceptance, grantMarketingConsent } =
      await import("@/src/features/website/server");
    const { hashIp } = await import("@/src/features/website");
    await recordLegalAcceptance({
      userId: account.userId,
      email: account.email,
      context: "event_registration",
      ipHash: hashIp(input.ip),
    });
    if (body.communityOptIn) {
      await grantMarketingConsent({
        email: account.email,
        userId: account.userId,
        source: "event_registration",
      });
    }
  } catch (err) {
    logger.warn("[appRegistration] consent", { err: String(err) });
  }
  try {
    const { scheduleSheetRefresh } = await import("@/src/features/connections/server");
    scheduleSheetRefresh(event.id, ["attendees"]);
    revalidatePath(`/organizer/${event.organizerId}/events/${event.id}/attendees`);
  } catch {
    /* cache/sheet refresh is not worth failing the request */
  }

  const reg = result.registration;
  // Report the values the database now holds, the same way /me/tickets does.
  const status = regStatusFromDb(regStatusToDb(String(reg.status)));
  const paymentStatus = payStatusFromDb(
    payStatusToDb(String(reg.payment?.paymentStatus || "free")),
  );
  const stage = ticketStage({ status, paymentStatus });
  return {
    ok: true,
    data: {
      registrationId: result.registrationId,
      shortCode: reg.shortCode,
      status,
      paymentStatus,
      stage,
      amountDue: stage === "awaiting_payment" ? Number(reg.finalPrice ?? 0) : 0,
      currency: event.pricing?.currency || "PKR",
      waitlistPosition: reg.waitlistPosition ?? null,
      paymentInstructions:
        stage === "awaiting_payment"
          ? String(event.paymentInstructions || "").trim() || null
          : null,
      paymentProofSent: Boolean(proofPath),
      alreadyRegistered: false,
    },
  };
}

/** This account's live registration for the event, for idempotent retries. */
async function existingRegistration(
  eventId: string,
  account: { userId: string; email: string },
): Promise<Omit<AppRegistrationOk, "alreadyRegistered"> | null> {
  const { data, error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select(
      "id, short_code, status, payment_status, final_price, waitlist_position, payment_proof_path, user_id, attendee_email",
    )
    .eq("event_id", eventId)
    .eq("attendee_email", account.email.toLowerCase())
    .not("status", "in", "(cancelled,rejected)")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  // Only report it back if it is this account's (or an unclaimed one for its email).
  if (data.user_id && String(data.user_id) !== account.userId) return null;
  const event = await getPublicEvent(eventId);
  const status = regStatusFromDb(data.status);
  const paymentStatus = payStatusFromDb(data.payment_status);
  const stage = ticketStage({ status, paymentStatus });
  return {
    registrationId: String(data.id),
    shortCode: String(data.short_code || ""),
    status,
    paymentStatus,
    stage,
    amountDue: stage === "awaiting_payment" ? Number(data.final_price ?? 0) : 0,
    currency: event?.pricing?.currency || "PKR",
    waitlistPosition: data.waitlist_position ?? null,
    paymentInstructions:
      stage === "awaiting_payment" ? String(event?.paymentInstructions || "").trim() || null : null,
    paymentProofSent: Boolean(data.payment_proof_path),
  };
}

/**
 * Attach a payment screenshot to the account's own registration that is still waiting
 * for payment (registered first, paid later). The organizer then approves it as usual.
 */
export async function attachPaymentProof(input: {
  registrationId: string;
  fileRef: string;
  account: { userId: string; email: string; emailConfirmed: boolean };
}): Promise<
  | { ok: true; data: { registrationId: string; stage: TicketStage; paymentProofSent: true } }
  | { ok: false; status: number; code: string; message: string }
> {
  const limited = rateLimit(`app-proof:${input.account.userId}`, 10, 60);
  if (!limited.ok) {
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
      message: `Too many attempts. Try again in ${limited.retryAfterSec}s.`,
    };
  }
  if (!/^file:[0-9a-f-]{36}$/i.test(input.fileRef)) {
    return {
      ok: false,
      status: 400,
      code: "BAD_REQUEST",
      message: "Upload the payment screenshot again.",
    };
  }
  const { data: reg, error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select("id, event_id, user_id, attendee_email, status, payment_status")
    .eq("id", input.registrationId)
    .maybeSingle();
  if (error) throw error;
  const owns =
    !!reg &&
    (String(reg.user_id || "") === input.account.userId ||
      (input.account.emailConfirmed &&
        String(reg.attendee_email || "").toLowerCase() === input.account.email.toLowerCase()));
  if (!reg || !owns) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: "We couldn't find that registration.",
    };
  }
  const stage = ticketStage({
    status: regStatusFromDb(reg.status),
    paymentStatus: payStatusFromDb(reg.payment_status),
  });
  if (stage !== "awaiting_payment") {
    return {
      ok: false,
      status: 422,
      code: "INVALID",
      message: "This registration isn't waiting for a payment.",
    };
  }
  if (
    !(await verifyOwnRegistrationUpload(input.fileRef, String(reg.event_id), input.account.userId))
  ) {
    return {
      ok: false,
      status: 422,
      code: "INVALID",
      message: "The screenshot could not be verified. Please upload it again.",
    };
  }

  const now = new Date().toISOString();
  const { error: upErr } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .update({ payment_proof_path: input.fileRef, updated_at: now })
    .eq("id", reg.id);
  if (upErr) throw upErr;
  const { error: payErr } = await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .update({ screenshot_url: input.fileRef })
    .eq("reference_type", "registration")
    .eq("reference_id", reg.id);
  if (payErr) logger.warn("[attachPaymentProof] payment row", { err: payErr.message });

  return { ok: true, data: { registrationId: String(reg.id), stage, paymentProofSent: true } };
}
