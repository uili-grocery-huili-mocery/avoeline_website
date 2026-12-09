import type { ModuleKey } from "@/src/features/permissions";

/**
 * When a shell entry applies to an event:
 *   registrations  the event takes sign-ups (requiresRegistration !== false)
 *   hackathon      the hackathon module is on for the event (event_modules / flag)
 */
export type ShellCondition = "registrations" | "hackathon";

/** A tab in the event console (Phase B). `path` is relative to the event ("" = Overview). */
export type EventTabSpec = {
  /** Tab id — also the key in TAB_PERMISSION (staff grants). */
  value: string;
  label: string;
  path: string;
  /** Position in the tab bar, lowest first. */
  order: number;
  when?: ShellCondition;
  /** Hidden when the organizer has none of the module's gates (read-only after a lapse still shows). */
  gated?: boolean;
};

/** A card the module contributes to the event Overview. Rendered by the app shell's card map. */
export type OverviewCardSpec = {
  /** "<folder>.<name>" — key in src/app/_shell/overviewCards.tsx. */
  key: string;
  /** full = across the page above the details grid; side = right column. */
  slot: "full" | "side";
  order: number;
  when?: ShellCondition;
  gated?: boolean;
  /** Only the event owner sees it (owner-only actions such as switching a module on). */
  ownerOnly?: boolean;
};

/** An item in the organizer sidebar. `path` is relative to /organizer/<id>. */
export type NavItemSpec = {
  label: string;
  path: string;
  /** DashboardNav icon name. */
  icon: string;
  order: number;
  /** Shown only with full access to one of the module's gates. */
  gated?: boolean;
  /** Highlight for every path under this prefix (relative), e.g. "/settings". */
  activePrefix?: string;
  /** Hidden while platform support is previewing the account. */
  hideInPreview?: boolean;
};

/**
 * Every src/features/<module>/module.ts exports one of these (docs/architecture/modules.md).
 * The manifest is data only — no imports from the module's code — so the shell,
 * the boundary checker and docs can read every module without loading it.
 */
export type ModuleManifest = {
  /** Folder name under src/features. */
  folder: string;
  label: string;
  /** product = gated capability; platform = shared infrastructure. */
  kind: "product" | "platform";
  /** Plan module keys that unlock it (hasModuleAccess). Empty for platform modules. */
  gates: ModuleKey[];
  /** Product modules that ship together under one plan module (e.g. ticketing → registration). */
  family: string | null;
  /** Tables this module writes. Others reach them only through its server.ts or by id via a link table. */
  owns: string[];
  note: string | null;
  /** Phase B: what the module adds to the shell. */
  eventTabs?: EventTabSpec[];
  overviewCards?: OverviewCardSpec[];
  organizerNav?: NavItemSpec[];
};
