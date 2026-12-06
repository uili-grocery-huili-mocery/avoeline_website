import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { maybeBootstrapGoogleWorkspaceFromAuth } from "@/src/features/connections/server/bootstrapFromAuth.service";
import { WORKSPACE_OAUTH_CAPABILITY } from "@/src/features/connections/lib/workspaceScopes.logic";
import { parseSignupIntentCookie, SIGNUP_INTENT_COOKIE } from "@/src/features/auth/signupIntent";
import { resolvePostAuthDestination } from "@/src/features/auth/postAuthDestination";
import { oauthRoleUpgrade } from "@/src/features/auth/oauthRoleUpgrade.logic";
import { safeNextPath } from "@/src/lib/appUrl";

export const runtime = "nodejs";

function appOrigin(req: NextRequest): string {
  return req.nextUrl.origin;
}

function copyCookies(from: NextResponse, to: NextResponse) {
  for (const c of from.cookies.getAll()) to.cookies.set(c.name, c.value);
}

function clearIntent(res: NextResponse) {
  res.cookies.set(SIGNUP_INTENT_COOKIE, "", { path: "/", maxAge: 0 });
}

function preferredSignupRole(req: NextRequest, metaType: string): string {
  const fromQuery = String(req.nextUrl.searchParams.get("role") || "").toLowerCase();
  const intent = parseSignupIntentCookie(req.cookies.get(SIGNUP_INTENT_COOKIE)?.value);
  const fromCookie = String(intent?.role || "").toLowerCase();
  for (const candidate of [fromQuery, fromCookie, metaType]) {
    if (["organizer", "vendor", "attendee"].includes(candidate)) return candidate;
  }
  return "";
}

async function ensureRoleProfiles(userId: string, email: string, name: string, userType: string) {
  if (userType === "organizer") {
    await supabaseAdmin.from(TABLES.ORGANIZER_PROFILES).upsert({
      user_id: userId,
      org_name: name,
      review_status: "pending",
    });
  } else if (userType === "vendor") {
    await supabaseAdmin.from(TABLES.VENDOR_PROFILES).upsert({
      user_id: userId,
      business_name: name,
      business_email: email,
      plan_type: "vendor_free",
      status: "pending",
    });
  } else if (userType === "attendee") {
    await supabaseAdmin.from(TABLES.ATTENDEE_PROFILES).upsert({ user_id: userId });
  }
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const next = safeNextPath(req.nextUrl.searchParams.get("next") || "") || "";
  const origin = appOrigin(req);

  if (!code) {
    return NextResponse.redirect(new URL("/auth/signin?e=missing_oauth_code", origin));
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const redirectRes = NextResponse.redirect(new URL("/auth/signin", origin));

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          redirectRes.cookies.set(name, value, options);
        });
      },
    },
  });

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    logger.error("[auth/callback] exchange failed", { err: error?.message });
    return NextResponse.redirect(
      new URL(`/auth/signin?e=${encodeURIComponent(error?.message || "oauth_failed")}`, origin),
    );
  }

  const user = data.user;
  const session = data.session;
  const { data: profile } = await supabaseAdmin
    .from(TABLES.USERS)
    .select("id, user_type, setup_complete, onboarding_status")
    .eq("id", user.id)
    .maybeSingle();

  const metaType = String(user.user_metadata?.user_type || "").toLowerCase();
  const preferred = preferredSignupRole(req, metaType);
  const email = user.email || "";
  const name = String(
    user.user_metadata?.full_name || user.user_metadata?.name || email.split("@")[0] || "User",
  );
  const now = new Date().toISOString();

  let userType = String(profile?.user_type || preferred || "").toLowerCase();
  let setupComplete = profile?.setup_complete ?? false;
  let onboardingStatus = String(profile?.onboarding_status || "incomplete");

  // Attendee rows come from the auth trigger default or earlier event registration.
  // Signing up as organizer/vendor from /auth/signup upgrades them (see logic file).
  const upgradeTo = profile
    ? oauthRoleUpgrade({
        currentType: profile.user_type,
        setupComplete: profile.setup_complete,
        onboardingStatus: profile.onboarding_status,
        queryRole: req.nextUrl.searchParams.get("role"),
        preferredRole: preferred,
      })
    : null;

  if (upgradeTo) {
    userType = upgradeTo;
    setupComplete = false;
    onboardingStatus = "incomplete";
    await supabaseAdmin
      .from(TABLES.USERS)
      .update({
        user_type: userType,
        setup_complete: false,
        onboarding_status: "incomplete",
        updated_at: now,
      })
      .eq("id", user.id);
    await ensureRoleProfiles(user.id, email, name, userType);
  } else if (!profile) {
    if (!userType || !["attendee", "organizer", "vendor"].includes(userType)) {
      const pick = NextResponse.redirect(new URL("/auth/signup/choose-role", origin));
      copyCookies(redirectRes, pick);
      return pick;
    }
    await supabaseAdmin.from(TABLES.USERS).upsert({
      id: user.id,
      email,
      full_name: name,
      user_type: userType,
      account_status: "active",
      setup_complete: userType === "attendee",
      onboarding_status: userType === "attendee" ? "complete" : "incomplete",
      email_verified: Boolean(user.email_confirmed_at),
      email_verified_at: user.email_confirmed_at || null,
      created_at: now,
      updated_at: now,
    });
    setupComplete = userType === "attendee";
    onboardingStatus = userType === "attendee" ? "complete" : "incomplete";
    await ensureRoleProfiles(user.id, email, name, userType);
  } else if (!userType) {
    const pick = NextResponse.redirect(new URL("/auth/signup/choose-role", origin));
    copyCookies(redirectRes, pick);
    return pick;
  } else {
    userType = String(profile.user_type).toLowerCase();
    setupComplete = Boolean(profile.setup_complete);
    onboardingStatus = String(profile.onboarding_status || "incomplete");
  }

  const dest = await resolvePostAuthDestination({
    userId: user.id,
    userType,
    setupComplete,
    onboardingStatus,
    next,
  });

  // Link Gmail / Calendar / Drive into Connections when possible (organizer/vendor).
  const boot = await maybeBootstrapGoogleWorkspaceFromAuth({
    user,
    session,
    userType,
  }).catch((err) => {
    logger.error("[auth/callback] workspace bootstrap failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return { linked: false, needsWorkspaceOAuth: false };
  });

  if (boot.needsWorkspaceOAuth && (userType === "organizer" || userType === "vendor")) {
    const returnTo = encodeURIComponent(dest);
    const loginHint = encodeURIComponent(user.email || "");
    const connectPath = `/api/connections/google/start?capability=${WORKSPACE_OAUTH_CAPABILITY}&ownerType=user&ownerId=${encodeURIComponent(user.id)}&returnTo=${returnTo}&loginHint=${loginHint}`;
    const finalRes = NextResponse.redirect(new URL(connectPath, origin));
    copyCookies(redirectRes, finalRes);
    clearIntent(finalRes);
    return finalRes;
  }

  const finalRes = NextResponse.redirect(new URL(dest, origin));
  copyCookies(redirectRes, finalRes);
  clearIntent(finalRes);
  return finalRes;
}
