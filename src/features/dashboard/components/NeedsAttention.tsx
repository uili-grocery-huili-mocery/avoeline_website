import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { buttonClass } from "@/src/lib/ui";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import type { AttentionItem } from "../attention.logic";

const DOT: Record<AttentionItem["tone"], string> = {
  warning: "bg-warning",
  info: "bg-accent",
  neutral: "bg-ink-faint",
};

/** Cobalt "Needs attention" list: one row per thing waiting on the organizer. */
export default function NeedsAttention({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        size="sm"
        icon={<CircleCheck className="h-5 w-5" />}
        title="You're all caught up"
        description="Payment proofs, approvals and unpublished drafts will show up here."
      />
    );
  }
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[item.tone]}`} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{item.title}</p>
            <p className="truncate text-xs text-ink-soft">{item.detail}</p>
          </div>
          <Link href={item.href} className={buttonClass("secondary", "sm")}>
            {item.cta}
          </Link>
        </li>
      ))}
    </ul>
  );
}
