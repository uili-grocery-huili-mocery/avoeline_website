import Link from "next/link";
import type { BlockDataMap } from "../blocks/schemas";
import { SectionShell, SectionTitle, hasText } from "../blocks/renderers/shared";
import { PlansPricingCards, type PlansCardPlan } from "./PlansPricingCards";

/**
 * Home pricing section: the owner's title, body and link from the pricing_teaser block,
 * with the same plan cards as /plans (doc 30 §9.3).
 */
export function PricingTeaserCards({
  data,
  plans,
}: {
  data: BlockDataMap["pricing_teaser"];
  plans: PlansCardPlan[];
}) {
  if (plans.length === 0) return null;
  return (
    <SectionShell>
      <SectionTitle title={data.title} body={data.body} />
      <PlansPricingCards plans={plans} />
      {hasText(data.ctaLabel) && hasText(data.ctaHref) ? (
        <div className="mt-8 text-center">
          <Link
            href={data.ctaHref.trim()}
            className="text-sm font-semibold text-[var(--mkt-accent-deep)] transition hover:text-[var(--mkt-accent)]"
          >
            {data.ctaLabel.trim()} →
          </Link>
        </div>
      ) : null}
    </SectionShell>
  );
}
