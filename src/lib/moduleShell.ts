import type { ModuleKey } from "@/src/features/permissions";
import type {
  ModuleManifest,
  NavItemSpec,
  OverviewCardSpec,
  ShellCondition,
} from "@/src/lib/moduleManifest";

/**
 * Phase B (docs/architecture/modules.md §4): the event console, the event Overview and
 * the organizer sidebar are built from module manifests instead of hard-coded lists.
 * Pure — the callers load the access levels; this only decides what shows and in what order.
 */

export type AccessLevel = "full" | "read" | "none";

export type EventShellContext = {
  /** The event takes sign-ups (requiresRegistration !== false). */
  takesRegistrations: boolean;
  /** Hackathon module switched on for this event. */
  isHackathon: boolean;
  /** Access level per plan module key; missing = "none". */
  levels: Partial<Record<ModuleKey, AccessLevel>>;
  isOwner?: boolean;
};

export type ShellTab = { label: string; value: string; href: string };

const conditionMet = (when: ShellCondition | undefined, ctx: EventShellContext) =>
  !when ||
  (when === "registrations" && ctx.takesRegistrations) ||
  (when === "hackathon" && ctx.isHackathon);

/** Any of the module's gates is at least read-only (tabs stay during the 30-day lapse). */
const gateOpen = (m: ModuleManifest, ctx: EventShellContext) =>
  m.gates.some((g) => (ctx.levels[g] ?? "none") !== "none");

/** Plan keys whose level the event shell needs — load only these. */
export function eventShellGateKeys(manifests: readonly ModuleManifest[]): ModuleKey[] {
  const keys = new Set<ModuleKey>();
  for (const m of manifests) {
    const needs =
      (m.eventTabs ?? []).some((t) => t.gated) || (m.overviewCards ?? []).some((c) => c.gated);
    if (needs) m.gates.forEach((g) => keys.add(g));
  }
  return [...keys].sort();
}

export function buildEventTabs(
  manifests: readonly ModuleManifest[],
  ctx: EventShellContext,
  base: string,
): ShellTab[] {
  return manifests
    .flatMap((m) =>
      (m.eventTabs ?? [])
        .filter((t) => conditionMet(t.when, ctx) && (!t.gated || gateOpen(m, ctx)))
        .map((t) => ({ order: t.order, label: t.label, value: t.value, href: `${base}${t.path}` })),
    )
    .sort((a, b) => a.order - b.order)
    .map(({ label, value, href }) => ({ label, value, href }));
}

export function buildOverviewCards(
  manifests: readonly ModuleManifest[],
  ctx: EventShellContext,
  slot: OverviewCardSpec["slot"],
): OverviewCardSpec[] {
  return manifests
    .flatMap((m) =>
      (m.overviewCards ?? []).filter(
        (c) =>
          c.slot === slot &&
          conditionMet(c.when, ctx) &&
          (!c.gated || gateOpen(m, ctx)) &&
          (!c.ownerOnly || ctx.isOwner === true),
      ),
    )
    .sort((a, b) => a.order - b.order);
}

/** Plan keys the organizer sidebar needs. */
export function organizerNavGateKeys(manifests: readonly ModuleManifest[]): ModuleKey[] {
  const keys = new Set<ModuleKey>();
  for (const m of manifests)
    if ((m.organizerNav ?? []).some((n) => n.gated)) m.gates.forEach((g) => keys.add(g));
  return [...keys].sort();
}

export type ShellNavItem = { label: string; href: string; icon: string; activePrefix?: string };

/**
 * Sidebar items. `extra` lets the layout add items that are not modules yet (Phase E),
 * placed by the same `order`.
 */
export function buildOrganizerNav(
  manifests: readonly ModuleManifest[],
  opts: {
    basePath: string;
    /** Full access per plan key (sidebar hides read-only modules, as before). */
    access: Partial<Record<ModuleKey, boolean>>;
    previewing: boolean;
    extra?: (NavItemSpec & { show: boolean })[];
  },
): ShellNavItem[] {
  const fromModules = manifests.flatMap((m) =>
    (m.organizerNav ?? []).filter(
      (n) =>
        (!n.gated || m.gates.some((g) => opts.access[g] === true)) &&
        !(n.hideInPreview && opts.previewing),
    ),
  );
  const extra = (opts.extra ?? []).filter((n) => n.show && !(n.hideInPreview && opts.previewing));
  return [...fromModules, ...extra]
    .sort((a, b) => a.order - b.order)
    .map((n) => ({
      label: n.label,
      href: `${opts.basePath}${n.path}`,
      icon: n.icon,
      ...(n.activePrefix ? { activePrefix: `${opts.basePath}${n.activePrefix}` } : {}),
    }));
}

/** Props every Overview card component receives (src/app/_shell/overviewCards.tsx). */
export type OverviewCardProps = { eventId: string; organizerId: string };
