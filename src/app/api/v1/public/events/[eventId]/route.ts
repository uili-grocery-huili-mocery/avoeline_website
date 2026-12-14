import { v1Public, ApiError } from "@/src/features/mobileApi/server";
import { getPublicEventView } from "@/src/features/events/server";
import { toAppPublicEvent } from "@/src/features/mobileApi";
import { requestOrigin } from "@/src/lib/appUrl";

export const runtime = "nodejs";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Event detail for the app (works signed out). The same allowlisted view as the public
 * event page: info, schedule, venue, tiers, form fields and the server-computed
 * registration state. Private events: pass `?code=` (access code) or `?invite=` (token).
 */
export const GET = v1Public<{ eventId: string }>(
  async ({ req, params, bearer, user }) => {
    if (!UUID.test(params.eventId))
      throw new ApiError(404, "NOT_FOUND", "We couldn't find this event.");
    const sp = req.nextUrl.searchParams;
    const code = sp.get("code")?.trim().slice(0, 64) || null;
    const token = sp.get("invite")?.trim().slice(0, 256) || null;

    const view = await getPublicEventView(
      params.eventId,
      bearer
        ? {
            userId: bearer.userId,
            email: bearer.emailConfirmed ? bearer.email : null,
            name: user?.name ?? null,
            role: user?.role ?? null,
            userType: user?.userType ?? null,
          }
        : null,
      { code, token },
    );
    const out = toAppPublicEvent(view, requestOrigin(req));
    if (out.notFound) throw new ApiError(404, "NOT_FOUND", "We couldn't find this event.");
    return out;
  },
  { name: "public-event", limit: 120 },
);
