import Link from "next/link";
import { Badge } from "@/src/shared_components/ui/Badge";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { formatCurrency } from "@/src/lib/money";
import { formatDate } from "@/src/lib/datetime";
import { PLAN_READ_ONLY_DAYS } from "@/src/lib/planLapse.logic";
import type { PlatformBillingSettings } from "@/src/features/billing";
import { BankDetails } from "@/src/features/modules/ui";
import { renewAccountPlanAction } from "../actions/accountPlan.action";
import type { AccountPlanState } from "../accountPlan.service";

const STATE_BADGE = {
  active: { label: "Active", variant: "success" },
  read_only: { label: "Read-only", variant: "warning" },
  lapsed: { label: "Ended", variant: "neutral" },
} as const;

/**
 * The organizer's account plan: what it is, when it ends, and a form to renew or change it
 * (bank transfer + screenshot → owner approval). Prices come from the plan rows.
 */
export function AccountPlanPanel({
  state,
  billing,
}: {
  state: AccountPlanState;
  billing: PlatformBillingSettings;
}) {
  const isFree = state.key === state.freeKey;
  const freeName = state.freeKey === "vendor_free" ? "Vendor Free" : "Free";
  const badge = STATE_BADGE[state.state];
  const buyable = state.plans.filter((p) => !p.priceFrom);
  const custom = state.plans.filter((p) => p.priceFrom);
  const defaultPlan =
    buyable.find((p) => p.key === state.key)?.key ?? buyable.find((p) => p.key === "pro")?.key;

  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-medium text-ink">Your plan: {state.name}</h2>
              <p className="mt-1 text-sm text-ink-soft">
                {isFree
                  ? `${freeName} has no end date.`
                  : !state.expiresAt
                    ? "This plan has no end date."
                    : state.state === "active"
                      ? `Paid until ${formatDate(state.expiresAt)}.`
                      : `Ended on ${formatDate(state.expiresAt)}.`}
                {state.readOnlyUntil
                  ? ` Its features are read-only until ${formatDate(state.readOnlyUntil)}, then the account moves to ${freeName}.`
                  : ""}
              </p>
            </div>
            {!isFree ? <Badge variant={badge.variant}>{badge.label}</Badge> : null}
          </div>
          <p className="text-xs text-ink-faint">
            {state.freeKey === "vendor_free"
              ? `When a paid plan ends, your published services and portfolio stay visible but Pro editing stops; after ${PLAN_READ_ONLY_DAYS} days the account moves to Vendor Free. Nothing is deleted.`
              : `When a paid plan ends, its features stay readable for ${PLAN_READ_ONLY_DAYS} days but changes are blocked; then the account moves to Free. Nothing is deleted, and tickets, check-in, certificates and exports keep working.`}
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-3">
          <h2 className="font-medium text-ink">{isFree ? "Upgrade" : "Renew or change plan"}</h2>
          {state.pending ? (
            <p className="text-sm text-ink-soft">
              Your {formatCurrency(state.pending.amount, state.pending.currency)} payment (
              {state.pending.period === "year" ? "yearly" : "monthly"}) sent on{" "}
              {formatDate(state.pending.createdAt)} is waiting for approval. You can send another
              after it is checked.
            </p>
          ) : !buyable.length ? (
            <p className="text-sm text-ink-soft">No plans are on sale here right now.</p>
          ) : (
            <form action={renewAccountPlanAction} className="space-y-4">
              <div>
                <label htmlFor="renew-plan" className={labelClass}>
                  Plan
                </label>
                <select
                  id="renew-plan"
                  name="planKey"
                  defaultValue={defaultPlan}
                  className={fieldClass}
                  required
                >
                  {buyable.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.name}
                      {p.monthly !== null
                        ? ` · ${formatCurrency(p.monthly, p.currency)} a month`
                        : ""}
                      {p.yearly !== null ? ` · ${formatCurrency(p.yearly, p.currency)} a year` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <fieldset>
                <legend className={labelClass}>Pay for</legend>
                <div className="flex flex-wrap gap-4 text-sm text-ink">
                  <label className="inline-flex items-center gap-2">
                    <input type="radio" name="period" value="month" defaultChecked /> One month
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input type="radio" name="period" value="year" /> One year
                  </label>
                </div>
                <p className="mt-1 text-xs text-ink-faint">
                  Renewing the same plan early adds the time to your current end date.
                </p>
              </fieldset>
              <BankDetails billing={billing} />
              <div>
                <label htmlFor="renew-screenshot" className={labelClass}>
                  Payment screenshot
                </label>
                <input
                  id="renew-screenshot"
                  name="screenshot"
                  type="file"
                  required
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className={fieldClass}
                />
              </div>
              <SubmitButton className={buttonClass("primary", "sm")}>Submit payment</SubmitButton>
            </form>
          )}
          {custom.length ? (
            <p className="text-xs text-ink-soft">
              {custom.map((p) => p.name).join(", ")} {custom.length > 1 ? "are" : "is"} priced with
              us.{" "}
              <Link href="/support" className="font-medium text-primary hover:underline">
                Contact support
              </Link>
            </p>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
