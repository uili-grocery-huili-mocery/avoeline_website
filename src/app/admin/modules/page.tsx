import { redirect } from "next/navigation";
import { requireAdminArea } from "@/src/features/admin/server";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { FormFeedback } from "@/src/shared_components/ui/FormFeedback";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { Input } from "@/src/shared_components/ui/Input";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { listModuleCatalog } from "@/src/features/modules/server";
import {
  saveEventTypeRecommendationsAction,
  saveModuleCatalogAction,
} from "@/src/features/modules/actions";
import { listEventTypeOptions } from "@/src/features/modules/server";
import { Heading } from "@/src/shared_components/ui/Text";

export const metadata = { title: "Modules — Admin — Avoeline" };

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
  const [{ e, ok }, modules, eventTypes] = await Promise.all([
    searchParams,
    listModuleCatalog({ includeInactive: true }),
    listEventTypeOptions(),
  ]);
  const organizerModules = modules.filter((m) => m.audience !== "vendor");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modules"
        description="Catalog organizers and vendors can install. Leave a price empty to keep a module off sale; 0 makes it free to install. Plans still include modules for free via Plans."
      />
      <FormFeedback error={e} success={ok} />

      <section className="space-y-3">
        <div>
          <Heading level={2} size="lg">
            Recommended modules per event type
          </Heading>
          <p className="text-sm text-ink-soft">
            Shown in onboarding and the event wizard&apos;s Basic step. A recommendation only
            suggests a module; it never installs or grants it.
          </p>
        </div>
        {eventTypes.map((t) => (
          <Card key={t.id}>
            <CardBody>
              <form action={saveEventTypeRecommendationsAction} className="space-y-3">
                <input type="hidden" name="categoryId" value={t.id} />
                <p className="font-medium text-ink">{t.name}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink">
                  {organizerModules.map((m) => (
                    <label key={m.key} className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        name="modules"
                        value={m.key}
                        defaultChecked={t.recommended.includes(m.key)}
                      />
                      {m.name}
                    </label>
                  ))}
                </div>
                <SubmitButton className={buttonClass("secondary", "sm")}>
                  Save recommendations
                </SubmitButton>
              </form>
            </CardBody>
          </Card>
        ))}
        {!eventTypes.length ? (
          <p className="text-sm text-ink-soft">
            No active event types. Add formats under Categories first.
          </p>
        ) : null}
      </section>

      <Heading level={2} size="lg">
        Catalog
      </Heading>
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
                <fieldset className="space-y-3 rounded-xl border border-line p-4">
                  <legend className="px-1 text-xs font-medium text-ink-soft">
                    Public website · Features page and Plans comparison
                  </legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      id={`${m.key}-cat`}
                      name="category"
                      label="Category (group on the Features page)"
                      defaultValue={m.category ?? ""}
                    />
                    <Input
                      id={`${m.key}-tag`}
                      name="tagline"
                      label="Tagline"
                      defaultValue={m.tagline ?? ""}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${m.key}-hl`} className={`mb-1.5 ${labelClass}`}>
                      Highlights — one shipped capability per line
                    </label>
                    <textarea
                      id={`${m.key}-hl`}
                      name="highlights"
                      rows={4}
                      className={fieldClass}
                      defaultValue={(m.highlights ?? []).join("\n")}
                    />
                    <p className="mt-1 text-xs text-ink-soft">
                      Only list what works today. Coming-soon modules never show highlights.
                    </p>
                  </div>
                  <label className="flex items-center gap-1.5 text-sm text-ink">
                    <input
                      type="checkbox"
                      name="showOnSite"
                      defaultChecked={m.show_on_site !== false}
                    />
                    Show on the public website
                  </label>
                </fieldset>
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
