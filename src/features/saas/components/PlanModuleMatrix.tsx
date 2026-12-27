import { Fragment } from "react";
import { buttonClass, tableCell, tableHead } from "@/src/lib/ui";
import { Badge } from "@/src/shared_components/ui/Badge";
import { Card } from "@/src/shared_components/ui/Card";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { savePlanModuleMatrix } from "../actions/plans.action";
import { cellName, planAcceptsModule } from "../planMatrix.logic";
import { organizerKeyGroups } from "@/src/features/modules";

export type MatrixPlanView = {
  id: string;
  key: string;
  name: string;
  audience: string | null;
  is_active: boolean;
  included_modules: string[] | null;
};

export type MatrixModuleView = {
  key: string;
  name: string;
  audience: string;
  category?: string | null;
  coming_soon: boolean;
};

/**
 * Cobalt V5 · every module (rows) against every plan (columns), saved in one go.
 * Organizer access follows `included_modules` immediately (hasModuleAccess).
 */
export function PlanModuleMatrix({
  plans,
  modules,
}: {
  plans: MatrixPlanView[];
  modules: MatrixModuleView[];
}) {
  if (!plans.length || !modules.length) return null;
  // Organizer rows follow the 11 public modules (doc 30 §2): one group per module with
  // its levels, then Event Workspace keys. Vendor rows keep their categories.
  const byKey = new Map(modules.map((m) => [m.key, m]));
  const groups = new Map<string, MatrixModuleView[]>();
  const placed = new Set<string>();
  for (const g of organizerKeyGroups()) {
    const rows = g.keys
      .map(({ key, label }) => {
        const m = byKey.get(key);
        return m ? { ...m, name: label === m.name ? m.name : `${label}` } : null;
      })
      .filter((m): m is MatrixModuleView => Boolean(m));
    rows.forEach((r) => placed.add(r.key));
    if (rows.length) groups.set(g.title, rows);
  }
  for (const m of modules) {
    if (placed.has(m.key)) continue;
    const g = m.category?.trim() || (m.audience === "vendor" ? "For vendors" : "Organizer modules");
    groups.set(g, [...(groups.get(g) ?? []), m]);
  }

  return (
    <Card
      title="Modules by plan"
      action={<span className="text-xs text-ink-soft">Tick what each plan includes</span>}
    >
      <form action={savePlanModuleMatrix}>
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <caption className="sr-only">Modules included in each plan</caption>
            <thead>
              <tr>
                <th scope="col" className={tableHead}>
                  Module
                </th>
                {plans.map((p) => (
                  <th key={p.id} scope="col" className={`${tableHead} text-center`}>
                    <span className="block text-ink">{p.name}</span>
                    <span className="block font-normal">
                      {p.audience || "organizer"}
                      {p.is_active ? "" : " · inactive"}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...groups.entries()].map(([group, mods]) => (
                <Fragment key={group}>
                  <tr>
                    <th
                      scope="rowgroup"
                      colSpan={plans.length + 1}
                      className="bg-paper px-4 pb-2 pt-5 text-left text-xs font-medium text-accent"
                    >
                      {group}
                    </th>
                  </tr>
                  {mods.map((m) => (
                    <tr key={m.key} className="border-t border-line">
                      <th scope="row" className={`${tableCell} text-left font-normal`}>
                        <span className="font-medium">{m.name}</span>{" "}
                        <span className="text-xs text-ink-faint">{m.key}</span>
                        {m.coming_soon ? (
                          <Badge size="sm" variant="neutral" className="ml-2">
                            Coming soon
                          </Badge>
                        ) : null}
                      </th>
                      {plans.map((p) => {
                        const allowed = planAcceptsModule(p.audience, m.audience);
                        const name = cellName(p.id, m.key);
                        return (
                          <td key={p.id} className={`${tableCell} text-center`}>
                            {allowed ? (
                              <input
                                type="checkbox"
                                name="cell"
                                value={name}
                                defaultChecked={(p.included_modules ?? []).includes(m.key)}
                                aria-label={`${m.name} in ${p.name}`}
                                className="h-4 w-4 accent-primary"
                              />
                            ) : (
                              <span
                                className="text-ink-faint"
                                title={`${p.name} is a ${p.audience || "organizer"} plan`}
                              >
                                —
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-4">
          <p className="text-xs text-ink-soft">
            A dash means the plan&apos;s audience can&apos;t use that module. Coming-soon modules
            show as &ldquo;Soon&rdquo; on the public Plans page even when ticked.
          </p>
          <SubmitButton className={buttonClass("primary", "sm")}>Save plan modules</SubmitButton>
        </div>
      </form>
    </Card>
  );
}
