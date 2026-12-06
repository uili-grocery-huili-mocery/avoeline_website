import { createElement } from "react";
import { NextResponse } from "next/server";
import { AuthActionEmail } from "@/emails/auth-action";
import { getServerEnv } from "@/src/env";
import { sendPlatformEmail } from "@/src/lib/email/resend";
import { logger } from "@/src/lib/logger";
import {
  authEmailText,
  buildAuthEmails,
  verifyHookSignature,
  type AuthEmailHookPayload,
} from "@/src/features/auth/authEmailHook.logic";

export const runtime = "nodejs";

/** Supabase expects `{ error: { http_code, message } }` on failure. */
function fail(httpCode: number, message: string) {
  return NextResponse.json({ error: { http_code: httpCode, message } }, { status: httpCode });
}

/**
 * Supabase Auth Send Email Hook → Resend (aroxes.com).
 * Configure in Supabase: Authentication → Hooks → Send Email → HTTPS
 * `https://<app-domain>/api/auth/email-hook`, secret in SUPABASE_AUTH_EMAIL_HOOK_SECRET.
 */
export async function POST(request: Request) {
  const env = getServerEnv();
  const secret = env.SUPABASE_AUTH_EMAIL_HOOK_SECRET?.trim();
  if (!secret) {
    logger.error("[auth/email-hook] SUPABASE_AUTH_EMAIL_HOOK_SECRET not set");
    return fail(500, "Email hook not configured");
  }

  const body = await request.text();
  const ok = verifyHookSignature({
    secret,
    id: request.headers.get("webhook-id"),
    timestamp: request.headers.get("webhook-timestamp"),
    signature: request.headers.get("webhook-signature"),
    body,
  });
  if (!ok) return fail(401, "Invalid signature");

  let messages;
  try {
    const payload = JSON.parse(body) as AuthEmailHookPayload;
    messages = buildAuthEmails(payload, process.env.NEXT_PUBLIC_SUPABASE_URL || "");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid payload";
    logger.warn("[auth/email-hook] bad payload", { err: message });
    return fail(400, message);
  }

  for (const m of messages) {
    const result = await sendPlatformEmail({
      lane: m.lane,
      to: m.to,
      subject: m.subject,
      react: createElement(AuthActionEmail, {
        heading: m.heading,
        preview: m.preview,
        intro: m.intro,
        name: m.name,
        actionUrl: m.actionUrl,
        actionLabel: m.actionLabel,
        code: m.code,
      }),
      text: authEmailText(m),
      // Login/verify links must never be copied to a shared archive inbox.
      archive: false,
    });
    if (!result.ok) {
      logger.error("[auth/email-hook] send failed", { subject: m.subject, error: result.error });
      return fail(500, "Could not send email. Please try again shortly.");
    }
  }

  return NextResponse.json({});
}
