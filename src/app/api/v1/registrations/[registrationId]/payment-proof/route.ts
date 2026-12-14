import { v1, ApiError, readJson } from "@/src/features/mobileApi/server";
import { attachPaymentProof } from "@/src/features/registration/server";

export const runtime = "nodejs";

/**
 * Attach a payment screenshot to the account's own registration that is waiting for
 * payment. Body: `{ "fileRef": "file:{id}" }` from POST /events/{eventId}/uploads.
 */
export const POST = v1<{ registrationId: string }>(
  async ({ req, params, bearer }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.registrationId)) {
      throw new ApiError(404, "NOT_FOUND", "We couldn't find that registration.");
    }
    const body = await readJson<{ fileRef?: unknown }>(req);
    const result = await attachPaymentProof({
      registrationId: params.registrationId,
      fileRef: String(body.fileRef ?? "").trim(),
      account: {
        userId: bearer.userId,
        email: bearer.email,
        emailConfirmed: bearer.emailConfirmed,
      },
    });
    if (!result.ok) throw new ApiError(result.status, result.code, result.message);
    return result.data;
  },
  { name: "payment-proof", limit: 20 },
);
