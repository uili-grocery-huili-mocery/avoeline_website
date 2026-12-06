import { redirect } from "next/navigation";
import { AuthService } from "@/src/features/auth/authService";
import { getPlatformBillingSettings } from "@/src/features/billing/billing.service";
import {
  getModulesPageData,
  type ModuleAudience,
} from "@/src/features/modules/tenantModules.service";
import { ModulesBoard } from "@/src/features/modules/components/ModulesBoard";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";

/** Shared Modules page for organizers and vendors (P4). Owner-only. */
export async function ModulesPage({
  audience,
  tenantId,
  searchParams,
}: {
  audience: ModuleAudience;
  tenantId: string;
  searchParams: { e?: string; ok?: string; period?: string };
}) {
  const user = await AuthService.getCurrentUser();
  if (!user?.userId) redirect(`/auth/signin?next=/${audience}/${tenantId}/modules`);
  if (user.userId !== tenantId || String(user.userType).toLowerCase() !== audience) {
    redirect(`/${String(user.userType).toLowerCase()}/${user.userId}/dashboard`);
  }

  const period = searchParams.period === "year" ? "year" : "month";
  const [data, billing] = await Promise.all([
    getModulesPageData({ userId: tenantId, audience, period }),
    getPlatformBillingSettings(),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <PageHeader
        title="Modules"
        description="Add only what your events need. Modules included in your plan are already on; others can be installed and paid for separately."
      />
      <FormFeedback error={searchParams.e} success={searchParams.ok} />
      <ModulesBoard data={data} billing={billing} basePath={`/${audience}/${tenantId}/modules`} />
    </div>
  );
}
