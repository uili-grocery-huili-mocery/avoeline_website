import { NextRequest, NextResponse } from "next/server";
import { requestOrigin } from "@/src/lib/appUrl";
import { createServerClient } from "@supabase/ssr";
import { logger } from "@/src/lib/logger";

export const runtime = "nodejs";

/**
 * Password-reset landing. Signs the user in for the reset, then sends them to
 * /auth/reset-password to choose a new password.
 *
 *  - `?token_hash=…&type=recovery` — link from our reset email (authEmailHook.logic.ts);
 *    verified with verifyOtp, so it works on any device.
 *  - `?code=…` — older PKCE links redirected here from /auth/reset-password.
 *
 * Session cookies can only be written from a route handler or server action, which is
 * why this is not done in the page itself.
 */
export async function GET(req: NextRequest) {
  const origin = requestOrigin(req);
  const tokenHash = req.nextUrl.searchParams.get("token_hash");
  const type = req.nextUrl.searchParams.get("type");
  const code = req.nextUrl.searchParams.get("code");

  const ok = NextResponse.redirect(new URL("/auth/reset-password", origin));
  const expired = () => NextResponse.redirect(new URL("/auth/reset-password?e=expired", origin));

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            ok.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  if (tokenHash && type === "recovery") {
    const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (error) {
      logger.warn("[auth/reset-password/verify] verifyOtp failed", { err: error.message });
      return expired();
    }
    return ok;
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      logger.warn("[auth/reset-password/verify] code exchange failed", { err: error.message });
      return expired();
    }
    return ok;
  }

  return expired();
}
