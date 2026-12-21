import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminArea } from "@/src/features/admin/server";
import { listPendingSubscriptionPayments } from "@/src/features/onboarding/server";
import { TABLES } from "@/data/collections";
import { getSignedUrlsByPath, PAYMENT_SCREENSHOTS_BUCKET, supabaseAdmin } from "@/data/supabase";
import { PendingPaymentsClient } from "./PendingPaymentsClient";
import { moduleNamesByInstallId, moduleNamesByKey } from "@/src/features/modules/server";
import { Heading } from "@/src/shared_components/ui/Text";

export const metadata = { title: "Pending payments — Admin — Avoeline" };

export default async function AdminPendingBillingPage() {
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
            : u?.pending_plan_key || "—",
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
      <PendingPaymentsClient rows={rows} />
    </div>
  );
}
