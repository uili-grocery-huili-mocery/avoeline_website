import { NextRequest, NextResponse } from "next/server";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { createPlatformAlert, hasRecentPlatformAlert } from "@/src/features/admin/server";
import {
  sendPlanChangedEmail,
  sendPlanExpiryReminderEmail,
  sendPlanReadOnlyEmail,
} from "@/src/features/email/server";
import { downgradeEndedPlan, endedAccountPlans, planNameOf } from "@/src/features/plans/server";
import { logger } from "@/src/lib/logger";
import { PLAN_READ_ONLY_DAYS, planLapseState, readOnlyUntil } from "@/src/lib/planLapse.logic";

export const runtime = "nodejs";

function authorizeCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = req.headers.get("authorization");
  if (auth === `Bearer ${secret}`) return true;
  const q = req.nextUrl.searchParams.get("secret") || req.nextUrl.searchParams.get("cron_secret");
  return q === secret;
}

/**
 * Daily account plan job (safe to run twice):
 *  1. reminds organizers whose plan ends within 5 days;
 *  2. tells organizers whose plan just ended that it is read-only for 30 days;
 *  3. moves accounts to Free once those 30 days are over.
 * Protect with CRON_SECRET (Authorization: Bearer … or ?secret=).
 */
export async function GET(req: NextRequest) {
  if (!authorizeCron(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const inFiveDays = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);

  // Organizers and vendors whose paid plan ends within 5 days.
  const soon = (table: string) =>
    supabaseAdmin
      .from(table)
      .select("user_id, plan_type, plan_expires_at")
      .not("plan_expires_at", "is", null)
      .gt("plan_expires_at", now.toISOString())
      .lte("plan_expires_at", inFiveDays.toISOString());
  const [orgSoon, vendorSoon] = await Promise.all([
    soon(TABLES.ORGANIZER_PROFILES),
    soon(TABLES.VENDOR_PROFILES),
  ]);
  const error = orgSoon.error ?? vendorSoon.error;
  const rows = [...(orgSoon.data ?? []), ...(vendorSoon.data ?? [])];

  if (error) {
    logger.error("[cron/plan-expiry] query failed", { err: error.message });
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  let emailed = 0;
  let skipped = 0;
  const failures: string[] = [];

  for (const row of rows ?? []) {
    const userId = row.user_id;
    const expiresAt = row.plan_expires_at;
    if (!userId || !expiresAt) {
      skipped += 1;
      continue;
    }

    const recent = await hasRecentPlatformAlert({
      kind: "plan_expiry_reminder",
      targetUserId: userId,
      withinDays: 6,
    });
    if (recent) {
      skipped += 1;
      continue;
    }

    const planName = row.plan_type || "current";
    const mail = await sendPlanExpiryReminderEmail({
      organizerId: userId,
      planName,
      expiresAt,
    }).catch((err) => {
      logger.warn("[cron/plan-expiry] email failed", {
        userId,
        err: err instanceof Error ? err.message : "unknown",
      });
      return { ok: false as const, error: "send failed" };
    });

    await createPlatformAlert({
      kind: "plan_expiry_reminder",
      title: `Plan expiry: ${planName}`,
      body: `Organizer plan expires ${expiresAt}.`,
      href: "/admin/tenants",
      targetUserId: userId,
    });

    if (mail.ok) emailed += 1;
    else failures.push(userId);
  }

  // 2 and 3: plans whose end date has passed.
  let readOnlyNotified = 0;
  let downgraded = 0;
  let ended: Awaited<ReturnType<typeof endedAccountPlans>> = [];
  try {
    ended = await endedAccountPlans(now.toISOString());
  } catch (err) {
    logger.error("[cron/plan-expiry] ended query failed", {
      err: err instanceof Error ? err.message : "unknown",
    });
  }
  for (const row of ended) {
    try {
      const planName = await planNameOf(row.planKey);
      if (planLapseState(row.expiresAt, now) === "read_only") {
        const told = await hasRecentPlatformAlert({
          kind: "plan_read_only",
          targetUserId: row.userId,
          withinDays: PLAN_READ_ONLY_DAYS + 1,
        });
        if (told) continue;
        const until = readOnlyUntil(row.expiresAt).toISOString();
        await sendPlanReadOnlyEmail({ organizerId: row.userId, planName, readOnlyUntil: until });
        await createPlatformAlert({
          kind: "plan_read_only",
          title: `Plan ended: ${planName}`,
          body: `Read-only until ${until.slice(0, 10)}, then Free.`,
          href: "/admin/tenants",
          targetUserId: row.userId,
        });
        readOnlyNotified += 1;
        continue;
      }
      if (await downgradeEndedPlan(row)) {
        downgraded += 1;
        await sendPlanChangedEmail({
          organizerId: row.userId,
          fromPlan: planName,
          toPlan: row.audience === "vendor" ? "Vendor Free" : "Free",
          reason: `Your plan ended and the ${PLAN_READ_ONLY_DAYS}-day read-only period is over. Nothing was deleted; renew any time from Plan and billing.`,
        }).catch(() => undefined);
        await createPlatformAlert({
          kind: "plan_changed",
          title: `Plan: ${row.planKey} → ${row.audience === "vendor" ? "vendor_free" : "free"} (ended)`,
          body: `${row.userId} (${row.audience}) moved to the free plan after the read-only period.`,
          href: "/admin/tenants",
          targetUserId: row.userId,
        });
      }
    } catch (err) {
      failures.push(row.userId);
      logger.warn("[cron/plan-expiry] ended plan", {
        userId: row.userId,
        err: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    candidates: rows?.length ?? 0,
    emailed,
    skipped,
    readOnlyNotified,
    downgraded,
    failures,
  });
}

export async function POST(req: NextRequest) {
  return GET(req);
}
