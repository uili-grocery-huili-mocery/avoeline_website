import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleCheck } from "lucide-react";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { Card } from "@/src/shared_components/ui/Card";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import { buttonClass } from "@/src/lib/ui";
import { formatDate } from "@/src/lib/datetime";
import { getApprovalQueues, requireAdminArea } from "@/src/features/admin/server";
import { holdsArea, waitingFor } from "@/src/features/admin";

export const metadata = { title: "Approvals — Admin — Avoeline" };
export const dynamic = "force-dynamic";

/**
 * Cobalt V5 · one place for everything waiting on the SaaS owner: tenant and profile
 * approvals, subscription payments, category requests, support and plan alerts. Each row
 * opens the queue that already handles the decision; counts are exact.
 */
export default async function AdminApprovalsPage() {
  const admin = await requireAdminArea();
  if (!admin) redirect("/admin/signin?next=/admin/approvals");

  const queues = await getApprovalQueues((area) =>
    holdsArea(admin, area as Parameters<typeof holdsArea>[1]),
  );
  const waiting = queues.filter((q) => q.count > 0);
  const total = waiting.reduce((n, q) => n + q.count, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="Approvals"
        description={
          total > 0
            ? `${total.toLocaleString("en-US")} item${total === 1 ? "" : "s"} waiting across ${waiting.length} queue${waiting.length === 1 ? "" : "s"}.`
            : "Everything waiting on the platform team, in one list."
        }
      />

      {queues.length === 0 ? (
        <EmptyState
          icon={<CircleCheck className="h-5 w-5" />}
          title="You hold no queues"
          description="An owner can widen your access from Platform staff."
        />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {queues.map((q) => {
              const wait = q.count > 0 ? waitingFor(q.oldestAt) : "";
              return (
                <li key={q.key} className="flex flex-wrap items-center gap-4 px-6 py-4">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${q.count > 0 ? "bg-warning" : "bg-success"}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{q.label}</p>
                    <p className="text-xs text-ink-soft">
                      {q.description}
                      {wait && q.oldestAt ? ` · ${wait} (since ${formatDate(q.oldestAt)})` : ""}
                    </p>
                  </div>
                  <p className="w-20 text-right font-display text-2xl font-bold tabular-nums text-ink">
                    {q.count.toLocaleString("en-US")}
                  </p>
                  <Link
                    href={q.href}
                    className={buttonClass(q.count > 0 ? "primary" : "secondary", "sm")}
                  >
                    {q.count > 0 ? "Review" : "Open"}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
