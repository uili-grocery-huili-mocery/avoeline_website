"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { TABLES } from "@/data/collections";
import { createSupabaseServer, supabaseAdmin } from "@/data/supabase";
import { AuthService } from "@/src/features/auth/authService";
import { purgeOrgWithAuth, purgeUserWithAuth } from "@/src/features/admin/server";
import { canLeadClub, canManageOrg } from "@/src/features/department/server";
import { TeamEngineService } from "@/src/features/teams/server";
import { UserService } from "@/src/services/user.service";
import {
  confirmsEmail,
  confirmsExactName,
  isBlockedOwner,
  type DeleteOwnKind,
} from "@/src/features/auth/deleteOwnAccount.logic";
import { bestEffortDeleteTenantStorage } from "@/src/features/auth/server/deleteTenantStorage";
import { rateLimit } from "@/src/lib/rateLimit";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";
import { logger } from "@/src/lib/logger";

const inputSchema = z.object({
  kind: z.enum(["organizer", "vendor", "department", "club"]),
  targetId: z.string().uuid("Invalid account id."),
  confirm: z.string().min(1, "Type the confirmation text."),
});

async function orgIdsOwnedOrLed(userId: string): Promise<string[]> {
  const [{ data: owned }, { data: memberships }] = await Promise.all([
    supabaseAdmin.from(TABLES.ORGANIZATIONS).select("id").eq("owner_user_id", userId),
    supabaseAdmin
      .from(TABLES.ORG_MEMBERSHIPS)
      .select("org_id")
      .eq("user_id", userId)
      .in("role", ["department_admin", "president"]),
  ]);
  return [
    ...new Set([
      ...(owned ?? []).map((r) => String(r.id)),
      ...(memberships ?? []).map((r) => String(r.org_id)),
    ]),
  ].filter(Boolean);
}

async function userStillExists(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from(TABLES.USERS)
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  return Boolean(data?.id);
}

export const deleteOwnAccountAction = safeAction({
  input: inputSchema,
  auth: async () => {
    const user = await AuthService.getCurrentUser();
    if (!user?.userId) return safeFail("UNAUTHENTICATED", "Please sign in again.");
    return user;
  },
  run: async (input, user) => {
    const limited = rateLimit(`delete-own:${user.userId}`, 3, 600);
    if (!limited.ok) {
      return safeFail(
        "RATE_LIMIT",
        `Too many delete attempts. Try again in ${limited.retryAfterSec}s.`,
      );
    }

    const full = await UserService.getUserById(user.userId);
    if (
      isBlockedOwner({
        isOwner: full.isOwner,
        userType: full.userType,
        role: full.role,
      })
    ) {
      return safeFail("FORBIDDEN", "Platform owner accounts cannot be self-deleted.");
    }

    const kind = input.kind as DeleteOwnKind;
    const targetId = input.targetId;
    const confirm = input.confirm;

    try {
      if (kind === "organizer") {
        if (targetId !== user.userId) {
          return safeFail("FORBIDDEN", "You can only delete your own organizer account.");
        }
        const ut = String(user.userType || "").toLowerCase();
        if (ut !== "organizer") {
          return safeFail("FORBIDDEN", "This account is not an organizer.");
        }
        if (!confirmsEmail(user.email || "", confirm)) {
          return safeFail("CONFIRM", "Type your account email exactly to confirm.");
        }

        await bestEffortDeleteTenantStorage(user.userId);

        const orgIds = await orgIdsOwnedOrLed(user.userId);
        for (const orgId of orgIds) {
          try {
            await purgeOrgWithAuth(orgId);
          } catch (err) {
            logger.error("[deleteOwnAccount] purgeOrg failed", {
              orgId,
              err: err instanceof Error ? err.message : String(err),
            });
            return safeFail(
              "PURGE_ORG",
              "Could not delete a department or club linked to this account. Contact support.",
            );
          }
        }

        if (await userStillExists(user.userId)) {
          await purgeUserWithAuth(user.userId);
        }
      } else if (kind === "vendor") {
        if (targetId !== user.userId) {
          return safeFail("FORBIDDEN", "You can only delete your own vendor account.");
        }
        const ut = String(user.userType || "").toLowerCase();
        if (ut !== "vendor") {
          return safeFail("FORBIDDEN", "This account is not a vendor.");
        }
        if (!confirmsEmail(user.email || "", confirm)) {
          return safeFail("CONFIRM", "Type your account email exactly to confirm.");
        }

        await bestEffortDeleteTenantStorage(user.userId);
        await purgeUserWithAuth(user.userId);
      } else if (kind === "department") {
        if (!(await canManageOrg(user, targetId))) {
          return safeFail("FORBIDDEN", "You cannot delete this department.");
        }
        const org = await TeamEngineService.getOrg(targetId);
        if (!org || org.type !== "department") {
          return safeFail("NOT_FOUND", "That department does not exist.");
        }
        const isDeptLead =
          org.ownerUid === user.userId ||
          user.orgId === org.id ||
          user.managedOrgIds?.includes(org.id);
        if (!isDeptLead && user.role !== "department_admin") {
          return safeFail("FORBIDDEN", "Only the department admin can delete this department.");
        }
        if (!confirmsExactName(org.name, confirm)) {
          return safeFail("CONFIRM", "Type the exact department name to confirm.");
        }

        if (org.ownerUid) await bestEffortDeleteTenantStorage(String(org.ownerUid));
        await bestEffortDeleteTenantStorage(user.userId);
        await purgeOrgWithAuth(targetId);
      } else if (kind === "club") {
        if (!(await canLeadClub(user, targetId))) {
          return safeFail("FORBIDDEN", "You cannot delete this club.");
        }
        const org = await TeamEngineService.getOrg(targetId);
        if (!org || org.type !== "club") {
          return safeFail("NOT_FOUND", "That club does not exist.");
        }
        if (!confirmsExactName(org.name, confirm)) {
          return safeFail("CONFIRM", "Type the exact club name to confirm.");
        }

        if (org.ownerUid) await bestEffortDeleteTenantStorage(String(org.ownerUid));
        await bestEffortDeleteTenantStorage(user.userId);
        await purgeOrgWithAuth(targetId);
      } else {
        return safeFail("VALIDATION", "Unknown delete kind.");
      }
    } catch (err) {
      logger.error("[deleteOwnAccount] purge failed", {
        kind,
        targetId,
        err: err instanceof Error ? err.message : String(err),
      });
      return safeFail(
        "PURGE",
        "Could not fully delete this account. Related records may still be in use. Contact support.",
      );
    }

    const supabase = await createSupabaseServer();
    await supabase.auth.signOut().catch(() => {});
    redirect("/auth/signin?ok=account_deleted");
    return safeOk(undefined);
  },
});
