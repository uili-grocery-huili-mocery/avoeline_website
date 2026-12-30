import Link from "next/link";
import { formatDate } from "@/src/lib/datetime";
import { planNotice } from "@/src/lib/planLapse.logic";
import type { AccountPlanState } from "../accountPlan.service";

/** Organizer-only line about the account plan: ends soon, read-only, or payment waiting. */
export function PlanLapseNotice({
  state,
  planHref,
}: {
  state: Pick<AccountPlanState, "name" | "key" | "freeKey" | "expiresAt" | "pending" | "plans">;
  planHref: string;
}) {
  const pendingName = state.pending
    ? (state.plans.find((p) => p.key === state.pending?.planKey)?.name ?? state.pending.planKey)
    : null;
  const notice = planNotice(
    {
      planName: state.name,
      planKey: state.key,
      expiresAt: state.expiresAt,
      pendingPlanName: pendingName,
      freeKey: state.freeKey,
    },
    (iso) => formatDate(iso),
  );
  if (!notice) return null;
  const tone =
    notice.tone === "warning"
      ? "border-warning-line bg-warning-soft text-ink"
      : "border-line bg-muted text-ink-soft";
  return (
    <p
      role="status"
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm ${tone}`}
    >
      <span>{notice.text}</span>
      {notice.showRenew ? (
        <Link href={planHref} className="font-medium text-primary hover:underline">
          Renew plan
        </Link>
      ) : null}
    </p>
  );
}
