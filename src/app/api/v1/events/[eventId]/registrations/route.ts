import { v1, ApiError, readJson, clientIp } from "@/src/features/mobileApi/server";
import { registerSignedInAttendee } from "@/src/features/registration/server";

export const runtime = "nodejs";

/**
 * Register the signed-in account (its confirmed email) for an event. Body:
 * `{ answers, ticketTierId?, tier?, promoCode?, accessCode?, inviteToken?, paymentProof?,
 *    acceptTerms: true, communityOptIn? }`. The server decides price, discount, capacity,
 * waitlist and approval. Retrying after a timeout is safe: an existing registration for
 * this account comes back with `alreadyRegistered: true`.
 */
export const POST = v1<{ eventId: string }>(
  async ({ req, params, user, bearer }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.eventId)) {
      throw new ApiError(404, "NOT_FOUND", "We couldn't find this event.");
    }
    const body = await readJson(req);
    const result = await registerSignedInAttendee({
      eventId: params.eventId,
      body,
      account: {
        userId: bearer.userId,
        email: bearer.email,
        name: user.name || "",
        emailConfirmed: bearer.emailConfirmed,
      },
      ip: clientIp(req),
      userAgent: req.headers.get("user-agent") || "",
    });
    if (!result.ok) throw new ApiError(result.status, result.code, result.message);
    return result.data;
  },
  { name: "register", limit: 20 },
);
