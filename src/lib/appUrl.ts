import { headers } from "next/headers";

/**
 * An absolute URL for this deployment.
 *
 * Prefer `NEXT_PUBLIC_SITE_URL` when set (production / custom domains such as
 * avoeline.aroxes.com). Without it, derive from the incoming request so local
 * `next dev` and Vercel preview hosts still work.
 *
 * OAuth: Google sign-in passes this origin into Supabase `redirectTo`
 * (`/auth/callback`). Supabase Site URL + Redirect allow list must also match
 * the public domain — otherwise Auth falls back to Site URL (often localhost).
 *
 * Server-only: `headers()` throws outside a request scope.
 */
export async function absoluteUrl(path: string): Promise<string> {
  const normalized = path.startsWith("/") ? path : `/${path}`;

  const configured = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/$/, "");
  if (configured) {
    return `${configured}${normalized}`;
  }

  const h = await headers();

  // A chain of proxies appends rather than replaces, so these can arrive as
  // "a.com, b.internal" -- the first entry is the host the visitor actually
  // typed, which is the one belonging in an emailed link.
  const first = (value: string | null) => value?.split(",")[0]?.trim() || null;

  // `x-forwarded-host` before `host`: behind Vercel's edge, and behind any
  // rewrite or proxy, `host` can be the internal hostname the request was
  // routed to rather than the domain the visitor is on. Getting that wrong
  // puts an unreachable link in an email nobody can correct afterwards.
  const host = first(h.get("x-forwarded-host")) ?? first(h.get("host")) ?? "localhost:3000";
  const proto =
    first(h.get("x-forwarded-proto")) ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");

  return `${proto}://${host}${normalized}`;
}

/** The public registration link for an event -- the URL organizers share. */
/**
 * The public origin for redirects built inside route handlers.
 *
 * Don't use `req.nextUrl.origin` for that: behind a reverse proxy (Caddy on the
 * Lightsail server) it is the app's internal address, e.g. `https://localhost:3000`,
 * so every redirect would send the visitor somewhere unreachable. Same order as
 * `absoluteUrl`: NEXT_PUBLIC_SITE_URL, then forwarded/host headers, then nextUrl.
 */
export function requestOrigin(req: { headers: Headers; nextUrl: { origin: string } }): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/$/, "");
  if (configured) return configured;

  const first = (value: string | null) => value?.split(",")[0]?.trim() || null;
  const host = first(req.headers.get("x-forwarded-host")) ?? first(req.headers.get("host"));
  if (!host) return req.nextUrl.origin;
  const proto =
    first(req.headers.get("x-forwarded-proto")) ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

export function registrationPath(eventId: string): string {
  return `/events/${eventId}`;
}

/**
 * Only ever follow a same-origin path. `//evil.com` and `/\evil.com` are both
 * treated as absolute URLs by browsers — unchecked `next` would be an open redirect.
 */
export function safeNextPath(value: unknown): string | null {
  const path = typeof value === "string" ? value : "";
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return null;
  return path;
}

/**
 * Signed-out visitors belong on sign-in, not sign-up. `next` is only attached
 * when it is a same-origin path — the same rule the sign-in page re-checks.
 */
export function signInPath(next?: string): string {
  const safe = safeNextPath(next);
  if (!safe) return "/auth/signin";
  return `/auth/signin?next=${encodeURIComponent(safe)}`;
}

/** Admin panel entry — same `next` hardening as public sign-in. */
export function adminSignInPath(next?: string): string {
  const safe = safeNextPath(next);
  if (!safe) return "/admin/signin";
  return `/admin/signin?next=${encodeURIComponent(safe)}`;
}
