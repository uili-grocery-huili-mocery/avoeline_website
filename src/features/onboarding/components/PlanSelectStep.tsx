"use client";

import { useState, useTransition } from "react";
import { useKeyChange } from "@/src/lib/useKeyChange";
import type { PlanRow } from "@/src/features/saas";
import type { PlatformBillingSettings } from "@/src/features/billing";
import { planIsFree } from "@/src/features/onboarding/planHelpers";
import {
  formatAnnualEffectiveMonthly,
  formatPlanPrice,
  type PlanBillingPeriod,
} from "@/src/features/website/marketingData.logic";
import type { ModuleCard } from "@/src/features/modules";
import { ModuleOrderPanel } from "./ModuleOrderPanel";

export function PlanSelectStep({
  plans,
  billing,
  billingPeriod = "month",
  initialPlanKey,
  bestFitKey,
  onSelectFree,
  onSubmitPaid,
  moduleCards,
  onOrderModules,
}: {
  plans: PlanRow[];
  billing: PlatformBillingSettings;
  billingPeriod?: PlanBillingPeriod;
  initialPlanKey?: string;
  /** P5: plan that best covers the organizer's event types (overrides the default highlight). */
  bestFitKey?: string | null;
  onSelectFree: (planKey: string) => Promise<{ success: boolean; error?: string } | void>;
  onSubmitPaid: (input: {
    planKey: string;
    file: File;
  }) => Promise<{ success: boolean; error?: string } | void>;
  /** "Pick modules": per-module prices for both billing periods. */
  moduleCards?: { month: ModuleCard[]; year: ModuleCard[] };
  onOrderModules?: (input: {
    moduleKeys: string[];
    period: "month" | "year";
    file: File | null;
  }) => Promise<{ success: boolean; error?: string } | void>;
}) {
  const freePlan = plans.find((p) => planIsFree(p)) ?? null;
  const canPick = Boolean(moduleCards && onOrderModules && freePlan);
  const [mode, setMode] = useState<"bundles" | "modules">("bundles");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [paidKey, setPaidKey] = useState<string | null>(null);
  const paidPlan = plans.find((p) => p.key === paidKey) || null;
  const period: PlanBillingPeriod = billingPeriod === "year" ? "year" : "month";

  // A paid plan from the signup link opens its payment step.
  const linkChanged = useKeyChange([initialPlanKey, plans], { onMount: true });
  if (linkChanged && initialPlanKey) {
    const match = plans.find((p) => p.key === initialPlanKey);
    if (match && !planIsFree(match)) setPaidKey(initialPlanKey);
  }

  return (
    <div className="mkt-card w-full max-w-2xl space-y-6 rounded-2xl p-6 sm:p-8">
      <div>
        <h2 className="font-display text-xl font-semibold text-[var(--mkt-ink)]">Choose a plan</h2>
        <p className="mt-1 text-sm text-[var(--mkt-muted)]">
          Pick a bundle, or pick only the modules you need. Free choices open your dashboard after
          profile review; paid ones need a bank transfer and platform approval.
        </p>
        {period === "year" ? (
          <p className="mt-2 text-xs font-medium text-[var(--mkt-accent-deep)]">
            Showing annual billing from your signup link.
          </p>
        ) : null}
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}

      {canPick && !paidPlan ? (
        <div className="inline-flex rounded-xl border border-[var(--mkt-line)] p-1 text-xs font-semibold">
          {(
            [
              ["bundles", "Bundles"],
              ["modules", "Pick modules"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              aria-pressed={mode === value}
              className={`rounded-lg px-3 py-1.5 ${
                mode === value
                  ? "bg-[var(--mkt-ink)] text-[var(--mkt-canvas)]"
                  : "text-[var(--mkt-muted)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {canPick && mode === "modules" && !paidPlan ? (
        <ModuleOrderPanel
          cardsByPeriod={moduleCards!}
          initialPeriod={period}
          billing={billing}
          plans={plans.map((p) => ({
            key: p.key,
            name: p.name,
            currency: p.currency,
            included_modules: p.included_modules,
            price_monthly: p.price_monthly,
            is_active: p.is_active,
          }))}
          onChoosePlan={(key) => {
            setMode("bundles");
            setPaidKey(key);
          }}
          onOrder={async (input) => {
            const r = await onOrderModules!(input);
            if (r && !r.success) return r;
            // The modules sit on top of the free base plan.
            return onSelectFree(freePlan!.key);
          }}
        />
      ) : !paidPlan ? (
        <ul className="grid gap-4 sm:grid-cols-1">
          {plans.map((plan) => {
            const free = planIsFree(plan);
            const recommended = bestFitKey
              ? plan.key === bestFitKey
              : plan.key === "pro" || plan.key === "organizer_pro";
            const priceLabel = free ? "Free" : formatPlanPrice(plan, period);
            const annualSub =
              !free && period === "year" ? formatAnnualEffectiveMonthly(plan) : null;
            const highlighted = initialPlanKey === plan.key;

            return (
              <li
                key={plan.key}
                className={`rounded-2xl border p-5 transition ${
                  highlighted || recommended
                    ? "border-[var(--mkt-accent)] bg-[var(--mkt-accent-tint)] shadow-[var(--mkt-card-shadow)]"
                    : "border-[var(--mkt-line)] bg-[var(--mkt-panel)]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <PlanTitleRow recommended={recommended} plan={plan} />
                    {plan.description ? (
                      <p className="mt-1 text-sm text-[var(--mkt-muted)]">{plan.description}</p>
                    ) : null}
                    <p className="mt-3 font-display text-lg font-semibold tabular-nums text-[var(--mkt-ink)]">
                      {priceLabel}
                    </p>
                    {annualSub ? (
                      <p className="text-xs text-[var(--mkt-muted)]">{annualSub}</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    disabled={pending}
                    className="mkt-btn shrink-0 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                    onClick={() =>
                      start(async () => {
                        setError(null);
                        if (free) {
                          const r = await onSelectFree(plan.key);
                          if (r && !r.success) setError(r.error || "Could not select plan.");
                        } else {
                          setPaidKey(plan.key);
                        }
                      })
                    }
                  >
                    {free ? "Continue free" : "Select & pay"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="space-y-4">
          <button
            type="button"
            className="text-xs font-semibold text-[var(--mkt-muted)] underline"
            onClick={() => setPaidKey(null)}
          >
            ← Back to plans
          </button>
          <h3 className="font-display font-semibold text-[var(--mkt-ink)]">
            Pay for {paidPlan.name}
          </h3>
          <p className="text-sm text-[var(--mkt-muted)]">
            Amount:{" "}
            <strong className="text-[var(--mkt-ink)]">{formatPlanPrice(paidPlan, period)}</strong>
          </p>
          <div className="rounded-xl border border-[var(--mkt-line)] bg-[var(--mkt-canvas)] px-4 py-3 text-sm text-[var(--mkt-ink)]">
            <p className="font-medium">Transfer to</p>
            <ul className="mt-2 space-y-1 text-[var(--mkt-muted)]">
              {billing.bankName ? <li>Bank: {billing.bankName}</li> : null}
              {billing.accountTitle ? <li>Title: {billing.accountTitle}</li> : null}
              {billing.accountNumber ? <li>Account: {billing.accountNumber}</li> : null}
              {billing.iban ? <li>IBAN: {billing.iban}</li> : null}
              {billing.branch ? <li>Branch: {billing.branch}</li> : null}
              {billing.jazzcash ? <li>JazzCash: {billing.jazzcash}</li> : null}
              {billing.easypaisa ? <li>EasyPaisa: {billing.easypaisa}</li> : null}
            </ul>
            {billing.instructions ? (
              <p className="mt-3 text-[var(--mkt-muted)]">{billing.instructions}</p>
            ) : null}
            {!billing.bankName && !billing.accountNumber && !billing.iban ? (
              <p className="mt-2 text-warning">
                Platform bank details are not configured yet. Ask the SaaS owner to set them under
                Admin → Billing.
              </p>
            ) : null}
          </div>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const file = fd.get("screenshot");
              if (!(file instanceof File) || file.size <= 0) {
                setError("Upload a payment screenshot.");
                return;
              }
              start(async () => {
                setError(null);
                const r = await onSubmitPaid({ planKey: paidPlan.key, file });
                if (r && !r.success) setError(r.error || "Upload failed.");
              });
            }}
          >
            <label className="block text-sm text-[var(--mkt-ink)]">
              Payment screenshot
              <input
                name="screenshot"
                type="file"
                accept="image/*,application/pdf"
                required
                className="mt-1 block w-full text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={pending}
              className="mkt-btn rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              {pending ? "Uploading…" : "Submit for approval"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function PlanTitleRow({ recommended, plan }: { recommended: boolean; plan: PlanRow }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="font-semibold text-[var(--mkt-ink)]">{plan.name}</p>
      {recommended ? (
        <span className="rounded-full bg-[var(--mkt-accent-deep)] px-2 py-0.5 text-xs font-bold text-white">
          Popular
        </span>
      ) : null}
    </div>
  );
}
