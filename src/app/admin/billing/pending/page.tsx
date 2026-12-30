import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminArea } from "@/src/features/admin/server";
import { listPendingSubscriptionPayments } from "@/src/features/onboarding/server";
import { TABLES } from "@/data/collections";
import { getSignedUrlsByPath, PAYMENT_SCREENSHOTS_BUCKET, supabaseAdmin } from "@/data/supabase";
import { PendingPaymentsClient } from "./PendingPaymentsClient";
import { moduleNamesByInstallId, moduleNamesByKey } from "@/src/features/modules/server";
import { Heading } from "@/src/shared_components/ui/Text";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { Input } from "@/src/shared_components/ui/Input";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { grantEventPassAction } from "@/src/features/plans/actions";

export const metadata = { title: "Pending payments — Admin — Avoeline" };

export default async function AdminPendingBillingPage({
  searchParams,
}: {
  searchParams?: Promise<{ e?: string; ok?: string }>;
}) {
  const { e, ok } = (await searchParams) ?? {};
  const admin = await requireAdminArea("tenants");
  if (!admin) redirect("/admin/signin?next=/admin/billing/pending");
  if (!admin.isOwner) redirect("/admin/tenants");

  const payments = await listPendingSubscriptionPayments();
  const payerIds = [...new Set(payments.map((p) => String(p.payer_id || "")).filter(Boolean))];
  const paths = payments.map((p) => String(p.screenshot_url || "")).filter(Boolean);

  const moduleInstallIds = payments
    .filter((p) => p.reference_type === "module" && p.reference_id)
    .map((p) => String(p.reference_id));

  const [usersResult, signed, moduleNames] = await Promise.all([
    payerIds.length
      ? supabaseAdmin
          .from(TABLES.USERS)
          .select("id, email, full_name, user_type, pending_plan_key")
          .in("id", payerIds)
      : Promise.resolve({
          data: [] as {
            id: string;
            email: string | null;
            full_name: string | null;
            user_type: string | null;
            pending_plan_key: string | null;
          }[],
        }),
    getSignedUrlsByPath(PAYMENT_SCREENSHOTS_BUCKET, paths),
    moduleNamesByInstallId(moduleInstallIds),
  ]);
  const bundleKeys = payments
    .filter((p) => p.reference_type === "module_bundle")
    .flatMap((p) => {
      const d = (p.payment_method_details ?? {}) as { module_keys?: string[] };
      return Array.isArray(d.module_keys) ? d.module_keys.map(String) : [];
    });
  const bundleNames = await moduleNamesByKey(bundleKeys);

  /** Account plan payment: plan, period, and whether it renews a plan already in use. */
  const planPaymentLabel = (details: unknown, pendingKey?: string | null) => {
    const d = (details ?? {}) as { plan_key?: string; billing_period?: string; renewal?: boolean };
    const key = d.plan_key || pendingKey;
    if (!key) return "—";
    const period =
      d.billing_period === "year" ? " · yearly" : d.billing_period === "month" ? " · monthly" : "";
    return `${key}${period}${d.renewal ? " · renewal" : ""}`;
  };

  const userMap = new Map((usersResult.data ?? []).map((u) => [u.id, u]));

  const rows = payments.map((p) => {
    const u = userMap.get(String(p.payer_id));
    return {
      id: p.id,
      email: u?.email || "—",
      name: u?.full_name || "—",
      role: u?.user_type || "—",
      planKey:
        p.reference_type === "module"
          ? `module: ${moduleNames.get(String(p.reference_id)) || "?"}`
          : p.reference_type === "module_bundle"
            ? `modules: ${(
                ((p.payment_method_details ?? {}) as { module_keys?: string[] }).module_keys ?? []
              )
                .map((k) => bundleNames.get(String(k)) || String(k))
                .join(", ")}`
            : p.reference_type === "event_pass"
              ? `Event Pass: ${
                  ((p.payment_method_details ?? {}) as { event_title?: string }).event_title ||
                  "event"
                }`
              : p.reference_type === "event_topup"
                ? `Top-up: ${((p.payment_method_details ?? {}) as { name?: string }).name || "top-up"}`
                : planPaymentLabel(p.payment_method_details, u?.pending_plan_key),
      amount: Number(p.total_amount ?? 0),
      currency: p.currency || "PKR",
      screenshotUrl: p.screenshot_url ? signed.get(String(p.screenshot_url)) || null : null,
      createdAt: p.created_at,
    };
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Link href="/admin/tenants" className="text-xs text-ink-soft hover:text-ink">
        ← Tenants
      </Link>
      <Heading level={1} size="2xl" className="mt-2">
        Pending subscription & module payments
      </Heading>
      <p className="mt-1 text-sm text-ink-soft">
        Approve to activate the plan or module and email the tenant. Reject to ask them to
        re-upload.
      </p>
      <p className="mt-2 text-sm">
        <Link href="/admin/settings/billing" className="underline">
          Edit bank details
        </Link>
      </p>
      <FormFeedback error={e} success={ok} />
      <PendingPaymentsClient rows={rows} />
      <Card className="mt-8">
        <CardBody className="space-y-3">
          <Heading level={2} size="lg">
            Grant an Event Pass
          </Heading>
          <p className="text-sm text-ink-soft">
            Free pass for one event (launch offer or support). It starts now and follows the usual
            dates.
          </p>
          <form
            action={grantEventPassAction}
            className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
          >
            <Input id="grant-event" name="event" label="Event link or id" required />
            <div>
              <label htmlFor="grant-source" className={labelClass}>
                Reason
              </label>
              <select
                id="grant-source"
                name="source"
                className={fieldClass}
                defaultValue="launch_offer"
              >
                <option value="launch_offer">Launch offer</option>
                <option value="admin">Support / admin</option>
              </select>
            </div>
            <SubmitButton className={buttonClass("primary", "sm")}>Grant pass</SubmitButton>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
