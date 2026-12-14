/**
 * Mobile/app registration input — pure parsing and answer building (unit-tested).
 * Business rules (access, capacity, price, waitlist, plan limits) stay in
 * createPublicRegistration; this only turns the JSON body into the same answers the
 * web form produces.
 */
import { z } from "zod";

const answerValue = z.union([
  z.string().max(5000),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(500)).max(50),
]);

const FILE_REF = /^file:[0-9a-f-]{36}$/i;

export const appRegistrationBodySchema = z
  .object({
    /** Form answers keyed by field key (from the event detail's `formFields`). */
    answers: z.record(z.string().max(80), answerValue).default({}),
    ticketTierId: z.string().uuid().optional(),
    tier: z.string().trim().max(80).optional(),
    promoCode: z.string().trim().max(40).optional(),
    accessCode: z.string().trim().max(64).optional(),
    inviteToken: z.string().trim().max(256).optional(),
    /** `file:{id}` from POST /api/v1/events/{id}/uploads. */
    paymentProof: z.string().regex(FILE_REF, "Upload the payment screenshot again.").optional(),
    /** The user accepted the Terms and Privacy Policy in the app. Must be true. */
    acceptTerms: z.literal(true, { message: "Accept the Terms and Privacy Policy to register." }),
    communityOptIn: z.boolean().optional(),
  })
  .strict();

export type AppRegistrationBody = z.infer<typeof appRegistrationBodySchema>;

export type AppFormField = {
  key: string;
  type: string;
  options?: string[];
};

export type AppAccount = { name: string; email: string };

/**
 * Answers shaped like the web form's (so the same zod schema validates them).
 * - `email` is always the signed-in account's email: an app registration belongs to the
 *   account holder, so it can't be made for someone else's address.
 * - `name` defaults to the account name.
 * - File answers and the payment screenshot must be `file:{id}` refs; every ref is
 *   returned in `fileRefs` so the caller can check ownership.
 * - Keys that aren't fields of this event are dropped.
 */
export function buildAppAnswers(
  fields: AppFormField[],
  body: { answers?: AppRegistrationBody["answers"]; paymentProof?: string },
  account: AppAccount,
): { answers: Record<string, unknown>; fileRefs: string[]; badFileField: string | null } {
  const input = body.answers ?? {};
  const answers: Record<string, unknown> = {};
  const fileRefs: string[] = [];
  let badFileField: string | null = null;

  for (const field of fields) {
    const raw = input[field.key];
    if (field.key === "email") {
      answers.email = account.email;
      continue;
    }
    if (field.key === "name") {
      const given = typeof raw === "string" ? raw.trim() : "";
      answers.name = given || account.name;
      continue;
    }
    if (field.key === "payment_screenshot" || field.type === "file") {
      const ref =
        field.key === "payment_screenshot"
          ? (body.paymentProof ?? (typeof raw === "string" ? raw : ""))
          : typeof raw === "string"
            ? raw
            : "";
      if (!ref) {
        answers[field.key] = undefined;
        continue;
      }
      if (!FILE_REF.test(ref)) {
        badFileField = badFileField ?? field.key;
        answers[field.key] = undefined;
        continue;
      }
      fileRefs.push(ref);
      answers[field.key] = { path: ref };
      continue;
    }
    if (field.type === "checkbox") {
      if ((field.options ?? []).length) {
        answers[field.key] = Array.isArray(raw)
          ? raw.map((v) => String(v).trim()).filter(Boolean)
          : typeof raw === "string" && raw.trim()
            ? [raw.trim()]
            : [];
      } else {
        answers[field.key] = raw === true || raw === "true" || raw === "on";
      }
      continue;
    }
    if (field.type === "number") {
      if (raw === undefined || raw === null || raw === "") answers[field.key] = undefined;
      else answers[field.key] = typeof raw === "number" ? raw : Number(String(raw).trim());
      continue;
    }
    answers[field.key] =
      raw === undefined || raw === null
        ? ""
        : Array.isArray(raw)
          ? raw.join(", ")
          : String(raw).trim();
  }

  // A payment screenshot sent without a payment_screenshot field still counts.
  if (body.paymentProof && !fields.some((f) => f.key === "payment_screenshot")) {
    if (FILE_REF.test(body.paymentProof)) {
      fileRefs.push(body.paymentProof);
      answers.payment_screenshot = { path: body.paymentProof };
    } else {
      badFileField = badFileField ?? "payment_screenshot";
    }
  }

  return { answers, fileRefs: [...new Set(fileRefs)], badFileField };
}

/**
 * What the attendee sees for a registration. `status` / `paymentStatus` are the API
 * values (confirmed | pending | checked_in | waitlisted | cancelled, and
 * free | pending | completed | failed); the database stores "awaiting payment" as a
 * pending registration with a pending payment.
 */
export type TicketStage =
  | "ticket_ready"
  | "checked_in"
  | "awaiting_payment"
  | "awaiting_approval"
  | "waitlisted"
  | "cancelled";

export function ticketStage(input: {
  status: string;
  paymentStatus: string;
  checkedIn?: boolean;
}): TicketStage {
  const status = String(input.status || "").toLowerCase();
  const pay = String(input.paymentStatus || "").toLowerCase();
  if (input.checkedIn || status === "checked_in" || status === "attended") return "checked_in";
  if (status === "cancelled" || status === "rejected" || status === "no_show") return "cancelled";
  if (status === "waitlisted") return "waitlisted";
  if (pay === "pending" || pay === "failed" || status === "awaiting_payment") {
    return "awaiting_payment";
  }
  if (status === "pending" || status === "pending_approval") return "awaiting_approval";
  return "ticket_ready";
}

/** Only these stages get a QR token: anything else can't be admitted at the door. */
export function stageHasQr(stage: TicketStage): boolean {
  return stage === "ticket_ready" || stage === "checked_in";
}
