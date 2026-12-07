import Link from "next/link";
import { Badge, type BadgeVariant } from "@/src/shared_components/ui/Badge";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { formatCurrency } from "@/src/lib/money";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import type { PlatformBillingSettings } from "@/src/features/billing/billing.service";
import {
  installModuleAction,
  removeModuleAction,
} from "@/src/features/modules/actions/modules.action";
import type { ModuleCard, ModuleCardStatus } from "@/src/features/modules/modulesCatalog.logic";
import type { ModulesPageData } from "@/src/features/modules/tenantModules.service";

const STATUS: Record<ModuleCardStatus, { label: string; variant: BadgeVariant }> = {
  included: { label: "Included in plan", variant: "success" },
  active: { label: "Active", variant: "success" },
  grace: { label: "Removed — still on", variant: "warning" },
  pending: { label: "Awaiting approval", variant: "warning" },
  available: { label: "Available", variant: "primary" },
  needs_dependency: { label: "Needs another module", variant: "neutral" },
  unpriced: { label: "Not on sale yet", variant: "neutral" },
  coming_soon: { label: "Coming soon", variant: "outline" },
};

function shortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function BankDetails({ billing }: { billing: PlatformBillingSettings }) {
  const lines = [
    billing.bankName && `Bank: ${billing.bankName}`,
    billing.accountTitle && `Title: ${billing.accountTitle}`,
    billing.accountNumber && `Account: ${billing.accountNumber}`,
    billing.iban && `IBAN: ${billing.iban}`,
    billing.branch && `Branch: ${billing.branch}`,
    billing.jazzcash && `JazzCash: ${billing.jazzcash}`,
    billing.easypaisa && `EasyPaisa: ${billing.easypaisa}`,
  ].filter(Boolean) as string[];
  if (!lines.length) {
    return (
      <p className="text-xs text-ink-soft">
        Payment details are not configured yet. Contact info@aroxes.com to pay.
      </p>
    );
  }
  return (
    <div className="rounded-lg border border-line bg-muted p-3 text-xs text-ink">
      <ul className="space-y-0.5">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      {billing.instructions ? <p className="mt-2 text-ink-soft">{billing.instructions}</p> : null}
    </div>
  );
}

function InstallForm({
  card,
  billing,
  returnTo,
  renew,
  tenantScope,
}: {
  card: ModuleCard;
  billing: PlatformBillingSettings;
  returnTo: string;
  renew?: boolean;
  tenantScope: string;
}) {
  const free = !card.price;
  const id = `install-${card.module.key}`;
  return (
    <details className="group">
      <summary
        className={buttonClass(renew ? "secondary" : "primary", "sm", "cursor-pointer list-none")}
      >
        {renew ? "Renew" : free ? "Install" : "Install & pay"}
      </summary>
      <form action={installModuleAction} className="mt-3 space-y-3" encType="multipart/form-data">
        <input type="hidden" name="moduleKey" value={card.module.key} />
        <input type="hidden" name="period" value={card.period} />
        <input type="hidden" name="tenant" value={tenantScope} />
        <input type="hidden" name="returnTo" value={returnTo} />
        {free ? null : (
          <>
            <p className="text-sm text-ink">
              Pay <strong>{formatCurrency(card.price!, card.currency)}</strong>{" "}
              {card.period === "year" ? "for one year" : "for one month"}, then upload the
              screenshot.
            </p>
            <BankDetails billing={billing} />
            <div>
              <label htmlFor={id} className={labelClass}>
                Payment screenshot
              </label>
              <input
                id={id}
                name="screenshot"
                type="file"
                required
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className={fieldClass}
              />
            </div>
          </>
        )}
        <SubmitButton className={buttonClass("primary", "sm")}>
          {free ? "Install now" : "Submit payment"}
        </SubmitButton>
      </form>
    </details>
  );
}

function RemoveForm({
  card,
  returnTo,
  label,
  tenantScope,
}: {
  card: ModuleCard;
  returnTo: string;
  label: string;
  tenantScope: string;
}) {
  return (
    <form action={removeModuleAction}>
      <input type="hidden" name="moduleKey" value={card.module.key} />
      <input type="hidden" name="tenant" value={tenantScope} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <SubmitButton className={buttonClass("ghost", "sm")}>{label}</SubmitButton>
    </form>
  );
}

export function ModulesBoard({
  data,
  billing,
  basePath,
  tenantScope = "user",
}: {
  data: ModulesPageData;
  billing: PlatformBillingSettings;
  basePath: string;
  /** "user" or "org:<id>" (S4 club/department installs). */
  tenantScope?: string;
}) {
  const names = new Map(data.cards.map((c) => [c.module.key, c.module.name]));
  const returnTo = `${basePath}?period=${data.period}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ink-soft">Billing:</span>
        <Link
          href={`${basePath}?period=month`}
          className={buttonClass(data.period === "month" ? "primary" : "secondary", "sm")}
        >
          Monthly
        </Link>
        <Link
          href={`${basePath}?period=year`}
          className={buttonClass(data.period === "year" ? "primary" : "secondary", "sm")}
        >
          Yearly
        </Link>
        <span className="text-xs text-ink-soft">Prices in {data.currency}.</span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {data.cards.map((card) => {
          const s = STATUS[card.status];
          return (
            <Card key={card.module.key}>
              <CardBody className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-medium text-ink">{card.module.name}</h3>
                    {card.module.description ? (
                      <p className="mt-1 text-sm text-ink-soft">{card.module.description}</p>
                    ) : null}
                  </div>
                  <Badge variant={s.variant}>{s.label}</Badge>
                </div>

                {card.price != null && card.status !== "included" ? (
                  <p className="text-sm text-ink">
                    {card.price === 0
                      ? "Free"
                      : `${formatCurrency(card.price, card.currency)} / ${card.period === "year" ? "year" : "month"}`}
                  </p>
                ) : null}

                {card.status === "active" && card.install?.current_period_end ? (
                  <p className="text-xs text-ink-soft">
                    Paid until {shortDate(card.install.current_period_end)}.
                  </p>
                ) : null}
                {card.status === "grace" ? (
                  <p className="text-xs text-ink-soft">
                    Switches off after {shortDate(card.install?.grace_until)}. Your data is kept.
                  </p>
                ) : null}
                {card.status === "needs_dependency" ? (
                  <p className="text-xs text-ink-soft">
                    Install first: {card.missing.map((k) => names.get(k) || k).join(", ")}.
                  </p>
                ) : null}
                {card.status === "pending" ? (
                  <p className="text-xs text-ink-soft">
                    We&apos;ll email you when it&apos;s approved (usually 1–2 business days).
                  </p>
                ) : null}

                <div className="flex flex-wrap items-start gap-2">
                  {card.status === "available" ? (
                    <InstallForm
                      tenantScope={tenantScope}
                      card={card}
                      billing={billing}
                      returnTo={returnTo}
                    />
                  ) : null}
                  {card.status === "active" ? (
                    <>
                      {card.price ? (
                        <InstallForm
                          tenantScope={tenantScope}
                          card={card}
                          billing={billing}
                          returnTo={returnTo}
                          renew
                        />
                      ) : null}
                      <RemoveForm
                        tenantScope={tenantScope}
                        card={card}
                        returnTo={returnTo}
                        label="Remove"
                      />
                    </>
                  ) : null}
                  {card.status === "grace" ? (
                    <InstallForm
                      tenantScope={tenantScope}
                      card={{ ...card, price: 0 }}
                      billing={billing}
                      returnTo={returnTo}
                    />
                  ) : null}
                  {card.status === "pending" ? (
                    <RemoveForm
                      tenantScope={tenantScope}
                      card={card}
                      returnTo={returnTo}
                      label="Cancel request"
                    />
                  ) : null}
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
      {!data.cards.length ? (
        <p className="text-sm text-ink-soft">No modules are available for your account yet.</p>
      ) : null}
    </div>
  );
}
