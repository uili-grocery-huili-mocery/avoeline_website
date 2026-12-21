import { formatDate } from "@/src/lib/datetime";
import type { PublicEventDto } from "@/src/features/events/types";

/** Base price, or the base cut through next to a running Early Bird price (C-14). */
export function AdmissionPrice({
  dto,
}: {
  dto: Pick<PublicEventDto, "admissionLabel" | "admissionDeal">;
}) {
  const deal = dto.admissionDeal;
  if (!deal) return <>{dto.admissionLabel || "—"}</>;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <s
        className="font-normal text-[var(--mkt-muted)]"
        aria-label={`Regular price ${dto.admissionLabel}`}
      >
        {dto.admissionLabel}
      </s>
      <span>{deal.priceLabel}</span>
      <span className="text-xs font-normal text-[var(--mkt-muted)]">
        {deal.name} until {formatDate(deal.until)}
      </span>
    </span>
  );
}
