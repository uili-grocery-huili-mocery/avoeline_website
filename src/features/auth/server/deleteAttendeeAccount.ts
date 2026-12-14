import "server-only";

import { supabaseAdmin } from "@/data/supabase";
import { UserService } from "@/src/services/user.service";
import { rateLimit } from "@/src/lib/rateLimit";
import { logger } from "@/src/lib/logger";
import { confirmsEmail, isBlockedOwner } from "../deleteOwnAccount.logic";

export type DeleteAttendeeResult =
  { ok: true } | { ok: false; status: number; code: string; message: string };

/**
 * Self-service deletion of an attendee account (mobile app; store requirement).
 *
 * Organizers keep their records: registrations, certificates, payments and hackathon
 * rows stay on their events, detached from the account (owner decision 2026-12-14);
 * the person's own data (profile, reviews, notifications, tickets for support, staff
 * memberships) and the login are deleted. See migration 20261214130000.
 *
 * Organizer, vendor, department and club accounts own tenant data and are deleted from
 * the website (Settings → Delete account), never from here.
 */
export async function deleteAttendeeAccount(input: {
  userId: string;
  email: string;
  confirm: string;
}): Promise<DeleteAttendeeResult> {
  const limited = rateLimit(`app-delete:${input.userId}`, 3, 600);
  if (!limited.ok) {
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
      message: `Too many attempts. Try again in ${limited.retryAfterSec}s.`,
    };
  }

  const user = await UserService.getUserById(input.userId).catch(() => null);
  if (!user) {
    return { ok: false, status: 404, code: "NOT_FOUND", message: "This account no longer exists." };
  }
  if (isBlockedOwner({ isOwner: user.isOwner, userType: user.userType, role: user.role })) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Platform owner accounts can't be deleted from the app.",
    };
  }
  if (String(user.userType || "").toLowerCase() !== "attendee") {
    return {
      ok: false,
      status: 403,
      code: "WEB_ONLY",
      message:
        "Organizer and vendor accounts are deleted on the website: Settings → Delete account.",
    };
  }
  if (!confirmsEmail(input.email, input.confirm)) {
    return {
      ok: false,
      status: 400,
      code: "CONFIRM",
      message: "Type your account email exactly to confirm.",
    };
  }

  const { error } = await supabaseAdmin.rpc("attendee_self_delete", { target: input.userId });
  if (error) {
    logger.error("[deleteAttendeeAccount] purge", { err: error.message });
    return {
      ok: false,
      status: 500,
      code: "SERVER_ERROR",
      message: "We couldn't delete your account. Please try again or contact support.",
    };
  }
  const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(input.userId);
  if (authErr) {
    // Profile data is already gone; the login is retried by support if this ever fails.
    logger.error("[deleteAttendeeAccount] auth user", { err: authErr.message });
  }
  return { ok: true };
}
