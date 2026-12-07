import { redirect } from "next/navigation";
import { AuthService } from "@/src/features/auth/authService";
import { getPlatformBillingSettings } from "@/src/features/billing/billing.service";
import {
  getModulesPageData,
  type ModuleAudience,
} from "@/src/features/modules/tenantModules.service";
import { resolveModuleTenant } from "@/src/features/modules/moduleTenant.server";
import { ModulesBoard } from "@/src/features/modules/components/ModulesBoard";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";

type Props = {
  searchParams: { e?: string; ok?: string; period?: string };
} & (
  | { audience: ModuleAudience; tenantId: string; orgId?: never }
  /** S4: club president / department admin managing their org's modules. */
  | { orgId: string; audience?: never; tenantId?: never }
);

/** Shared Modules page for organizers, vendors, clubs and departments (P4, S4). */
export async function ModulesPage(props: Props) {
  const { searchParams } = props;
  const user = await AuthService.getCurrentUser();
  const home = user ? `/${String(user.userType).toLowerCase()}/${user.userId}/dashboard` : "/";

  let scope: string;
  if (props.orgId) {
    scope = `org:${props.orgId}`;
  } else {
    if (!user?.userId) redirect(`/auth/signin?next=/${props.audience}/${props.tenantId}/modules`);
    if (user.userId !== props.tenantId || String(user.userType).toLowerCase() !== props.audience) {
      redirect(home);
    }
    scope = "user";
  }

  const resolved = await resolveModuleTenant(user, scope);
  if (!resolved) redirect(user ? home : "/auth/signin");

  const period = searchParams.period === "year" ? "year" : "month";
  const [data, billing] = await Promise.all([
    getModulesPageData({ tenant: resolved.tenant, period }),
    getPlatformBillingSettings(),
  ]);

  const orgType = resolved.tenant.kind === "org" ? resolved.tenant.orgType : null;
  const description =
    orgType === "department"
      ? "Modules installed here are on for the department and every club under it."
      : orgType === "club"
        ? "Modules installed here are on for this club's events, whatever plan the president's own account is on."
        : "Add only what your events need. Modules included in your plan are already on; others can be installed and paid for separately.";

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <PageHeader title="Modules" description={description} />
      <FormFeedback error={searchParams.e} success={searchParams.ok} />
      <ModulesBoard data={data} billing={billing} basePath={resolved.path} tenantScope={scope} />
    </div>
  );
}
