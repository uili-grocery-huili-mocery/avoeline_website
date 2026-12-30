import { Fragment } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/src/shared_components/ui/Badge";
import { Heading } from "@/src/shared_components/ui/Text";
import type { ModuleComparison, MarketingFaq, PublicPlan } from "../marketingData.service";
import {
  formatMoney,
  formatStorageMb,
  modulesVersusProLine,
  shouldHideEmptySection,
  type PlanLimitFacts,
} from "../marketingData.logic";
import { PlansPricingCards } from "./PlansPricingCards";
import { toCardPlans } from "./plansCards";

function groupModules(modules: ModuleComparison["modules"]) {
  const map = new Map<string, ModuleComparison["modules"]>();
  for (const m of modules) {
    const key = m.category || "Other";
    const list = map.get(key) ?? [];
    list.push(m);
    map.set(key, list);
  }
  return [...map.entries()];
}

type Audience = "organizer" | "vendor";

const AUDIENCE_COPY: Record<Audience, { title: string; body: string }> = {
  organizer: {
    title: "Organizer plans",
    body: "Modules for organizers, societies, departments and clubs, compared across public plans.",
  },
  vendor: {
    title: "Vendor plans",
    body: "Modules for vendors who serve events, compared across vendor plans.",
  },
};

function planAudience(plan: PublicPlan): Audience {
  return plan.audience === "vendor" ? "vendor" : "organizer";
}

const LIMIT_ROWS: Array<{
  key: keyof PlanLimitFacts;
  label: string;
  format?: (n: number) => string;
  /** Words for a one-time (Event Pass) plan, which covers one event. */
  oneTime?: (n: number) => string;
}> = [
  { key: "max_active_events", label: "Active events", oneTime: () => "One event" },
  { key: "max_attendees_per_event", label: "Registrations per event" },
  {
    key: "storage_mb",
    label: "Storage",
    format: formatStorageMb,
    oneTime: (n) => `${formatStorageMb(n)} added`,
  },
  { key: "staff_seats", label: "Staff seats" },
  { key: "email_daily_cap", label: "Emails a day" },
  {
    key: "email_monthly_cap",
    label: "Emails a month",
    oneTime: (n) => `${new Intl.NumberFormat("en").format(n)} in total`,
  },
];

const isOneTimePlan = (p: PublicPlan) => p.billing_kind === "one_time";

/** One cell of the limits rows: number, "Unlimited" (null) or a dash (no row). */
function limitCell(plan: PublicPlan, row: (typeof LIMIT_ROWS)[number]): string {
  const limits = plan.limits;
  if (!limits || !Object.prototype.hasOwnProperty.call(limits, row.key)) return "—";
  const value = limits[row.key];
  if (value == null) return "Unlimited";
  if (isOneTimePlan(plan) && row.oneTime) return row.oneTime(value);
  return row.format ? row.format(value) : new Intl.NumberFormat("en").format(value);
}

function GroupRow({ label, span }: { label: string; span: number }) {
  return (
    <tr className="border-t border-[var(--mkt-line)] bg-[var(--mkt-surface)]">
      <td colSpan={span} className="px-4 py-2.5 text-xs font-medium text-[var(--mkt-accent-deep)]">
        {label}
      </td>
    </tr>
  );
}

function stripe(idx: number) {
  return `border-t border-[var(--mkt-line)] ${
    idx % 2 === 0 ? "bg-[var(--mkt-panel)]" : "bg-[var(--mkt-surface)]/60"
  }`;
}

function WordCell({ text }: { text: string }) {
  if (text === "—") {
    return (
      <span className="text-[var(--mkt-muted)]" aria-label="Not included">
        —
      </span>
    );
  }
  return (
    <span
      className={
        text === "Soon"
          ? "text-xs text-[var(--mkt-muted)]"
          : "text-sm font-medium text-[var(--mkt-ink)]"
      }
    >
      {text}
    </span>
  );
}

function ComparisonTable({
  plans,
  modules,
  showLimits,
}: {
  plans: PublicPlan[];
  modules: ModuleComparison["modules"];
  showLimits: boolean;
}) {
  const span = plans.length + 1;
  return (
    <table
      className="min-w-full text-left text-sm"
      style={{ minWidth: `${12 + plans.length * 8}rem` }}
    >
      <thead>
        <tr className="border-b border-[var(--mkt-line)] bg-[var(--mkt-accent-tint)]">
          <th className="px-4 py-3.5 font-semibold text-[var(--mkt-ink)]">Modules and limits</th>
          {plans.map((p) => (
            <th key={p.key} className="px-4 py-3.5 text-center font-semibold text-[var(--mkt-ink)]">
              {p.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {groupModules(modules).map(([category, mods]) => (
          <Fragment key={`cat-${category}`}>
            <GroupRow label={category} span={span} />
            {mods.map((mod, idx) => (
              <tr key={mod.key} className={stripe(idx)}>
                <td className="px-4 py-3 align-top">
                  <p className="font-medium text-[var(--mkt-ink)]">
                    {mod.label}
                    {mod.comingSoon ? (
                      <Badge variant="outline" size="sm" className="ml-2 align-middle">
                        Coming soon
                      </Badge>
                    ) : null}
                  </p>
                  {mod.description ? (
                    <p className="mt-0.5 text-xs text-[var(--mkt-muted)]">{mod.description}</p>
                  ) : null}
                </td>
                {plans.map((p) => (
                  <td key={p.key} className="px-4 py-3 text-center">
                    <WordCell text={mod.levelByPlanKey[p.key] ?? "—"} />
                  </td>
                ))}
              </tr>
            ))}
          </Fragment>
        ))}
        {showLimits ? (
          <Fragment key="plan-limits">
            <GroupRow label="Limits" span={span} />
            {LIMIT_ROWS.filter((row) => plans.some((p) => p.limits && row.key in p.limits)).map(
              (row, idx) => (
                <tr key={row.key} className={stripe(idx)}>
                  <td className="px-4 py-3 font-medium text-[var(--mkt-ink)]">{row.label}</td>
                  {plans.map((p) => (
                    <td key={p.key} className="px-4 py-3 text-center text-[var(--mkt-muted)]">
                      {limitCell(p, row)}
                    </td>
                  ))}
                </tr>
              ),
            )}
            <tr className={stripe(LIMIT_ROWS.length)}>
              <td className="px-4 py-3 font-medium text-[var(--mkt-ink)]">Ticket fee</td>
              {plans.map((p) => (
                <td key={p.key} className="px-4 py-3 text-center text-[var(--mkt-muted)]">
                  None
                </td>
              ))}
            </tr>
          </Fragment>
        ) : null}
      </tbody>
    </table>
  );
}

/** "Or pick only the modules you need": module, what Free gives, what full adds, price. */
function ModulePricesTable({
  rows,
  freePlanKey,
  currency,
}: {
  rows: ModuleComparison["modules"];
  freePlanKey: string | null;
  currency: string;
}) {
  return (
    <table className="min-w-[40rem] text-left text-sm sm:min-w-full">
      <thead>
        <tr className="border-b border-[var(--mkt-line)] bg-[var(--mkt-accent-tint)]">
          <th className="px-4 py-3.5 font-semibold text-[var(--mkt-ink)]">Module</th>
          <th className="px-4 py-3.5 font-semibold text-[var(--mkt-ink)]">On Free</th>
          <th className="px-4 py-3.5 font-semibold text-[var(--mkt-ink)]">Full level adds</th>
          <th className="px-4 py-3.5 text-right font-semibold text-[var(--mkt-ink)]">
            Price a month
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((mod, idx) => (
          <tr key={mod.key} className={stripe(idx)}>
            <td className="px-4 py-3 font-medium text-[var(--mkt-ink)]">{mod.label}</td>
            <td className="px-4 py-3">
              <WordCell text={freePlanKey ? (mod.levelByPlanKey[freePlanKey] ?? "—") : "—"} />
            </td>
            <td className="px-4 py-3 text-[var(--mkt-muted)]">{mod.fullDescription}</td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-[var(--mkt-ink)]">
              {mod.fullPriceMonthly == null ? "—" : formatMoney(currency, mod.fullPriceMonthly)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Plain paragraphs from owner-written text (blank line = new paragraph). */
function Paragraphs({ text, className }: { text: string; className: string }) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => (
          <p key={p} className={className}>
            {p}
          </p>
        ))}
    </>
  );
}

/** Owner-editable copy for /plans, read from the "plans" CMS page blocks. */
export type PlansPageCopy = {
  eyebrow?: string;
  headline?: string;
  subheadline?: string;
  /** First text block: the plan summary under the hero. */
  summary?: string;
  /** Second text block: title and intro of the per-module price table. */
  modulesTitle?: string;
  modulesBody?: string;
  /** Third text block: the email note under the compare table. */
  emailNote?: string;
  faqTitle?: string;
  cta?: {
    headline?: string;
    body?: string;
    primary?: { label?: string; href?: string };
    secondary?: { label?: string; href?: string };
  };
};

const present = (s: string | undefined | null): s is string => Boolean(s && s.trim());

export function PlansPageContent({
  plans,
  comparison,
  faqs,
  copy,
}: {
  plans: PublicPlan[];
  comparison: ModuleComparison;
  faqs: MarketingFaq[];
  copy?: PlansPageCopy;
}) {
  const hidePlans = shouldHideEmptySection(plans);
  const cardPlans = toCardPlans(plans, comparison);
  const freePlan = plans.find((p) => p.billing_kind === "free" || p.key === "free") ?? null;
  const proPlan = plans.find((p) => p.key === "pro") ?? null;
  // Modules sold alone: live, with a full level and a price (doc 30 §3.2).
  const moduleRows = comparison.modules.filter(
    (m) => m.audience === "organizer" && !m.comingSoon && m.fullKey && m.fullPriceMonthly != null,
  );
  const moduleLine = modulesVersusProLine(
    moduleRows.map((m) => Number(m.fullPriceMonthly)),
    proPlan,
  );
  const audienceSections = (["organizer", "vendor"] as const)
    .map((audience) => ({
      audience,
      plans: comparison.plans.filter((p) => planAudience(p) === audience),
      modules: comparison.modules.filter((m) => m.audience === audience),
    }))
    .filter((sec) => sec.plans.length > 0 && sec.modules.length > 0);
  const cta = copy?.cta;
  const ctaLinks = [cta?.primary, cta?.secondary].filter(
    (l): l is { label: string; href: string } => present(l?.label) && present(l?.href),
  );

  return (
    <main className="flex-1">
      <section className="relative overflow-hidden px-6 pb-6 pt-16 lg:px-10 lg:pb-8 lg:pt-20">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_55%_at_50%_0%,color-mix(in_srgb,var(--mkt-surface)_100%,transparent),transparent_70%)]" />
        <div className="relative mx-auto max-w-3xl text-center">
          {present(copy?.eyebrow) ? (
            <p className="mb-3 text-xs font-medium text-[var(--mkt-accent)]">{copy.eyebrow}</p>
          ) : null}
          <h1 className="font-display text-4xl font-bold tracking-tight text-[var(--mkt-ink)] sm:text-5xl">
            {present(copy?.headline) ? copy.headline : "Plans"}
          </h1>
          {present(copy?.subheadline) ? (
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[var(--mkt-muted)]">
              {copy.subheadline}
            </p>
          ) : null}
          {present(copy?.summary) ? (
            <div className="mx-auto mt-5 max-w-2xl space-y-3">
              <Paragraphs
                text={copy.summary}
                className="text-sm leading-relaxed text-[var(--mkt-muted)]"
              />
            </div>
          ) : null}
        </div>
      </section>

      {hidePlans ? null : (
        <section className="px-6 pb-16 lg:px-10">
          <PlansPricingCards plans={cardPlans} />
        </section>
      )}

      {moduleRows.length > 0 ? (
        <section className="border-t border-[var(--mkt-line)] px-6 py-16 lg:px-10">
          <div className="mx-auto max-w-[var(--mkt-max,80rem)]">
            <Heading level={2} size="3xl" tone="marketing" className="sm:text-4xl">
              {present(copy?.modulesTitle)
                ? copy.modulesTitle
                : "Or pick only the modules you need"}
            </Heading>
            {present(copy?.modulesBody) ? (
              <div className="mt-3 max-w-2xl space-y-2">
                <Paragraphs text={copy.modulesBody} className="text-sm text-[var(--mkt-muted)]" />
              </div>
            ) : null}
            <div className="mkt-card mt-6 overflow-x-auto rounded-2xl">
              <ModulePricesTable
                rows={moduleRows}
                freePlanKey={freePlan?.key ?? null}
                currency={proPlan?.currency || freePlan?.currency || "PKR"}
              />
            </div>
            <p className="mt-4 text-sm text-[var(--mkt-muted)]">{moduleLine}</p>
          </div>
        </section>
      ) : null}

      {audienceSections.length > 0 ? (
        <section className="border-t border-[var(--mkt-line)] bg-[var(--mkt-surface-low)] px-6 py-16 lg:px-10">
          <div className="mx-auto max-w-[var(--mkt-max,80rem)] space-y-14">
            <div>
              <Heading level={2} size="3xl" tone="marketing" className="sm:text-4xl">
                Compare plans
              </Heading>
              <p className="mt-3 max-w-2xl text-sm text-[var(--mkt-muted)]">
                Every module and limit, plan by plan. See{" "}
                <Link
                  href="/features"
                  className="font-medium text-[var(--mkt-accent-deep)] hover:underline"
                >
                  all features
                </Link>{" "}
                for what each one does.
              </p>
            </div>
            {audienceSections.map((section) => (
              <div key={section.audience}>
                <Heading level={3} size="xl" tone="marketing">
                  {AUDIENCE_COPY[section.audience].title}
                </Heading>
                <p className="mt-1 text-sm text-[var(--mkt-muted)]">
                  {AUDIENCE_COPY[section.audience].body}
                </p>
                <div className="mkt-card mt-5 overflow-x-auto rounded-2xl">
                  <ComparisonTable
                    plans={section.plans}
                    modules={section.modules}
                    showLimits={section.plans.some((p) => p.limits)}
                  />
                </div>
              </div>
            ))}
            {present(copy?.emailNote) ? (
              <div className="max-w-3xl space-y-2">
                <Paragraphs
                  text={copy.emailNote}
                  className="text-sm leading-relaxed text-[var(--mkt-muted)]"
                />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {!shouldHideEmptySection(faqs) ? (
        <section className="border-t border-[var(--mkt-line)] px-6 py-16 lg:px-10">
          <div className="mx-auto grid max-w-[var(--mkt-max,80rem)] gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
            <div>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-[var(--mkt-ink)]">
                {present(copy?.faqTitle) ? copy.faqTitle : "Frequently asked questions"}
              </h2>
            </div>
            <div className="mkt-card divide-y divide-[var(--mkt-line)] rounded-2xl">
              {faqs.map((item) => (
                <details key={item.id} className="group px-5 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-[var(--mkt-ink)] marker:content-none [&::-webkit-details-marker]:hidden">
                    <span>{item.question}</span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[var(--mkt-muted)] transition group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--mkt-muted)]">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {cta && present(cta.headline) ? (
        <section className="px-6 pb-16 pt-4 lg:px-10">
          <div className="mx-auto max-w-[var(--mkt-max,80rem)] overflow-hidden rounded-3xl bg-[var(--mkt-accent-deep)] px-6 py-10 text-[var(--mkt-btn-fg)] sm:px-10 sm:py-12">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                {cta.headline}
              </h2>
              {present(cta.body) ? (
                <p className="mt-4 text-base leading-relaxed opacity-75">{cta.body}</p>
              ) : null}
              {ctaLinks.length ? (
                <div className="mt-8 flex flex-wrap gap-3">
                  {ctaLinks.map((link, i) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={
                        i === 0
                          ? "inline-flex h-11 items-center rounded-xl bg-[var(--mkt-accent-soft)] px-5 text-sm font-semibold text-[var(--mkt-accent-deep)] transition hover:opacity-90"
                          : "inline-flex h-11 items-center rounded-xl border border-current px-5 text-sm font-semibold transition hover:opacity-80"
                      }
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}
