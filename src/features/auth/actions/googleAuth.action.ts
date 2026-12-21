"use server";

import { headers } from "next/headers";
import { createSupabaseServer } from "@/data/supabase";
import { absoluteUrl, safeNextPath } from "@/src/lib/appUrl";
import { rateLimit } from "@/src/lib/rateLimit";
import { mergeSignupIntent } from "@/src/features/auth/signupIntent";

export async function startGoogleAuthAction(input: {
  next?: string;
  /** Prefill role for new Google users (organizer | vendor | attendee). */
  userType?: string;
}): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const ip =
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ||
    (await headers()).get("x-real-ip") ||
    "anon";
  const limited = rateLimit(`oauth:google:${ip}`, 20, 60);
  if (!limited.ok) {
    return {
      ok: false,
      error: `Too many Google sign-in attempts. Try again in ${limited.retryAfterSec}s.`,
    };
  }

  const supabase = await createSupabaseServer();
  const userType = String(input.userType || "").toLowerCase();
  const roleOk = ["organizer", "vendor", "attendee"].includes(userType);
  if (roleOk) {
    await mergeSignupIntent({ role: userType });
  }

  const params = new URLSearchParams();
  const next = safeNextPath(input.next);
  if (next) params.set("next", next);
  if (roleOk) params.set("role", userType);
  const q = params.toString();
  const redirectTo = await absoluteUrl(`/auth/callback${q ? `?${q}` : ""}`);

  // Sign-in asks only for identity. Gmail / Calendar / Drive are requested later,
  // when the organizer clicks "Connect Google" (incremental authorization), so
  // creating an account never shows Google's sensitive-scope consent screen.
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      scopes: "openid email profile",
      queryParams: { prompt: "select_account" },
      ...(roleOk ? { data: { user_type: userType } } : {}),
    },
  });
  if (error || !data.url) {
    return { ok: false, error: error?.message || "Could not start Google sign-in." };
  }
  return { ok: true, url: data.url };
}
