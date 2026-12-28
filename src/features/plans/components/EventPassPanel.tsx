import { Badge } from "@/src/shared_components/ui/Badge";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { formatCurrency } from "@/src/lib/money";
import type { PlatformBillingSettings } from "@/src/features/billing";
import { BankDetails } from "@/src/features/modules/ui";
import { buyEventPassAction, buyTopupAction } from "../actions/eventPass.action";
import { passIsActive, passStatusLine } from "../eventPass.logic";
import type { EventPassState, TopupProduct } from "../eventPass.service";

function ScreenshotField({ id }: { id: string }) {
  return (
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
  );
}

/**
 * Event Pass and top-ups for one event (doc 30 §5, §3.3). Prices come from the
 * event_pass plan row and topup_products; dates and limits are decided on the server.
 */
export function EventPassPanel({
  eventId,
  returnTo,
  state,
  topups,
  billing,
  hasFullPlan,
}: {
  eventId: string;
  returnTo: string;
  state: EventPassState;
  topups: TopupProduct[];
  billing: PlatformBillingSettings;
  /** The organizer's plan already includes every full module (e.g. Pro). */
  hasFullPlan: boolean;
}) {
  const { pass, price, buy } = state;
  const active = passIsActive(pass);
  const signups = topups.find((t) => t.kind === "registrations");
  const storage = topups.find((t) => t.kind === "storage");

  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-medium text-ink">Event Pass</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Every full module for this event: hackathon tools, your own certificate design,
                unlimited sponsors, automatic expenses and more registrations. It runs at least 90
                days and until 7 days after the event ends (180 days at most).
              </p>
            </div>
            {pass ? (
              <Badge
                variant={
                  active ? "success" : pass.status === "pending_payment" ? "warning" : "neutral"
                }
              >
                {passStatusLine(pass)}
              </Badge>
            ) : null}
          </div>

          {hasFullPlan ? (
            <p className="text-sm text-ink-soft">Your plan already includes every full module.</p>
          ) : active || pass?.status === "pending_payment" ? null : !price ? (
            <p className="text-sm text-ink-soft">The Event Pass is not on sale right now.</p>
          ) : !buy.ok ? (
            <p className="text-sm text-ink-soft">{buy.message}</p>
          ) : (
            <details className="group">
              <summary className={buttonClass("primary", "sm", "cursor-pointer list-none")}>
                Buy Event Pass · {formatCurrency(price.price, price.currency)}
              </summary>
              <form action={buyEventPassAction} className="mt-3 space-y-3">
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <p className="text-sm text-ink">
                  Pay <strong>{formatCurrency(price.price, price.currency)}</strong> once, then
                  upload the screenshot. The pass starts when we approve the payment.
                </p>
                <BankDetails billing={billing} />
                <ScreenshotField id="pass-screenshot" />
                <SubmitButton className={buttonClass("primary", "sm")}>Submit payment</SubmitButton>
              </form>
            </details>
          )}
        </CardBody>
      </Card>

      {[signups, storage].filter(Boolean).map((t) => (
        <Card key={t!.kind}>
          <CardBody className="space-y-3">
            <div>
              <h2 className="font-medium text-ink">{t!.name}</h2>
              <p className="mt-1 text-sm text-ink-soft">
                {t!.kind === "registrations"
                  ? `Adds ${t!.amount.toLocaleString("en")} registrations to this event, once.`
                  : `Adds ${Math.round(t!.amount / 1024)} GB to your storage while it is active.`}
              </p>
            </div>
            <details className="group">
              <summary className={buttonClass("secondary", "sm", "cursor-pointer list-none")}>
                Buy · {formatCurrency(t!.price_pkr, "PKR")}
                {t!.period === "month" ? " / month" : ""}
              </summary>
              <form action={buyTopupAction} className="mt-3 space-y-3">
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="kind" value={t!.kind} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <BankDetails billing={billing} />
                <ScreenshotField id={`topup-${t!.kind}`} />
                <SubmitButton className={buttonClass("primary", "sm")}>Submit payment</SubmitButton>
              </form>
            </details>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
