import "server-only";

import { createElement } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { GenericNotificationEmail } from "@/emails/generic-notification";
import { sendPlatformEmail } from "@/src/lib/email/resend";
import { logger } from "@/src/lib/logger";
import { absoluteUrl } from "@/src/lib/appUrl";
import {
  createPlatformAlert,
  hasRecentPlatformAlert,
} from "@/src/features/admin/platformAlerts.service";
import {
  READ_ONLY_DAYS,
  RENEWAL_LEEWAY_DAYS,
  renewalReminderStage,
  type RenewalStage,
} from "./tenantModules.logic";

type InstallRow = {
  id: string;
  user_id: string | null;
  org_id: string | null;
  module_key: string;
  status: string;
  current_period_end: string | null;
  installed_by: string | null;
};

function copyFor(stage: RenewalStage, name: string, end: Date) {
  const day = end.toDateString();
  switch (stage) {
    case "week":
      return {
        subject: `${name} renews on ${day}`,
        body: `Your ${name} module's paid term ends on ${day}. Renew from the Modules page to keep it running without a break.`,
      };
    case "day":
      return {
        subject: `${name} ends tomorrow`,
        body: `Your ${name} module's paid term ends on ${day}. Renew today to avoid any interruption.`,
      };
    case "ended":
      return {
        subject: `${name} term has ended — ${RENEWAL_LEEWAY_DAYS} days to renew`,
        body: `Your ${name} term ended on ${day}. It keeps working for ${RENEWAL_LEEWAY_DAYS} days after that; renew from the Modules page before then.`,
      };
    case "lapsed":
      return {
        subject: `${name} is now read-only`,
        body: `${name} has switched off. For the next ${READ_ONLY_DAYS} days you can still open and read its data, but changes are blocked. Renew from the Modules page to switch it back on — nothing has been deleted.`,
      };
  }
}

/** Who to tell: the installing user, or for a club/department install its owner and installer. */
async function recipientsFor(row: InstallRow): Promise<{ userId: string; modulesPath: string }[]> {
  if (row.user_id) {
    const { data: vendor } = await supabaseAdmin
      .from(TABLES.VENDOR_PROFILES)
      .select("user_id")
      .eq("user_id", row.user_id)
      .maybeSingle();
    const base = vendor ? "vendor" : "organizer";
    return [{ userId: row.user_id, modulesPath: `/${base}/${row.user_id}/modules` }];
  }
  if (!row.org_id) return [];
  const { data: org } = await supabaseAdmin
    .from(TABLES.ORGANIZATIONS)
    .select("owner_user_id, org_type")
    .eq("id", row.org_id)
    .maybeSingle();
  const modulesPath =
    org?.org_type === "club" ? `/clubs/${row.org_id}/modules` : "/department/modules";
  const ids = [...new Set([org?.owner_user_id, row.installed_by].filter(Boolean) as string[])];
  return ids.map((userId) => ({ userId, modulesPath }));
}

/**
 * S4 · Daily: email tenants whose paid module terms are about to end, have ended,
 * or have just switched to read-only. Each stage is sent once per install
 * (recorded as a platform alert keyed by stage + install id).
 */
export async function runModuleRenewalReminders(now = new Date()) {
  const nowIso = now.toISOString();
  const from = new Date(now.getTime() - (RENEWAL_LEEWAY_DAYS + 3) * 86_400_000).toISOString();
  const to = new Date(now.getTime() + 7 * 86_400_000).toISOString();
  const { data, error } = await supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .select("id, user_id, org_id, module_key, status, current_period_end, installed_by")
    .eq("status", "active")
    .not("current_period_end", "is", null)
    .gte("current_period_end", from)
    .lte("current_period_end", to)
    .limit(500);
  if (error) {
    logger.error("[module-renewals] query failed", { err: error.message });
    return { ok: false as const, error: error.message };
  }

  const rows = (data ?? []) as InstallRow[];
  const keys = [...new Set(rows.map((r) => r.module_key))];
  const { data: mods } = keys.length
    ? await supabaseAdmin.from(TABLES.MODULES).select("key, name").in("key", keys)
    : { data: [] as { key: string; name: string }[] };
  const nameByKey = new Map((mods ?? []).map((m) => [String(m.key), String(m.name)]));

  let emailed = 0;
  let skipped = 0;
  for (const row of rows) {
    const stage = renewalReminderStage(row, nowIso);
    if (!stage) {
      skipped += 1;
      continue;
    }
    const kind = `module_renewal_${stage}:${row.id}`;
    const name = nameByKey.get(row.module_key) || row.module_key;
    const copy = copyFor(stage, name, new Date(row.current_period_end!));
    for (const r of await recipientsFor(row)) {
      if (await hasRecentPlatformAlert({ kind, targetUserId: r.userId, withinDays: 45 })) {
        skipped += 1;
        continue;
      }
      const { data: user } = await supabaseAdmin
        .from(TABLES.USERS)
        .select("email")
        .eq("id", r.userId)
        .maybeSingle();
      if (!user?.email) continue;
      const link = await absoluteUrl(r.modulesPath);
      const sent = await sendPlatformEmail({
        lane: "billing",
        to: user.email,
        subject: copy.subject,
        react: createElement(GenericNotificationEmail, {
          heading: copy.subject,
          body: `${copy.body}\n\n${link}`,
        }),
      })
        .then((res) => res.ok)
        .catch((err) => {
          logger.warn("[module-renewals] email failed", { err: String(err) });
          return false;
        });
      if (!sent) continue;
      await createPlatformAlert({
        kind,
        title: `Module renewal (${stage}): ${name}`,
        body: `Reminder sent for install ${row.id}.`,
        href: "/admin/modules",
        targetUserId: r.userId,
      });
      emailed += 1;
    }
  }
  return { ok: true as const, candidates: rows.length, emailed, skipped };
}
