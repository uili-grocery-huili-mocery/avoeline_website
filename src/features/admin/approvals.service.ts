import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import {
  QUEUE_AREA,
  orderQueues,
  type ApprovalQueue,
  type ApprovalQueueKey,
} from "./approvals.logic";

type Count = { count: number; oldestAt: string | null };

/**
 * Exact count of one queue plus the time its oldest item started waiting.
 * `apply` adds the queue's filters to both the count and the "oldest" read.
 */
async function queue(
  table: string,
  timeCol: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- PostgREST builder
  apply: (q: any) => any,
): Promise<Count> {
  const [countRes, oldestRes] = await Promise.all([
    apply(supabaseAdmin.from(table).select("*", { count: "exact", head: true })),
    apply(supabaseAdmin.from(table).select(timeCol))
      .order(timeCol, { ascending: true, nullsFirst: false })
      .limit(1),
  ]);
  if (countRes.error) {
    console.error("[approvals]", table, countRes.error.message);
    return { count: 0, oldestAt: null };
  }
  const row = (oldestRes.data?.[0] ?? null) as Record<string, unknown> | null;
  const at = row?.[timeCol];
  return { count: countRes.count ?? 0, oldestAt: typeof at === "string" ? at : null };
}

/** Every queue waiting on the platform owner, filtered to the areas this admin holds. */
export async function getApprovalQueues(
  canSee: (area: string) => boolean,
): Promise<ApprovalQueue[]> {
  const jobs: Record<ApprovalQueueKey, () => Promise<Count>> = {
    billing: () =>
      queue(TABLES.PAYMENTS, "created_at", (q) =>
        q.eq("purpose", "subscription").eq("status", "pending"),
      ),
    orgs: () =>
      queue(TABLES.ORGANIZATIONS, "created_at", (q) =>
        q.eq("is_verified", false).in("org_type", ["department", "club"]),
      ),
    organizers: () =>
      queue(TABLES.ORGANIZER_PROFILES, "updated_at", (q) =>
        q.in("review_status", ["pending", "flagged"]),
      ),
    vendors: () => queue(TABLES.VENDOR_PROFILES, "updated_at", (q) => q.eq("status", "pending")),
    categories: () =>
      queue(TABLES.CATEGORY_REQUESTS, "created_at", (q) => q.eq("status", "pending")),
    support: () =>
      queue(TABLES.SUPPORT_TICKETS, "created_at", (q) => q.in("status", ["open", "in_progress"])),
    alerts: () => queue(TABLES.PLATFORM_ALERTS, "created_at", (q) => q.is("read_at", null)),
  };

  const visible = (Object.keys(jobs) as ApprovalQueueKey[]).filter((k) => canSee(QUEUE_AREA[k]));
  const results = await Promise.all(visible.map((k) => jobs[k]().then((c) => [k, c] as const)));
  return orderQueues(Object.fromEntries(results), canSee);
}
