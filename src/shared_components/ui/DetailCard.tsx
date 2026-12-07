import type { ReactNode } from "react";
import { Card, CardBody } from "@/src/shared_components/ui/Card";

/**
 * A titled card with a small leading icon — the card every Overview section uses.
 * Shared so module cards (registration, speakers, certificates…) look the same as
 * the event's own sections without importing each other.
 */
export function DetailCard({
  icon,
  title,
  action,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card
      tone="raised"
      title={
        <span className="flex items-center gap-2">
          <span className="text-ink-faint" aria-hidden="true">
            {icon}
          </span>
          {title}
        </span>
      }
      action={action}
    >
      <CardBody>{children}</CardBody>
    </Card>
  );
}

/** Label over value, as used in detail cards. Missing values read "N/A". */
export function InfoRow({
  label,
  value,
}: {
  label: string | null;
  value: string | null | undefined;
}) {
  return (
    <div>
      <p className="text-2xs font-medium uppercase tracking-wide text-ink-soft">{label}</p>
      <p className="mt-0.5 break-words text-sm text-ink tabular-nums">{value ?? "N/A"}</p>
    </div>
  );
}
