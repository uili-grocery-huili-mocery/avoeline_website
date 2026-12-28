import { NextRequest, NextResponse } from "next/server";
import { releaseExpiredPaymentHolds } from "@/src/features/access/server";
import { logger } from "@/src/lib/logger";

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
 * Every 5 minutes (F2, doc 30 §7): release unpaid seats whose payment hold passed
 * without a proof, then move the waitlist. Safe to run twice.
 */
export async function GET(req: NextRequest) {
  if (!authorizeCron(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await releaseExpiredPaymentHolds();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    logger.error("[cron/payment-holds]", { err: message });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
