import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { TABLES } from "@/data/collections";
import { mayRedirect } from "@/src/lib/readableUrls.logic";
import { decideReadableUrl } from "@/src/lib/readableUrls.resolve";

const all_possible_roles = ["organizer", "vendor", "attendee"];

function redirectToSignIn(request: NextRequest) {
  const isAdminBound = request.nextUrl.pathname.startsWith("/admin");
  const url = new URL(isAdminBound ? "/admin/signin" : "/auth/signin", request.url);
  url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(url);
}

const PUBLIC_PATHS = ["/admin/signin"];

/**
 * Authorization reads (user type, onboarding, profile review, staff/grant access) use the
 * service role with an explicit user-id filter. The session client is only for
 * auth.getUser() and the staff RPC: profile tables are not readable by client roles
 * (server decides), and a failed read must never fall back to "approved" (fail open) or
 * to "pending" (locks an approved vendor out). Read errors answer 503 instead.
 */
let serviceClient: SupabaseClient | null = null;
function service(): SupabaseClient {
  serviceClient ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return serviceClient;
}

function unavailable(request: NextRequest, requestId: string) {
  console.error("[proxy] authorization read failed", {
    requestId,
    path: request.nextUrl.pathname,
  });
  return new NextResponse("Service temporarily unavailable. Please retry.", {
    status: 503,
    headers: { "retry-after": "5", "x-request-id": requestId },
  });
}

const EVENT_PATH = /^\/organizer\/([^/]+)\/(?:events|hackathon)\/([0-9a-f-]{36})(?:\/|$)/i;

/**
 * May a non-organizer open this organizer event page? Staff-team members (the RPC, same
 * rule the RLS policies use) or holders of a live access grant on the event or on its
 * organizer. The URL's organizer must own the event, so a grant cannot be replayed under
 * another tenant's URL. Returns null when a read fails.
 */
async function mayOpenOrganizerEvent(
  supabase: { rpc: SupabaseClient["rpc"] },
  userId: string,
  urlOrganizerId: string,
  eventId: string,
): Promise<boolean | null> {
  const { data: event, error: eventErr } = await service()
    .from(TABLES.EVENTS)
    .select("organizer_id")
    .eq("id", eventId)
    .maybeSingle();
  if (eventErr) return null;
  if (!event || String(event.organizer_id) !== urlOrganizerId) return false;

  const { data: isStaff } = await supabase.rpc("user_is_event_staff", { p_event_id: eventId });
  if (isStaff === true) return true;

  const { data: grants, error: grantErr } = await service()
    .from(TABLES.ACCESS_GRANTS)
    .select("id")
    .eq("grantee_user_id", userId)
    .is("revoked_at", null)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .or(
      `and(scope_type.eq.event,scope_id.eq.${eventId}),and(scope_type.eq.organizer,scope_id.eq.${urlOrganizerId})`,
    )
    .limit(1);
  if (grantErr) return null;
  return (grants ?? []).length > 0;
}

/** Public event pages: readable-URL handling only, never a sign-in gate. */
function isPublicEventPath(pathname: string): boolean {
  return pathname.startsWith("/events/") || pathname.startsWith("/e/");
}

export async function proxy(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();

  if (PUBLIC_PATHS.some((path) => request.nextUrl.pathname.startsWith(path))) {
    const res = NextResponse.next();
    res.headers.set("x-request-id", requestId);
    return res;
  }

  // Readable URLs: an id link is redirected to its readable form; a readable path is
  // served from the id route (pages, actions and the ownership check below use ids).
  const readable = await decideReadableUrl(service(), request.nextUrl.pathname, {
    allowRedirect: mayRedirect(request.method),
  });
  if (readable.action === "redirect") {
    const to = new URL(readable.pathname + request.nextUrl.search, request.url);
    const res = NextResponse.redirect(to, 307);
    res.headers.set("x-request-id", requestId);
    return res;
  }
  const rewriteTo =
    readable.action === "rewrite"
      ? new URL(readable.pathname + request.nextUrl.search, request.url)
      : null;
  /** Path the app serves (ids), used for every authorization decision below. */
  const effectivePath = rewriteTo ? rewriteTo.pathname : request.nextUrl.pathname;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", effectivePath);
  requestHeaders.set("x-request-id", requestId);
  const pass = () =>
    rewriteTo
      ? NextResponse.rewrite(rewriteTo, { request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });

  if (isPublicEventPath(request.nextUrl.pathname)) {
    const res = pass();
    res.headers.set("x-request-id", requestId);
    return res;
  }

  let response = pass();
  response.headers.set("x-request-id", requestId);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = pass();
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) {
    return redirectToSignIn(request);
  }

  const { data: profile, error: profileErr } = await service()
    .from(TABLES.USERS)
    .select("id, user_type, must_reset_password, setup_complete, onboarding_status")
    .eq("id", user.id)
    .maybeSingle();
  if (profileErr) return unavailable(request, requestId);

  if (profile?.must_reset_password && !effectivePath.startsWith("/auth/change-password")) {
    return NextResponse.redirect(new URL("/auth/change-password", request.url));
  }

  const dbType = String(profile?.user_type ?? "").toLowerCase();
  const userType = dbType === "platform_admin" ? "admin" : dbType;
  const roleId = user.id;

  if (!userType) {
    return redirectToSignIn(request);
  }

  if (userType === "admin") {
    return response;
  }

  // Organizer/vendor onboarding gates (setup + payment pending + profile review).
  if (userType === "organizer" || userType === "vendor") {
    const path = effectivePath;
    const onboardingOk =
      path.startsWith("/auth/signup/organizerSetup") ||
      path.startsWith("/auth/signup/vendorSetup") ||
      path.startsWith("/auth/signup/awaiting-approval") ||
      path.startsWith("/auth/signup/choose-role") ||
      path.startsWith("/auth/change-password") ||
      path.startsWith("/auth/callback");
    const status = String(profile?.onboarding_status || "incomplete");
    const setupDone = Boolean(profile?.setup_complete) && status === "complete";

    if (status === "awaiting_payment" && !path.startsWith("/auth/signup/awaiting-approval")) {
      return NextResponse.redirect(new URL("/auth/signup/awaiting-approval", request.url));
    }
    if (
      !setupDone &&
      status !== "awaiting_payment" &&
      (path.startsWith("/organizer") || path.startsWith("/vendor")) &&
      !onboardingOk
    ) {
      const setup =
        userType === "vendor" ? "/auth/signup/vendorSetup" : "/auth/signup/organizerSetup";
      return NextResponse.redirect(new URL(setup, request.url));
    }

    // Self-serve profile review: organizers (review_status) and vendors (status).
    if (
      setupDone &&
      (path.startsWith("/organizer") || path.startsWith("/vendor")) &&
      !path.startsWith("/auth/signup/awaiting-approval")
    ) {
      if (userType === "organizer") {
        const { data: orgProfile, error: orgErr } = await service()
          .from(TABLES.ORGANIZER_PROFILES)
          .select("review_status")
          .eq("user_id", user.id)
          .maybeSingle();
        if (orgErr) return unavailable(request, requestId);
        // No profile row = admin-created/legacy organizer: approved, as before. An explicit
        // pending/rejected review now actually blocks (the read used to be denied by RLS).
        const review = String(orgProfile?.review_status || "approved").toLowerCase();
        if (review !== "approved") {
          return NextResponse.redirect(new URL("/auth/signup/awaiting-approval", request.url));
        }
      } else {
        const { data: vendorProfile, error: vendorErr } = await service()
          .from(TABLES.VENDOR_PROFILES)
          .select("status")
          .eq("user_id", user.id)
          .maybeSingle();
        if (vendorErr) return unavailable(request, requestId);
        const vendorStatus = String(vendorProfile?.status || "pending").toLowerCase();
        const normalized = vendorStatus === "active" ? "approved" : vendorStatus;
        if (normalized === "pending" || normalized === "rejected") {
          return NextResponse.redirect(new URL("/auth/signup/awaiting-approval", request.url));
        }
      }
    }
  }

  // Tenant areas: /organizer/{id}, /vendor/{id}, /attendee/{id} belong to {id}. Pages load
  // data by the URL id, so the URL owner is enforced here, on every request (client-side
  // navigations included) — not left to each page. The only way into someone else's area
  // is an organizer event page the viewer is staff on or holds a live grant for.
  const path = effectivePath;
  const area = /^\/(organizer|vendor|attendee)(?:\/([^/]+))?/.exec(path);
  if (area) {
    const [, role, urlId] = area;
    const ownArea = userType === role && (!urlId || urlId === user.id);
    if (!ownArea) {
      const staffEvent = role === "organizer" ? path.match(EVENT_PATH) : null;
      if (staffEvent) {
        const allowed = await mayOpenOrganizerEvent(
          supabase,
          user.id,
          staffEvent[1]!,
          staffEvent[2]!,
        );
        if (allowed === null) return unavailable(request, requestId);
        if (allowed) return response;
      }
      if (all_possible_roles.includes(userType)) {
        return NextResponse.redirect(new URL(`/${userType}/${roleId}/dashboard`, request.url));
      }
      return redirectToSignIn(request);
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/organizer/:path*",
    "/vendor/:path*",
    "/attendee/:path*",
    "/admin",
    "/admin/:path*",
    "/department",
    "/department/:path*",
    "/clubs/:path*",
    "/auth/change-password",
    "/auth/signup/awaiting-approval",
    // Readable URLs only (no sign-in gate): see isPublicEventPath.
    "/events/:path+",
    "/e/:path+",
  ],
};
