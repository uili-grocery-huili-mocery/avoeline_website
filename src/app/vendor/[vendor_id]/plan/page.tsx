import { redirect } from "next/navigation";
import { AuthService } from "@/src/features/auth/server";
import { getPlatformBillingSettings } from "@/src/features/billing/server";
import { accountPlanState } from "@/src/features/plans/server";
import { AccountPlanPanel, PlanLapseNotice } from "@/src/features/plans/ui";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { PageShell } from "@/src/shared_components/ui/PageShell";

export const metadata = { title: "Plan and billing" };

/** The vendor's own plan: end date, what happens after it, renew or change. */
export default async function VendorPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ vendor_id: string }>;
  searchParams: Promise<{ e?: string; ok?: string }>;
}) {
  const [{ vendor_id }, { e, ok }] = await Promise.all([params, searchParams]);
  const user = await AuthService.getCurrentUser();
  if (!user) redirect("/auth/login");
  // Paying for a plan is the account owner's own business.
  if (user.userId !== vendor_id || user.userType !== "vendor") {
    redirect("/access-denied?reason=unauthorized_vendor");
  }

  const [state, billing] = await Promise.all([
    accountPlanState(vendor_id, "vendor"),
    getPlatformBillingSettings(),
  ]);
  return (
    <PageShell width="4xl" className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Plan and billing"
        description="Your vendor plan, when it ends, and how to renew it."
      />
      <FormFeedback error={e} success={ok} />
      <PlanLapseNotice state={state} planHref={`/vendor/${vendor_id}/plan`} />
      <AccountPlanPanel state={state} billing={billing} />
    </PageShell>
  );
}
