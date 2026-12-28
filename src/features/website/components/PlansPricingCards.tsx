"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import {
  annualMonthsFree,
  annualSavingsLabel,
  formatAnnualEffectiveMonthly,
  formatPlanPrice,
  withBillingPeriod,
  type PlanBillingPeriod,
} from "../marketingData.logic";

export type PlansCardPlan = {
  id: string;
  key: string;
  name: string;
  tagline: string;
  badgeText: string;
  billingNote: string;
  ctaLabel: string;
  ctaHref: string;
  currency: string;
  priceMonthly: number | null;
  priceYearly: number | null;
  /** One-time price (Event Pass); used when oneTime is true. */
  priceOnce: number | null;
  oneTime: boolean;
  /** Owner switch: show the price as a starting price ("From PKR x"). */
  priceFrom: boolean;
  isRecommended: boolean;
  /** Generated from the enforced plan limits — never typed by hand. */
  limitLines: string[];
  /** Owner-written highlights from the plan editor. */
  features: string[];
};

/**
 * Public plan cards. Every price, badge, limit and button comes from the plan rows
 * (Admin → Plans); nothing here is a hard-coded price or promise.
 */
export function PlansPricingCards({ plans }: { plans: PlansCardPlan[] }) {
  const [period, setPeriod] = useState<PlanBillingPeriod>("month");
  const showAnnual = useMemo(
    () => plans.some((p) => !p.oneTime && p.priceYearly != null && Number(p.priceYearly) > 0),
    [plans],
  );
  // Smallest saving across paid plans, so the badge never over-promises.
  const savingsLabel = useMemo(() => {
    const months = plans
      .filter((p) => !p.oneTime)
      .map((p) => annualMonthsFree({ price_monthly: p.priceMonthly, price_yearly: p.priceYearly }))
      .filter((m): m is number => m != null);
    return months.length ? annualSavingsLabel(Math.min(...months)) : null;
  }, [plans]);
  const columns = plans.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3";

  return (
    <>
      {showAnnual ? (
        <div className="mb-10 flex justify-center">
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--mkt-line)] bg-[var(--mkt-panel)] p-1 shadow-[var(--mkt-card-shadow)]">
            <button
              type="button"
              onClick={() => setPeriod("month")}
              aria-pressed={period === "month"}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                period === "month"
                  ? "bg-[var(--mkt-btn)] text-[var(--mkt-btn-fg)]"
                  : "text-[var(--mkt-muted)] hover:text-[var(--mkt-ink)]"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setPeriod("year")}
              aria-pressed={period === "year"}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                period === "year"
                  ? "bg-[var(--mkt-btn)] text-[var(--mkt-btn-fg)]"
                  : "text-[var(--mkt-muted)] hover:text-[var(--mkt-ink)]"
              }`}
            >
              Yearly
              {savingsLabel ? (
                <span className="rounded-full bg-[var(--mkt-accent-tint)] px-2 py-0.5 text-xs font-medium text-[var(--mkt-accent-deep)]">
                  {savingsLabel}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      ) : null}

      <div
        className={`mx-auto grid max-w-[var(--mkt-max,80rem)] gap-6 md:grid-cols-2 ${columns} lg:items-stretch`}
      >
        {plans.map((plan) => {
          const recommended = plan.isRecommended;
          const priceFields = {
            currency: plan.currency,
            price_monthly: plan.priceMonthly,
            price_yearly: plan.priceYearly,
            price_from: plan.priceFrom,
            price_once: plan.priceOnce,
            billing_kind: plan.oneTime ? "one_time" : null,
          };
          const quoted = plan.oneTime
            ? plan.priceOnce == null
            : (period === "year" ? plan.priceYearly : plan.priceMonthly) == null;
          const priceLabel = formatPlanPrice(priceFields, period);
          const annualSubline =
            period === "year" && !quoted && !plan.priceFrom && !plan.oneTime
              ? formatAnnualEffectiveMonthly(priceFields)
              : null;
          const baseHref = plan.ctaHref || `/auth/signup?plan=${encodeURIComponent(plan.key)}`;
          // A one-time price has no billing period to carry into sign-up.
          const href = plan.oneTime ? baseHref : withBillingPeriod(baseHref, period);
          const cta = plan.ctaLabel || `Choose ${plan.name}`;
          const lines = [...plan.limitLines, ...plan.features];

          return (
            <article
              key={plan.id}
              className={`mkt-card relative flex flex-col rounded-2xl p-6 sm:p-7 ${
                recommended
                  ? "border-[var(--mkt-accent)] lg:-translate-y-1 lg:shadow-[var(--mkt-card-shadow)]"
                  : ""
              }`}
            >
              {recommended && plan.badgeText ? (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[var(--mkt-btn)] px-3 py-1 text-xs font-medium text-[var(--mkt-btn-fg)]">
                  {plan.badgeText}
                </span>
              ) : plan.badgeText ? (
                <p className="text-xs font-medium text-[var(--mkt-muted)]">{plan.badgeText}</p>
              ) : null}

              <h2
                className={`font-display text-2xl font-semibold text-[var(--mkt-ink)] ${
                  recommended ? "mt-3" : "mt-2"
                }`}
              >
                {plan.name}
              </h2>
              {plan.tagline ? (
                <p className="mt-2 text-sm text-[var(--mkt-muted)]">{plan.tagline}</p>
              ) : null}

              <p className="mt-5 font-display text-3xl font-bold tracking-tight text-[var(--mkt-ink)]">
                {priceLabel}
              </p>
              {annualSubline ? (
                <p className="mt-1 text-xs text-[var(--mkt-muted)]">{annualSubline}</p>
              ) : null}
              {plan.billingNote ? (
                <p className="mt-2 text-xs text-[var(--mkt-muted)]">{plan.billingNote}</p>
              ) : null}

              {lines.length > 0 ? (
                <ul className="mt-6 flex-1 space-y-2.5 text-sm text-[var(--mkt-muted)]">
                  {lines.map((f) => (
                    <li key={f} className="flex gap-2.5">
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--mkt-accent)]"
                        aria-hidden="true"
                      />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex-1" />
              )}

              <Link
                href={href}
                className={`mt-7 inline-flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-semibold transition ${
                  recommended
                    ? "mkt-btn"
                    : "border border-[var(--mkt-line)] bg-[var(--mkt-panel)] text-[var(--mkt-ink)] hover:border-[var(--mkt-accent)] hover:bg-[var(--mkt-accent-tint)]"
                }`}
              >
                {cta}
              </Link>
            </article>
          );
        })}
      </div>
    </>
  );
}
