import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { AuthService } from "@/src/features/auth/server";
import { runAsBearer, verifyBearer } from "@/src/features/auth/server";
import type { BearerUser } from "@/src/features/auth";
import type { CurrentUserData } from "@/src/services/models/user.type";
import { rateLimit } from "@/src/lib/rateLimit";
import { logger } from "@/src/lib/logger";

/**
 * Mobile API v1 conventions (docs/mobile-api-v1.md):
 *   - Auth: `Authorization: Bearer <Supabase access token>`; no cookies.
 *   - Success: `{ "ok": true, "data": … }`; failure: `{ "ok": false, "error": { code, message } }`
 *     with a matching HTTP status. Messages are safe to show to the user.
 *   - Per-user rate limit on every route.
 */

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export type ApiContext<P> = {
  req: NextRequest;
  params: P;
  user: CurrentUserData;
  bearer: BearerUser;
};

function fail(status: number, code: string, message: string, headers?: HeadersInit) {
  return NextResponse.json({ ok: false, error: { code, message } }, { status, headers });
}

export function v1<P = Record<string, string>>(
  handler: (ctx: ApiContext<P>) => Promise<unknown>,
  opts: { limit?: number; windowSec?: number; name: string },
) {
  return async (req: NextRequest, route: { params: Promise<P> }) => {
    const bearer = await verifyBearer(req.headers.get("authorization"));
    if (!bearer) return fail(401, "UNAUTHORIZED", "Sign in again.");

    const limited = rateLimit(
      `v1:${opts.name}:${bearer.userId}`,
      opts.limit ?? 120,
      opts.windowSec ?? 60,
    );
    if (!limited.ok) {
      return fail(
        429,
        "RATE_LIMITED",
        `Too many requests. Try again in ${limited.retryAfterSec}s.`,
        {
          "Retry-After": String(limited.retryAfterSec),
        },
      );
    }

    return runAsBearer(bearer, async () => {
      const user = await AuthService.getCurrentUser();
      if (!user) return fail(403, "ACCOUNT_INACTIVE", "This account can't use the app right now.");
      try {
        const params = (await route.params) ?? ({} as P);
        const data = await handler({ req, params, user, bearer });
        return NextResponse.json({ ok: true, data });
      } catch (err) {
        if (err instanceof ApiError) return fail(err.status, err.code, err.message);
        logger.error(`[api/v1/${opts.name}]`, {
          err: err instanceof Error ? err.message : "unknown",
        });
        return fail(500, "SERVER_ERROR", "Something went wrong. Please try again.");
      }
    });
  };
}

/** Parse a JSON body or throw a 400. */
export async function readJson<T = Record<string, unknown>>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new ApiError(400, "BAD_REQUEST", "Send a JSON body.");
  }
}
