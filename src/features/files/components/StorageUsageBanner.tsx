import Link from "next/link";
import { getStorageUsage } from "../storageQuota.service";
import { formatBytes, usagePercent } from "../storageQuota.logic";

/**
 * P6 — replaces the old Drive health banner on Attendees / Certificates / Files /
 * Submissions. Files live in tenant storage now, so the only thing worth flagging
 * here is a nearly full plan quota (>= 90%). `full` renders the bar always.
 */
export async function StorageUsageBanner({
  organizerId,
  full = false,
  audience = "organizer",
}: {
  /** The tenant: an organizer id, or a vendor id with audience="vendor" (S9). */
  organizerId: string;
  full?: boolean;
  audience?: "organizer" | "vendor";
}) {
  const usage = await getStorageUsage(organizerId).catch(() => null);
  if (!usage) return null;
  const pct = usagePercent(usage.usedBytes, usage.limitBytes);
  const nearlyFull = pct != null && pct >= 90;
  if (!full && !nearlyFull) return null;

  const label =
    usage.limitBytes == null
      ? `${formatBytes(usage.usedBytes)} used (unlimited)`
      : `${formatBytes(usage.usedBytes)} of ${formatBytes(usage.limitBytes)} used`;

  return (
    <div
      className={`mb-4 rounded-lg border px-3 py-2 text-sm ${
        nearlyFull
          ? "border-warning-line bg-warning-soft text-warning"
          : "border-line bg-paper text-ink-soft"
      }`}
      role="status"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          Storage: <span className="font-medium text-ink">{label}</span>
        </span>
        {nearlyFull ? (
          <Link
            href={`/${audience}/${organizerId}/modules`}
            className="underline underline-offset-2"
          >
            Upgrade storage
          </Link>
        ) : null}
      </div>
      {pct != null ? (
        <div
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Storage used"
        >
          <div
            className={`h-full ${nearlyFull ? "bg-warning" : "bg-primary"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
