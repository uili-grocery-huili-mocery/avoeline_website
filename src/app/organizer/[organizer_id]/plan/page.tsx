import { redirect } from "next/navigation";
import { AuthService } from "@/src/features/auth/server";
import { getPlatformBillingSettings } from "@/src/features/billing/server";
import { accountPlanState } from "@/src/features/plans/server";
import { AccountPlanPanel, PlanLapseNotice } from "@/src/features/plans/ui";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { PageShell } from "@/src/shared_components/ui/PageShell";

export const metadata = { title: "Plan and billing" };

/** The organizer's own account plan: end date, read-only period, renew or change. */
export default async function OrganizerPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string }>;
  searchParams: Promise<{ e?: string; ok?: string }>;
}) {
  const [{ organizer_id }, { e, ok }] = await Promise.all([params, searchParams]);
  const user = await AuthService.getCurrentUser();
  if (!user) redirect("/auth/login");
  // Paying for a plan is the account owner's own business.
  if (user.userId !== organizer_id) redirect("/access-denied?reason=unauthorized_organizer");

  const [state, billing] = await Promise.all([
    accountPlanState(organizer_id),
    getPlatformBillingSettings(),
  ]);
  return (
    <PageShell width="4xl" className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Plan and billing"
        description="Your account plan, when it ends, and how to renew it. Event Passes are bought on each event."
      />
      <FormFeedback error={e} success={ok} />
      <PlanLapseNotice state={state} planHref={`/organizer/${organizer_id}/plan`} />
      <AccountPlanPanel state={state} billing={billing} />
    </PageShell>
  );
}
