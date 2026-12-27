import { Fragment } from "react";
import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { Badge } from "@/src/shared_components/ui/Badge";
import { Heading } from "@/src/shared_components/ui/Text";
import type { ModuleComparison, MarketingFaq, PublicPlan } from "../marketingData.service";
import {
  formatStorageMb,
  planLimitLines,
  shouldHideEmptySection,
  type PlanLimitFacts,
} from "../marketingData.logic";
import { PlansPricingCards, type PlansCardPlan } from "./PlansPricingCards";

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

function featureListForPlan(plan: PublicPlan, comparison: ModuleComparison): string[] {
  const highlights = (plan.highlight_features ?? []).map((f) => f.trim()).filter(Boolean);
  if (highlights.length > 0) return highlights;
  return comparison.modules
    .filter((m) => m.includedByPlanKey[plan.key] && !m.comingSoon)
    .slice(0, 7)
    .map((m) => m.label);
}

function toCardPlans(plans: PublicPlan[], comparison: ModuleComparison): PlansCardPlan[] {
  return plans.map((plan) => ({
    id: plan.id,
    key: plan.key,
    name: plan.name,
    tagline: plan.tagline ?? "",
    badgeText: plan.badge_text ?? "",
    billingNote: plan.billing_note ?? "",
    ctaLabel: plan.cta_label ?? "",
    ctaHref: plan.cta_href ?? "",
    currency: plan.currency || "PKR",
    priceMonthly: plan.price_monthly == null ? null : Number(plan.price_monthly),
    priceYearly: plan.price_yearly == null ? null : Number(plan.price_yearly),
    priceFrom: Boolean(plan.price_from),
    isRecommended: Boolean(plan.is_recommended),
    limitLines: planLimitLines(plan.limits),
    features: featureListForPlan(plan, comparison),
  }));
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
}> = [
  { key: "max_active_events", label: "Active events" },
  { key: "max_attendees_per_event", label: "Registrations per event" },
  { key: "storage_mb", label: "Storage", format: formatStorageMb },
  { key: "staff_seats", label: "Staff seats" },
];

/** One cell of the limits rows: number, "Unlimited" (null) or a dash (no row). */
function limitCell(
  limits: PlanLimitFacts | undefined,
  key: keyof PlanLimitFacts,
  format?: (n: number) => string,
): string {
  if (!limits || !Object.prototype.hasOwnProperty.call(limits, key)) return "—";
  const value = limits[key];
  if (value == null) return "Unlimited";
  return format ? format(value) : new Intl.NumberFormat("en").format(value);
}

function ComparisonTable({
  plans,
  modules,
  comparison,
}: {
  plans: PublicPlan[];
  modules: ModuleComparison["modules"];
  comparison: ModuleComparison;
}) {
  return (
    <table className="min-w-full text-left text-sm">
      <thead>
        <tr className="border-b border-[var(--mkt-line)] bg-[var(--mkt-accent-tint)]">
          <th className="px-4 py-3.5 font-semibold text-[var(--mkt-ink)]">
            Capabilities &amp; modules
          </th>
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
            <tr className="border-t border-[var(--mkt-line)] bg-[var(--mkt-surface)]">
              <td
                colSpan={plans.length + 1}
                className="px-4 py-2.5 text-xs font-medium text-[var(--mkt-accent-deep)]"
              >
                {category}
              </td>
            </tr>
            {mods.map((mod, idx) => (
              <tr
                key={mod.key}
                className={`border-t border-[var(--mkt-line)] ${
                  idx % 2 === 0 ? "bg-[var(--mkt-panel)]" : "bg-[var(--mkt-surface)]/60"
                }`}
              >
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
                    {mod.comingSoon ? (
                      <span className="text-xs text-[var(--mkt-muted)]" aria-label="Coming soon">
                        Soon
                      </span>
                    ) : mod.includedByPlanKey[p.key] ? (
                      <Check
                        className="mx-auto h-4 w-4 text-[var(--mkt-accent)]"
                        aria-label="Included"
                      />
                    ) : (
                      <span className="text-[var(--mkt-muted)]" aria-label="Not included">
                        —
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </Fragment>
        ))}
        {plans.some((p) => p.limits) ? (
          <Fragment key="plan-limits">
            <tr className="border-t border-[var(--mkt-line)] bg-[var(--mkt-surface)]">
              <td
                colSpan={plans.length + 1}
                className="px-4 py-2.5 text-xs font-medium text-[var(--mkt-accent-deep)]"
              >
                Limits
              </td>
            </tr>
            {LIMIT_ROWS.map((row, idx) => (
              <tr
                key={row.key}
                className={`border-t border-[var(--mkt-line)] ${
                  idx % 2 === 0 ? "bg-[var(--mkt-panel)]" : "bg-[var(--mkt-surface)]/60"
                }`}
              >
                <td className="px-4 py-3 font-medium text-[var(--mkt-ink)]">{row.label}</td>
                {plans.map((p) => (
                  <td key={p.key} className="px-4 py-3 text-center text-[var(--mkt-muted)]">
                    {limitCell(p.limits, row.key, row.format)}
                  </td>
                ))}
              </tr>
            ))}
          </Fragment>
        ) : null}
        {comparison.emailCaps.hasCaps ? (
          <Fragment key="email-caps">
            <tr className="border-t border-[var(--mkt-line)] bg-[var(--mkt-surface)]">
              <td
                colSpan={plans.length + 1}
                className="px-4 py-2.5 text-xs font-medium text-[var(--mkt-accent-deep)]"
              >
                Email limits
              </td>
            </tr>
            <tr className="border-t border-[var(--mkt-line)] bg-[var(--mkt-panel)]">
              <td className="px-4 py-3 font-medium text-[var(--mkt-ink)]">Daily email cap</td>
              {plans.map((p) => (
                <td key={p.key} className="px-4 py-3 text-center text-[var(--mkt-muted)]">
                  {comparison.emailCaps.dailyByPlanKey[p.key] ?? "—"}
                </td>
              ))}
            </tr>
            <tr className="border-t border-[var(--mkt-line)] bg-[var(--mkt-surface)]/60">
              <td className="px-4 py-3 font-medium text-[var(--mkt-ink)]">Monthly email cap</td>
              {plans.map((p) => (
                <td key={p.key} className="px-4 py-3 text-center text-[var(--mkt-muted)]">
                  {comparison.emailCaps.monthlyByPlanKey[p.key] ?? "—"}
                </td>
              ))}
            </tr>
          </Fragment>
        ) : null}
      </tbody>
    </table>
  );
}

/** Owner-editable copy for /plans, read from the "plans" CMS page blocks. */
export type PlansPageCopy = {
  eyebrow?: string;
  headline?: string;
  subheadline?: string;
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
        </div>
      </section>

      {hidePlans ? null : (
        <section className="px-6 pb-16 lg:px-10">
          <PlansPricingCards plans={cardPlans} />
        </section>
      )}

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
                    comparison={comparison}
                  />
                </div>
              </div>
            ))}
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
