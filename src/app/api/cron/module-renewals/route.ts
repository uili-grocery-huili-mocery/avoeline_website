import { NextRequest, NextResponse } from "next/server";
import { runModuleRenewalReminders } from "@/src/features/modules/moduleRenewals.service";

export const runtime = "nodejs";

function authorizeCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * S4 · Daily module renewal reminders (week / day before, term ended, now read-only).
 * Protect with CRON_SECRET (Authorization: Bearer …).
 */
export async function GET(req: NextRequest) {
  if (!authorizeCron(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const result = await runModuleRenewalReminders();
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}

export async function POST(req: NextRequest) {
  return GET(req);
}
