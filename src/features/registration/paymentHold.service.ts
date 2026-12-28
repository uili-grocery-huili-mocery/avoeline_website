import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { parseHoldHours } from "@/src/lib/paymentHold.logic";

/** The event's "Hold unpaid seats for" setting in hours (0 = off). */
export async function getPaymentHoldHours(eventId: string): Promise<number> {
  if (!eventId) return 0;
  const { data } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("extra")
    .eq("id", eventId)
    .maybeSingle();
  const extra = (data?.extra as Record<string, unknown> | null) ?? {};
  return parseHoldHours(extra.paymentHoldHours);
}
