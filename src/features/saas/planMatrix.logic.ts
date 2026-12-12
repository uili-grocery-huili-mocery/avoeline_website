/**
 * Admin › Plans "module matrix" (Cobalt V5): every module as a row, every plan as a
 * column, saved in one go. Pure so the rules are unit-tested.
 */

export type MatrixPlan = {
  id: string;
  key: string;
  audience: string | null;
  included_modules: string[] | null;
};

export type MatrixModule = { key: string; audience: string };

/** Can this plan include this module at all? Organizer plans take organizer modules, etc. */
export function planAcceptsModule(planAudience: string | null, moduleAudience: string): boolean {
  const plan = planAudience || "organizer";
  if (plan === "both") return true;
  return plan === moduleAudience;
}

export function cellName(planId: string, moduleKey: string): string {
  return `${planId}:${moduleKey}`;
}

/**
 * New `included_modules` per plan from the ticked cells.
 * - Only modules shown in the grid can change; anything else a plan already includes
 *   (an inactive module, say) is kept, so saving the grid never drops it silently.
 * - A ticked cell the plan's audience cannot take is ignored.
 * Returns only plans whose list actually changed.
 */
export function applyMatrix(
  plans: MatrixPlan[],
  modules: MatrixModule[],
  checkedCells: Iterable<string>,
): { id: string; key: string; included: string[] }[] {
  const checked = new Set(checkedCells);
  const shown = new Map(modules.map((m) => [m.key, m]));
  const order = new Map(modules.map((m, i) => [m.key, i]));
  const changes: { id: string; key: string; included: string[] }[] = [];

  for (const plan of plans) {
    const before = plan.included_modules ?? [];
    const kept = before.filter((k) => !shown.has(k));
    const picked = modules
      .filter((m) => planAcceptsModule(plan.audience, m.audience))
      .filter((m) => checked.has(cellName(plan.id, m.key)))
      .map((m) => m.key);
    const included = [...picked, ...kept].sort(
      (a, b) => (order.get(a) ?? 1e6) - (order.get(b) ?? 1e6) || a.localeCompare(b),
    );
    const same =
      included.length === before.length &&
      [...before].sort().join() === [...included].sort().join();
    if (!same) changes.push({ id: plan.id, key: plan.key, included });
  }
  return changes;
}
