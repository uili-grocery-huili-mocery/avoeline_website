"use client";

import { useMemo, useState, useTransition } from "react";
import {
  cardOwned,
  groupModuleCards,
  keyDisplayLabel,
  moduleCheckout,
  planBeatsBasket,
  type ModuleCard,
  type PlanOffer,
} from "@/src/features/modules";
import type { PlatformBillingSettings } from "@/src/features/billing";
import { formatCurrency } from "@/src/lib/money";

const PICKABLE = new Set(["available", "needs_dependency"]);

/**
 * Sign-up "Pick modules": choose only the modules you need, see each price and
 * the total, pay once. Prices, dependencies and the total are re-checked on the
 * server (orderModulesAction); this preview only mirrors them.
 */
export function ModuleOrderPanel({
  cardsByPeriod,
  initialPeriod,
  billing,
  onOrder,
  plans = [],
  onChoosePlan,
}: {
  cardsByPeriod: { month: ModuleCard[]; year: ModuleCard[] };
  /** Paid plans, to point out when one covers the whole basket for about the same price. */
  plans?: readonly PlanOffer[];
  onChoosePlan?: (planKey: string) => void;
  initialPeriod: "month" | "year";
  billing: PlatformBillingSettings;
  onOrder: (input: {
    moduleKeys: string[];
    period: "month" | "year";
    file: File | null;
  }) => Promise<{ success: boolean; error?: string } | void>;
}) {
  const [period, setPeriod] = useState<"month" | "year">(initialPeriod);
  const [picked, setPicked] = useState<string[]>([]);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cards = cardsByPeriod[period];
  const order = useMemo(
    () => (picked.length ? moduleCheckout(cards, picked) : null),
    [cards, picked],
  );
  const inOrder = new Set(order?.ok ? order.items.map((c) => c.module.key) : []);
  const names = new Map(cards.map((c) => [c.module.key, c.module.name]));
  // One row per public module (doc 30 §2): the full level when the free level is owned.
  const shown = groupModuleCards(cards)
    .map((g) => {
      const twoLevels = Boolean(g.free && g.full);
      const upgrade = twoLevels && cardOwned(g.free) && !cardOwned(g.full);
      const card = upgrade ? g.full! : (g.full ?? g.free)!;
      return { card, label: upgrade ? `${g.name} — full level` : g.name };
    })
    .filter(({ card }) => PICKABLE.has(card.status) || card.status === "included");
  const total = order?.ok ? order.total : 0;
  // Compare monthly: the basket at monthly prices against the plan's monthly price.
  const monthByKey = new Map(cardsByPeriod.month.map((c) => [c.module.key, c.price ?? 0]));
  const basketKeys = order?.ok ? order.items.map((c) => c.module.key) : [];
  const basketMonthly = basketKeys.reduce((sum, k) => sum + (monthByKey.get(k) ?? 0), 0);
  const better = planBeatsBasket(plans, basketKeys, basketMonthly);
  const currency = order?.ok ? order.currency : (cards[0]?.currency ?? "PKR");

  const toggle = (key: string) =>
    setPicked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const submit = (file: File | null) =>
    start(async () => {
      setError(null);
      const r = await onOrder({ moduleKeys: picked, period, file });
      if (r && !r.success) setError(r.error || "Could not place the order.");
    });

  if (!shown.length) {
    return (
      <p className="text-sm text-[var(--mkt-muted)]">
        No modules are on sale yet. Choose a bundle instead.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs">
        {(["month", "year"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`rounded-full px-3 py-1.5 font-semibold ${
              period === p
                ? "bg-[var(--mkt-ink)] text-[var(--mkt-canvas)]"
                : "bg-[var(--mkt-panel)] text-[var(--mkt-muted)]"
            }`}
          >
            {p === "month" ? "Monthly" : "Yearly"}
          </button>
        ))}
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}

      {!paying ? (
        <>
          <ul className="space-y-2">
            {shown.map(({ card, label }) => {
              const key = card.module.key;
              const included = card.status === "included";
              const auto = !picked.includes(key) && inOrder.has(key);
              const checked = included || picked.includes(key) || auto;
              const deps = (card.module.depends_on ?? []).map(
                (d) => names.get(d) || keyDisplayLabel(d),
              );
              return (
                <li key={key}>
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                      checked
                        ? "border-[var(--mkt-accent)] bg-[var(--mkt-accent-tint)]"
                        : "border-[var(--mkt-line)] bg-[var(--mkt-panel)]"
                    } ${included || auto ? "cursor-default" : ""}`}
                  >
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={checked}
                      disabled={included || auto || pending}
                      onChange={() => toggle(key)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-semibold text-[var(--mkt-ink)]">{label}</span>
                        <span className="text-sm font-semibold tabular-nums text-[var(--mkt-ink)]">
                          {included
                            ? "Included"
                            : card.price
                              ? `${formatCurrency(card.price, card.currency)} / ${period === "year" ? "year" : "month"}`
                              : "Free"}
                        </span>
                      </span>
                      {card.module.description ? (
                        <span className="mt-1 block text-sm text-[var(--mkt-muted)]">
                          {card.module.description}
                        </span>
                      ) : null}
                      {deps.length && !included ? (
                        <span className="mt-1 block text-xs text-[var(--mkt-muted)]">
                          Needs: {deps.join(", ")}
                          {auto ? " (added automatically)" : ""}
                        </span>
                      ) : auto ? (
                        <span className="mt-1 block text-xs text-[var(--mkt-muted)]">
                          Added because another module you picked needs it.
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--mkt-line)] bg-[var(--mkt-canvas)] px-4 py-3">
            <p className="text-sm text-[var(--mkt-ink)]">
              Total:{" "}
              <strong className="tabular-nums">
                {formatCurrency(total, currency)} / {period === "year" ? "year" : "month"}
              </strong>
            </p>
            <button
              type="button"
              disabled={!order?.ok || pending}
              className="mkt-btn rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
              onClick={() => (total > 0 ? setPaying(true) : submit(null))}
            >
              {total > 0 ? "Continue to payment" : pending ? "Saving…" : "Continue"}
            </button>
          </div>
          {better ? (
            <p className="rounded-xl border border-[var(--mkt-accent)] bg-[var(--mkt-accent-tint)] px-4 py-3 text-sm text-[var(--mkt-ink)]">
              {better.name} includes all of this and more for{" "}
              <strong>{formatCurrency(better.priceMonthly, better.currency)} / month</strong>.{" "}
              {onChoosePlan ? (
                <button
                  type="button"
                  className="font-semibold underline"
                  onClick={() => onChoosePlan(better.key)}
                >
                  Choose {better.name}
                </button>
              ) : null}
            </p>
          ) : null}
          {order && !order.ok ? <p className="text-sm text-danger">{order.error}</p> : null}
          <p className="text-xs text-[var(--mkt-muted)]">
            You can add or remove modules later from Modules in your dashboard. Removing one keeps
            it working until the end of the period you paid for.
          </p>
        </>
      ) : (
        <div className="space-y-4">
          <button
            type="button"
            className="text-xs font-semibold text-[var(--mkt-muted)] underline"
            onClick={() => setPaying(false)}
          >
            ← Back to modules
          </button>
          <p className="text-sm text-[var(--mkt-muted)]">
            Amount:{" "}
            <strong className="text-[var(--mkt-ink)]">
              {formatCurrency(total, currency)} ({period === "year" ? "yearly" : "monthly"})
            </strong>{" "}
            for{" "}
            {order?.ok
              ? order.items
                  .filter((c) => c.price)
                  .map((c) => c.module.name)
                  .join(", ")
              : ""}
          </p>
          <BankDetails billing={billing} />
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const file = new FormData(e.currentTarget).get("screenshot");
              if (!(file instanceof File) || file.size <= 0) {
                setError("Upload a payment screenshot.");
                return;
              }
              submit(file);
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
              aria-busy={pending}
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

export function BankDetails({ billing }: { billing: PlatformBillingSettings }) {
  return (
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
          Platform bank details are not configured yet. Ask the SaaS owner to set them under Admin →
          Billing.
        </p>
      ) : null}
    </div>
  );
}
