import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { supabaseAdmin } from "@/data/supabase";

/**
 * Mobile API auth (/api/v1). The app signs in with Supabase Auth and sends its
 * access token as `Authorization: Bearer <jwt>`. A v1 route verifies the token
 * with Supabase and runs its handler inside `runAsBearer`, so
 * `AuthService.getCurrentUser()` — and every check built on it (assertEventActor,
 * staff grants, can()) — sees that user exactly as it would a cookie session.
 *
 * Scoped to the request through AsyncLocalStorage; never a global.
 */

export type BearerUser = { userId: string; email: string; emailConfirmed: boolean };

const store = new AsyncLocalStorage<BearerUser>();

/** The verified bearer user for this request, if the handler runs inside runAsBearer. */
export function currentBearerUser(): BearerUser | null {
  return store.getStore() ?? null;
}

export function runAsBearer<T>(user: BearerUser, fn: () => Promise<T>): Promise<T> {
  return store.run(user, fn);
}

/** Parse `Authorization: Bearer …` and verify it with Supabase Auth. Null if absent/invalid. */
export async function verifyBearer(authorization: string | null): Promise<BearerUser | null> {
  const m = /^Bearer\s+(.+)$/i.exec(String(authorization || "").trim());
  const jwt = m?.[1]?.trim();
  if (!jwt || jwt.length > 4096) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(jwt);
  if (error || !data?.user?.id) return null;
  return {
    userId: data.user.id,
    email: String(data.user.email || "").toLowerCase(),
    emailConfirmed: Boolean(data.user.email_confirmed_at),
  };
}
