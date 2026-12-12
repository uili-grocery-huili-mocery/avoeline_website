import Link from "next/link";
import { Check } from "lucide-react";
import { Badge } from "@/src/shared_components/ui/Badge";
import { Heading } from "@/src/shared_components/ui/Text";
import type { BlockDataMap } from "../schemas";
import { SectionShell, SectionTitle, hasText } from "./shared";

type Item = BlockDataMap["module_catalog"]["items"][number];

function groupByCategory(items: Item[]): [string, Item[]][] {
  const map = new Map<string, Item[]>();
  for (const item of items) {
    const key = item.category.trim() || "More";
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return [...map.entries()];
}

/**
 * Every module from the live registry, grouped by category. Text around the list is
 * CMS-editable; the cards come from `modules` and the public plans, so what the site
 * lists always matches what is sold (coming-soon modules say so, CLAUDE.md rule 11).
 */
export function ModuleCatalogRenderer({ data }: { data: BlockDataMap["module_catalog"] }) {
  const items = (data.items ?? []).filter((item) => hasText(item.label));
  if (items.length === 0) return null;
  const showPlans = data.showPlans !== false;

  return (
    <SectionShell id="modules">
      {hasText(data.eyebrow) ? (
        <p className="mb-2 text-xs font-medium text-[var(--mkt-accent)]">{data.eyebrow.trim()}</p>
      ) : null}
      <SectionTitle title={data.title} body={data.body} />
      <div className="space-y-12">
        {groupByCategory(items).map(([category, mods]) => (
          <div key={category}>
            <Heading level={3} size="xl" tone="marketing">
              {category}
            </Heading>
            <ul className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {mods.map((mod) => (
                <li
                  key={mod.key || mod.label}
                  className="mkt-card flex flex-col rounded-2xl p-6"
                  data-module={mod.key}
                >
                  <div className="flex items-start justify-between gap-3">
                    <Heading level={4} size="lg" tone="marketing">
                      {mod.label.trim()}
                    </Heading>
                    {mod.comingSoon ? (
                      <Badge variant="outline" size="sm" className="shrink-0">
                        Coming soon
                      </Badge>
                    ) : null}
                  </div>
                  {hasText(mod.tagline) ? (
                    <p className="mt-2 text-sm leading-relaxed text-[var(--mkt-muted)]">
                      {mod.tagline.trim()}
                    </p>
                  ) : null}
                  {!mod.comingSoon && mod.highlights.filter(hasText).length > 0 ? (
                    <ul className="mt-4 flex-1 space-y-2 text-sm text-[var(--mkt-ink)]">
                      {mod.highlights.filter(hasText).map((h) => (
                        <li key={h} className="flex gap-2">
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--mkt-accent)]"
                            aria-hidden="true"
                          />
                          <span>{h.trim()}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="flex-1" />
                  )}
                  {showPlans && !mod.comingSoon && mod.plans.length > 0 ? (
                    <p className="mt-5 border-t border-[var(--mkt-line)] pt-4 text-xs text-[var(--mkt-muted)]">
                      Included in{" "}
                      <span className="font-medium text-[var(--mkt-ink)]">
                        {mod.plans.join(", ")}
                      </span>
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {hasText(data.ctaLabel) && hasText(data.ctaHref) ? (
        <div className="mt-10 text-center">
          <Link
            href={data.ctaHref.trim()}
            className="text-sm font-medium text-[var(--mkt-accent-deep)] transition hover:text-[var(--mkt-accent)]"
          >
            {data.ctaLabel.trim()} →
          </Link>
        </div>
      ) : null}
    </SectionShell>
  );
}
