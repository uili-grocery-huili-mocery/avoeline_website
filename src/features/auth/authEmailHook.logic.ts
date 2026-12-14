import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Supabase Auth "Send Email Hook" (HTTPS) — pure helpers.
 *
 * Supabase signs the request with Standard Webhooks headers
 * (`webhook-id`, `webhook-timestamp`, `webhook-signature`) using the secret
 * shown in Dashboard → Authentication → Hooks (`v1,whsec_<base64>`).
 * The route verifies, then sends the email through Resend from aroxes.com.
 */

export const HOOK_TOLERANCE_SEC = 5 * 60;

export type AuthEmailActionType =
  "signup" | "invite" | "magiclink" | "recovery" | "email_change" | "email" | "reauthentication";

export type AuthEmailHookPayload = {
  user: {
    id?: string;
    email?: string;
    new_email?: string;
    user_metadata?: Record<string, unknown> | null;
  };
  email_data: {
    token?: string;
    token_hash?: string;
    redirect_to?: string;
    email_action_type: string;
    site_url?: string;
    token_new?: string;
    token_hash_new?: string;
  };
};

export type AuthEmailLane = "onboarding" | "security";

export type AuthEmailMessage = {
  to: string;
  lane: AuthEmailLane;
  subject: string;
  heading: string;
  preview: string;
  intro: string;
  actionUrl?: string;
  actionLabel?: string;
  /** One-time code shown in the body (also valid instead of the link). */
  code?: string;
  name?: string;
};

function secretKey(secret: string): Buffer | null {
  const raw = secret
    .trim()
    .replace(/^v1,/, "")
    .replace(/^whsec_/, "");
  if (!raw) return null;
  try {
    const key = Buffer.from(raw, "base64");
    return key.length ? key : null;
  } catch {
    return null;
  }
}

/** Verify a Standard Webhooks signature. Returns false on any mismatch. */
export function verifyHookSignature(input: {
  secret: string;
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  body: string;
  nowSec?: number;
}): boolean {
  const { id, timestamp, signature, body } = input;
  if (!id || !timestamp || !signature) return false;
  const key = secretKey(input.secret);
  if (!key) return false;

  const ts = Number(timestamp);
  const now = input.nowSec ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > HOOK_TOLERANCE_SEC) return false;

  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  // Header may carry several space-separated "v1,<base64>" signatures (key rotation).
  for (const part of signature.split(" ")) {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) continue;
    let given: Buffer;
    try {
      given = Buffer.from(sig, "base64");
    } catch {
      continue;
    }
    if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
  }
  return false;
}

function verifyLink(
  supabaseUrl: string,
  tokenHash: string,
  type: string,
  redirectTo: string,
): string {
  const base = supabaseUrl.replace(/\/+$/, "");
  const params = new URLSearchParams({ token: tokenHash, type });
  if (redirectTo) params.set("redirect_to", redirectTo);
  return `${base}/auth/v1/verify?${params.toString()}`;
}

/**
 * Password-reset link straight to the app (`/auth/reset-password/verify`), which calls
 * `verifyOtp({ type: "recovery", token_hash })` server-side. Unlike the Supabase verify →
 * PKCE `?code=` round trip, this needs no code-verifier cookie, so the link works when the
 * email is opened on a different device or browser than the one that asked for it.
 * Falls back to the Supabase verify link when the app origin is unknown.
 */
function recoveryLink(
  supabaseUrl: string,
  tokenHash: string,
  redirectTo: string,
  siteUrl: string,
): string {
  let origin = "";
  for (const candidate of [redirectTo, siteUrl]) {
    try {
      if (candidate) {
        origin = new URL(candidate).origin;
        break;
      }
    } catch {
      // not an absolute URL; try the next one
    }
  }
  if (!origin) return verifyLink(supabaseUrl, tokenHash, "recovery", redirectTo);
  const params = new URLSearchParams({ token_hash: tokenHash, type: "recovery" });
  return `${origin}/auth/reset-password/verify?${params.toString()}`;
}

function displayName(user: AuthEmailHookPayload["user"]): string | undefined {
  const meta = user.user_metadata ?? {};
  const name = meta.full_name ?? meta.name;
  return typeof name === "string" && name.trim() ? name.trim() : undefined;
}

/**
 * Turn a hook payload into the emails to send. Throws on an unknown action
 * or a payload missing what that action needs (the route returns an error so
 * Supabase reports the failure instead of silently dropping the email).
 */
export function buildAuthEmails(
  payload: AuthEmailHookPayload,
  supabaseUrl: string,
): AuthEmailMessage[] {
  const user = payload?.user ?? {};
  const data = payload?.email_data;
  if (!data?.email_action_type) throw new Error("Missing email_action_type");

  const type = data.email_action_type as AuthEmailActionType;
  const redirectTo = data.redirect_to || data.site_url || "";
  const name = displayName(user);
  const email = String(user.email || "").trim();
  const link = (hash?: string, linkType: string = type) =>
    hash ? verifyLink(supabaseUrl, hash, linkType, redirectTo) : undefined;

  const need = (value: string | undefined, what: string): string => {
    if (!value) throw new Error(`Missing ${what} for ${type}`);
    return value;
  };

  switch (type) {
    case "signup":
    case "email":
      return [
        {
          to: need(email, "user.email"),
          lane: "onboarding",
          subject: "Confirm your email for Avoeline",
          heading: "Confirm your email",
          preview: "One click to finish creating your Avoeline account.",
          intro:
            "Thanks for signing up. Confirm this email address to finish creating your account.",
          actionUrl: link(need(data.token_hash, "token_hash"), "signup"),
          actionLabel: "Confirm email",
          code: data.token,
          name,
        },
      ];
    case "invite":
      return [
        {
          to: need(email, "user.email"),
          lane: "onboarding",
          subject: "You're invited to Avoeline",
          heading: "You're invited",
          preview: "Accept your invitation to Avoeline.",
          intro:
            "You've been invited to join Avoeline. Accept the invitation to set up your account.",
          actionUrl: link(need(data.token_hash, "token_hash")),
          actionLabel: "Accept invitation",
          name,
        },
      ];
    case "magiclink":
      return [
        {
          to: need(email, "user.email"),
          lane: "security",
          subject: "Your Avoeline sign-in link",
          heading: "Sign in to Avoeline",
          preview: "Your one-time sign-in link.",
          intro: "Use this link to sign in. It works once and expires soon.",
          actionUrl: link(need(data.token_hash, "token_hash")),
          actionLabel: "Sign in",
          code: data.token,
          name,
        },
      ];
    case "recovery":
      return [
        {
          to: need(email, "user.email"),
          lane: "security",
          subject: "Reset your Avoeline password",
          heading: "Reset your password",
          preview: "Choose a new password for your Avoeline account.",
          intro:
            "We received a request to reset your password. Use the button below to choose a new one.",
          actionUrl: recoveryLink(
            supabaseUrl,
            need(data.token_hash, "token_hash"),
            redirectTo,
            data.site_url || "",
          ),
          actionLabel: "Reset password",
          // No code: the reset page has nowhere to type one, and the link works on any device.
          name,
        },
      ];
    case "reauthentication":
      return [
        {
          to: need(email, "user.email"),
          lane: "security",
          subject: "Your Avoeline verification code",
          heading: "Confirm it's you",
          preview: "Your one-time verification code.",
          intro: "Enter this code to confirm the change to your account.",
          code: need(data.token, "token"),
          name,
        },
      ];
    case "email_change": {
      // Supabase: token/token_hash belong to the NEW address; token_new/token_hash_new
      // to the CURRENT address (only present when Secure Email Change is on).
      const out: AuthEmailMessage[] = [];
      const newEmail = String(user.new_email || "").trim();
      if (newEmail && data.token_hash) {
        out.push({
          to: newEmail,
          lane: "security",
          subject: "Confirm your new Avoeline email",
          heading: "Confirm your new email",
          preview: "Confirm this address for your Avoeline account.",
          intro: `Confirm that you want to use this address for your Avoeline account instead of ${email || "your current email"}.`,
          actionUrl: link(data.token_hash, "email_change"),
          actionLabel: "Confirm new email",
          code: data.token,
          name,
        });
      }
      if (email && data.token_hash_new) {
        out.push({
          to: email,
          lane: "security",
          subject: "Confirm your Avoeline email change",
          heading: "Confirm email change",
          preview: "Someone asked to change the email on your Avoeline account.",
          intro: `A request was made to change your account email to ${newEmail || "a new address"}. Confirm only if this was you.`,
          actionUrl: link(data.token_hash_new, "email_change"),
          actionLabel: "Confirm change",
          code: data.token_new,
          name,
        });
      }
      if (!out.length) throw new Error("Missing addresses or tokens for email_change");
      return out;
    }
    default:
      throw new Error(`Unsupported email_action_type: ${String(type)}`);
  }
}

/** Plain-text body (deliverability: always send a text part with the HTML). */
export function authEmailText(m: AuthEmailMessage): string {
  const lines = [`Hello ${m.name || "there"},`, "", m.intro];
  if (m.actionUrl) lines.push("", `${m.actionLabel || "Open"}: ${m.actionUrl}`);
  if (m.code) lines.push("", `Your code: ${m.code}`);
  lines.push(
    "",
    "If you didn't request this, you can ignore this email.",
    "",
    "— Avoeline by Aroxes",
  );
  return lines.join("\n");
}
