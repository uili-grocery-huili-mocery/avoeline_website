import Link from "next/link";
import type { ModuleQuota } from "../moduleLimits.service";

/**
 * Usage line for a limited module (doc 30 §4.5): plain under 80%, amber from 80%, with
 * one clear link to the Modules page. Organizer screens only — never shown to attendees.
 */
export function QuotaNotice({
  quota,
  modulesHref,
}: {
  quota: Pick<ModuleQuota, "line" | "nearLimit" | "limit" | "used" | "hasFull">;
  modulesHref: string;
}) {
  if (!quota.line) return null;
  const full = quota.limit != null && quota.used >= quota.limit;
  const tone = quota.nearLimit
    ? "border-warning-line bg-warning-soft text-ink"
    : "border-line bg-muted text-ink-soft";
  return (
    <p
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm ${tone}`}
    >
      <span>{quota.line}.</span>
      {quota.nearLimit && !quota.hasFull ? (
        <Link href={modulesHref} className="font-medium text-primary hover:underline">
          {full ? "Upgrade to add more" : "Upgrade for more"}
        </Link>
      ) : null}
    </p>
  );
}
