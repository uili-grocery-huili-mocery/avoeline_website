import { redirect } from "next/navigation";
import { requireAdminArea } from "@/src/features/admin/guard";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { Card, CardBody } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { buttonClass } from "@/src/lib/ui";
import { listModuleCatalog } from "@/src/features/modules/tenantModules.service";
import { saveModuleCatalogAction } from "@/src/features/modules/actions/adminModules.action";

function v(n: number | string | null | undefined): string {
  return n == null ? "" : String(n);
}

export default async function AdminModulesPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; ok?: string }>;
}) {
  const admin = await requireAdminArea("plans");
  if (!admin) redirect("/admin/signin?next=/admin/modules");
  const [{ e, ok }, modules] = await Promise.all([
    searchParams,
    listModuleCatalog({ includeInactive: true }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modules"
        description="Catalog organizers and vendors can install. Leave a price empty to keep a module off sale; 0 makes it free to install. Plans still include modules for free via Plans."
      />
      <FormFeedback error={e} success={ok} />
      <div className="space-y-4">
        {modules.map((m) => (
          <Card key={m.key}>
            <CardBody>
              <form action={saveModuleCatalogAction} className="space-y-3">
                <input type="hidden" name="key" value={m.key} />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium text-ink">
                    {m.name}{" "}
                    <span className="text-xs text-ink-soft">
                      ({m.key} · {m.audience})
                    </span>
                  </p>
                  <div className="flex gap-4 text-sm text-ink">
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" name="isActive" defaultChecked={m.is_active} /> Active
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" name="comingSoon" defaultChecked={m.coming_soon} />{" "}
                      Coming soon
                    </label>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Input id={`${m.key}-name`} name="name" label="Name" defaultValue={m.name} />
                  <Input
                    id={`${m.key}-deps`}
                    name="dependsOn"
                    label="Depends on (keys, comma)"
                    defaultValue={(m.depends_on ?? []).join(", ")}
                  />
                  <Input
                    id={`${m.key}-sort`}
                    name="sortOrder"
                    type="number"
                    label="Sort order"
                    defaultValue={String(m.sort_order)}
                  />
                  <Input
                    id={`${m.key}-desc`}
                    name="description"
                    label="Description"
                    defaultValue={m.description ?? ""}
                  />
                  <Input
                    id={`${m.key}-mpkr`}
                    name="priceMonthlyPkr"
                    type="number"
                    min={0}
                    step="any"
                    label="Monthly PKR"
                    defaultValue={v(m.price_monthly_pkr)}
                  />
                  <Input
                    id={`${m.key}-ypkr`}
                    name="priceYearlyPkr"
                    type="number"
                    min={0}
                    step="any"
                    label="Yearly PKR"
                    defaultValue={v(m.price_yearly_pkr)}
                  />
                  <Input
                    id={`${m.key}-musd`}
                    name="priceMonthlyUsd"
                    type="number"
                    min={0}
                    step="any"
                    label="Monthly USD"
                    defaultValue={v(m.price_monthly_usd)}
                  />
                  <Input
                    id={`${m.key}-yusd`}
                    name="priceYearlyUsd"
                    type="number"
                    min={0}
                    step="any"
                    label="Yearly USD"
                    defaultValue={v(m.price_yearly_usd)}
                  />
                </div>
                <SubmitButton className={buttonClass("primary", "sm")}>Save</SubmitButton>
              </form>
            </CardBody>
          </Card>
        ))}
        {!modules.length ? (
          <p className="text-sm text-ink-soft">
            No modules found. Apply migration 20261206120000_module_registry.sql.
          </p>
        ) : null}
      </div>
    </div>
  );
}
