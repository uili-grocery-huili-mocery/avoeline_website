import { NextRequest, NextResponse } from "next/server";
import { requestOrigin } from "@/src/lib/appUrl";
import { AuthService } from "@/src/features/auth/server";
import { handleOAuthCallback } from "@/src/features/connections/server";
import { logger } from "@/src/lib/logger";

export const runtime = "nodejs";

export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");
  const oauthErrorDescription = req.nextUrl.searchParams.get("error_description");

  const user = await AuthService.getCurrentUser();
  if (!user) {
    const next = `/api/connections/${provider}/callback?${req.nextUrl.searchParams.toString()}`;
    return NextResponse.redirect(
      new URL(`/auth/signin?next=${encodeURIComponent(next)}`, requestOrigin(req)),
    );
  }

  try {
    const { redirectTo } = await handleOAuthCallback({
      provider,
      code,
      state,
      oauthError,
      oauthErrorDescription,
      userId: user.userId,
      origin: requestOrigin(req),
    });
    return NextResponse.redirect(new URL(redirectTo, requestOrigin(req)));
  } catch (err) {
    logger.error("[connections/callback]", {
      err: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.redirect(
      new URL(
        `/organizer/${user.userId}/settings/connections?e=${encodeURIComponent(
          err instanceof Error ? err.message : "Connect failed",
        )}`,
        requestOrigin(req),
      ),
    );
  }
}
