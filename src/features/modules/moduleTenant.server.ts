import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import type { CurrentUserData } from "@/src/services/models/user.type";
import { canLeadClub, canManageOrg } from "@/src/features/department/orgScope";
import type { ModuleAudience, ModuleTenant } from "./tenantModules.service";

/**
 * Form/page scope for the Modules screen: "user" (the signed-in organizer/vendor)
 * or "org:<uuid>" (a club or department the user may manage). Returns null when
 * the user may not manage that tenant.
 */
export async function resolveModuleTenant(
  user: CurrentUserData | null,
  scope: string | null | undefined,
): Promise<{ tenant: ModuleTenant; path: string } | null> {
  if (!user?.userId) return null;
  const raw = String(scope || "user");

  if (raw === "user") {
    const t = String(user.userType || "").toLowerCase();
    if (t !== "organizer" && t !== "vendor") return null;
    const audience = t as ModuleAudience;
    return {
      tenant: { kind: "user", userId: user.userId, audience },
      path: `/${audience}/${user.userId}/modules`,
    };
  }

  const m = /^org:([0-9a-f-]{36})$/i.exec(raw);
  if (!m) return null;
  const orgId = m[1]!;
  const { data: org } = await supabaseAdmin
    .from(TABLES.ORGANIZATIONS)
    .select("id, org_type")
    .eq("id", orgId)
    .maybeSingle();
  if (!org) return null;

  if (org.org_type === "club") {
    if (!(await canLeadClub(user, orgId))) return null;
    return {
      tenant: { kind: "org", orgId, orgType: "club", actorId: user.userId },
      path: `/clubs/${orgId}/modules`,
    };
  }
  if (org.org_type === "department") {
    if (!(await canManageOrg(user, orgId))) return null;
    return {
      tenant: { kind: "org", orgId, orgType: "department", actorId: user.userId },
      path: "/department/modules",
    };
  }
  return null;
}
