import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { safeNextPath } from "@/src/lib/appUrl";
import { landingPathFor } from "@/src/services/user.service";

const ROLE_TYPES = new Set(["attendee", "organizer", "vendor", "admin", "platform_admin"]);

/**
 * Post-login / OAuth destination: onboarding + review gates first, then optional
 * same-origin `next` (never used to skip setup / awaiting-approval).
 */
export async function resolvePostAuthDestination(input: {
  userId: string;
  userType: string;
  setupComplete?: boolean | null;
  onboardingStatus?: string | null;
  next?: string | null;
  /** When set (e.g. from AuthService), prefer over a second users read for role standing. */
  presidentOfOrgIds?: string[];
  role?: string;
}): Promise<string> {
  const userId = String(input.userId || "").trim();
  let userType = String(input.userType || "").toLowerCase();
  if (userType === "platform_admin") userType = "admin";

  let setupComplete = input.setupComplete;
  let onboardingStatus = input.onboardingStatus;

  if (setupComplete == null || onboardingStatus == null) {
    const { data: row } = await supabaseAdmin
      .from(TABLES.USERS)
      .select("user_type, setup_complete, onboarding_status")
      .eq("id", userId)
      .maybeSingle();
    if (row) {
      if (!userType || !ROLE_TYPES.has(userType)) {
        userType = String(row.user_type || "").toLowerCase();
        if (userType === "platform_admin") userType = "admin";
      }
      setupComplete = row.setup_complete;
      onboardingStatus = row.onboarding_status;
    }
  }

  let dest = landingPathFor({
    userId,
    userType,
    role: input.role,
    presidentOfOrgIds: input.presidentOfOrgIds,
  });

  if (userType === "organizer" || userType === "vendor") {
    const status = String(onboardingStatus || "incomplete").toLowerCase();
    const complete = Boolean(setupComplete) && status === "complete";

    if (status === "awaiting_payment") {
      dest = "/auth/signup/awaiting-approval";
    } else if (!complete) {
      dest = userType === "vendor" ? "/auth/signup/vendorSetup" : "/auth/signup/organizerSetup";
    } else if (userType === "organizer") {
      const { data: org } = await supabaseAdmin
        .from(TABLES.ORGANIZER_PROFILES)
        .select("review_status")
        .eq("user_id", userId)
        .maybeSingle();
      if (String(org?.review_status || "approved").toLowerCase() !== "approved") {
        dest = "/auth/signup/awaiting-approval";
      }
    } else {
      const { data: vendor } = await supabaseAdmin
        .from(TABLES.VENDOR_PROFILES)
        .select("status")
        .eq("user_id", userId)
        .maybeSingle();
      const statusRaw = String(vendor?.status || "pending").toLowerCase();
      const normalized = statusRaw === "active" ? "approved" : statusRaw;
      if (normalized === "pending" || normalized === "rejected") {
        dest = "/auth/signup/awaiting-approval";
      }
    }
  }

  const next = safeNextPath(input.next);
  const gated =
    dest.includes("organizerSetup") ||
    dest.includes("vendorSetup") ||
    dest.includes("awaiting-approval") ||
    dest.includes("choose-role");
  if (next && !gated) return next;
  return dest;
}
