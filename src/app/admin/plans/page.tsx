import { redirect } from "next/navigation";
import { requireAdminArea } from "@/src/features/admin/server";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { getPlanCounts, listPlans, withPlanLimits } from "@/src/features/saas/server";
import { PlanModuleMatrix, PlansBoard } from "@/src/features/saas/ui";
import { listModuleCatalog } from "@/src/features/modules/server";

export const metadata = { title: "Plans — Admin — Avoeline" };

export default async function AdminPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; ok?: string }>;
}) {
  const admin = await requireAdminArea("plans");
  if (!admin) redirect("/admin/signin?next=/admin/plans");

  const [{ e, ok }, plans, counts, modules] = await Promise.all([
    searchParams,
    listPlans().then(withPlanLimits),
    getPlanCounts(),
    listModuleCatalog(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans"
        description="Prices, limits, and the modules each plan unlocks. Organizer access follows these settings immediately."
      />
      <FormFeedback error={e} success={ok} />
      <PlansBoard plans={plans} counts={counts} />
      <PlanModuleMatrix
        plans={plans.map((p) => ({
          id: String(p.id),
          key: String(p.key),
          name: String(p.name),
          audience: p.audience ?? null,
          is_active: Boolean(p.is_active),
          included_modules: p.included_modules ?? [],
        }))}
        modules={modules.map((m) => ({
          key: m.key,
          name: m.name,
          audience: String(m.audience || "organizer"),
          category: m.category ?? null,
          coming_soon: m.coming_soon,
        }))}
      />
    </div>
  );
}
