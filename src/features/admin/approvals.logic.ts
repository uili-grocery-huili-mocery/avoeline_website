/**
 * Admin › Approvals (Cobalt V5): every queue that waits on the SaaS owner, in one list.
 * Pure: which queues an admin may see, and their order (most waiting first).
 */

export type ApprovalQueueKey =
  "orgs" | "organizers" | "vendors" | "billing" | "categories" | "support" | "alerts";

export type ApprovalQueue = {
  key: ApprovalQueueKey;
  label: string;
  description: string;
  href: string;
  count: number;
  /** ISO time of the oldest waiting item, when the table records one. */
  oldestAt: string | null;
};

/** Admin area that owns each queue (requireAdminArea / holdsArea). */
export const QUEUE_AREA: Record<ApprovalQueueKey, string> = {
  orgs: "tenants",
  organizers: "organizers",
  vendors: "vendors",
  billing: "tenants",
  categories: "categories",
  support: "support",
  alerts: "tenants",
};

export const QUEUE_META: Record<
  ApprovalQueueKey,
  Omit<ApprovalQueue, "key" | "count" | "oldestAt">
> = {
  billing: {
    label: "Subscription payments",
    description: "Bank-transfer proofs for plan and module payments.",
    href: "/admin/billing/pending",
  },
  orgs: {
    label: "Departments and clubs",
    description: "New tenants waiting for verification.",
    href: "/admin/tenants?tab=approvals",
  },
  organizers: {
    label: "Organizers",
    description: "Organizer profiles pending or flagged for review.",
    href: "/admin/organizers?status=pending",
  },
  vendors: {
    label: "Vendors",
    description: "Vendor listings waiting for approval.",
    href: "/admin/vendors?status=pending",
  },
  categories: {
    label: "Category requests",
    description: "New event categories and formats asked for by organizers.",
    href: "/admin/categories?tab=requests",
  },
  support: {
    label: "Support tickets",
    description: "Open or in-progress tickets.",
    href: "/admin/support",
  },
  alerts: {
    label: "Plan alerts",
    description: "Unread limit and plan alerts from tenants.",
    href: "/admin/tenants",
  },
};

/** Queues the admin may see, waiting ones first (oldest wait first), then the empty ones. */
export function orderQueues(
  counts: Partial<Record<ApprovalQueueKey, { count: number; oldestAt?: string | null }>>,
  canSee: (area: string) => boolean,
): ApprovalQueue[] {
  const rows: ApprovalQueue[] = [];
  for (const key of Object.keys(QUEUE_META) as ApprovalQueueKey[]) {
    const c = counts[key];
    if (!c || !canSee(QUEUE_AREA[key])) continue;
    rows.push({ key, ...QUEUE_META[key], count: c.count, oldestAt: c.oldestAt ?? null });
  }
  const t = (iso: string | null) => (iso ? Date.parse(iso) || Infinity : Infinity);
  return rows.sort(
    (a, b) =>
      Number(b.count > 0) - Number(a.count > 0) ||
      t(a.oldestAt) - t(b.oldestAt) ||
      b.count - a.count,
  );
}

/** "Waiting 3 days" / "Waiting 5 hours" / "" — how long the oldest item has waited. */
export function waitingFor(oldestAt: string | null, now: Date = new Date()): string {
  if (!oldestAt) return "";
  const ms = now.getTime() - Date.parse(oldestAt);
  if (!Number.isFinite(ms) || ms < 0) return "";
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return "Waiting under an hour";
  if (h < 48) return `Waiting ${h} hour${h === 1 ? "" : "s"}`;
  const d = Math.floor(h / 24);
  return `Waiting ${d} days`;
}
