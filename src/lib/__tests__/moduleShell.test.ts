import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MODULE_MANIFESTS } from "@/src/app/_shell/moduleRegistry.generated";
import {
  buildEventTabs,
  buildOrganizerNav,
  buildOverviewCards,
  eventShellGateKeys,
  organizerNavGateKeys,
  type AccessLevel,
} from "../moduleShell";
import { TAB_PERMISSION } from "../permissions";
import { EVENT_TAB_GATES } from "../eventTabGates.generated";

/**
 * The tab list the event layout hard-coded before Phase B — the manifests must reproduce
 * it. Phase E added plan gates to Access and Sponsors.
 */
function legacyTabs(
  ev: string,
  o: {
    regs: boolean;
    vendors: boolean;
    hack: boolean;
    certs: boolean;
    access: boolean;
    sponsors: boolean;
  },
) {
  return [
    { label: "Overview", value: "overview", href: ev },
    ...(o.regs ? [{ label: "Attendees", value: "attendees", href: `${ev}/attendees` }] : []),
    { label: "Team", value: "staff", href: `${ev}/staff` },
    ...(o.access ? [{ label: "Access", value: "access", href: `${ev}/access` }] : []),
    { label: "Agenda", value: "agenda", href: `${ev}/agenda` },
    { label: "Speakers", value: "speakers", href: `${ev}/speakers` },
    ...(o.vendors ? [{ label: "Vendors", value: "vendors", href: `${ev}/vendors` }] : []),
    ...(o.sponsors ? [{ label: "Sponsors", value: "sponsors", href: `${ev}/sponsors` }] : []),
    { label: "Expenses", value: "expenses", href: `${ev}/expenses` },
    ...(o.hack
      ? [
          { label: "Competitions", value: "competitions", href: `${ev}/competitions` },
          { label: "Phases & Tasks", value: "tasks", href: `${ev}/tasks` },
          { label: "Submissions", value: "submissions", href: `${ev}/submissions` },
          { label: "Scoreboard", value: "scoreboard", href: `${ev}/scoreboard` },
          { label: "Settings", value: "settings", href: `${ev}/settings` },
        ]
      : []),
    ...(o.certs
      ? [{ label: "Certificates", value: "certificates", href: `${ev}/certificates` }]
      : []),
    { label: "Files", value: "files", href: `${ev}/files` },
    { label: "Exports", value: "exports", href: `${ev}/exports` },
  ];
}

const LEVELS: AccessLevel[] = ["full", "read", "none"];

describe("module shell — event tabs from manifests", () => {
  const ev = "/organizer/o1/events/e1";

  it("reproduces the legacy tab list for every combination", () => {
    for (const regs of [true, false])
      for (const hackOn of [true, false])
        for (const hl of LEVELS)
          for (const cl of LEVELS)
            for (const vl of LEVELS)
              for (const al of LEVELS)
                for (const sl of LEVELS) {
                  const tabs = buildEventTabs(
                    MODULE_MANIFESTS,
                    {
                      takesRegistrations: regs,
                      isHackathon: hackOn,
                      levels: {
                        hackathon_ops: hl,
                        certificates: cl,
                        vendor_store: vl,
                        access_control: al,
                        sponsors_basic: sl,
                        // Phase 1: every plan has expenses_basic (or its events_dashboard fallback).
                        expenses_basic: "full",
                      },
                    },
                    ev,
                  );
                  const want = legacyTabs(ev, {
                    regs,
                    vendors: vl !== "none",
                    hack: hackOn && hl !== "none",
                    certs: cl !== "none",
                    access: al !== "none",
                    sponsors: sl !== "none",
                  });
                  assert.deepEqual(
                    tabs,
                    want,
                    JSON.stringify({ regs, hackOn, hl, cl, vl, al, sl }),
                  );
                }
  });

  it("only asks for the gate levels it needs", () => {
    assert.deepEqual(eventShellGateKeys(MODULE_MANIFESTS), [
      "access_control",
      "certificates",
      "expenses_basic",
      "hackathon_ops",
      "sponsors_basic",
      "vendor_store",
    ]);
  });

  it("the server-side tab gates (events/ownership) match the gated tabs in the manifests", () => {
    const want: Record<string, readonly string[]> = {};
    for (const m of MODULE_MANIFESTS)
      for (const t of m.eventTabs ?? []) if (t.gated) want[t.value] = m.gates;
    assert.deepEqual({ ...EVENT_TAB_GATES }, want);
  });

  it("every tab has a staff permission and a unique id", () => {
    const values = MODULE_MANIFESTS.flatMap((m) => (m.eventTabs ?? []).map((t) => t.value));
    assert.equal(new Set(values).size, values.length);
    for (const v of values) assert.ok(v in TAB_PERMISSION, `TAB_PERMISSION missing "${v}"`);
  });
});

describe("module shell — Overview cards", () => {
  const ctx = { takesRegistrations: true, isHackathon: false, levels: {} };

  it("orders side cards and hides owner-only / no-registration cards", () => {
    assert.deepEqual(
      buildOverviewCards(MODULE_MANIFESTS, ctx, "side").map((c) => c.key),
      ["registration.recent", "event_speakers.list", "certificates.config"],
    );
    assert.deepEqual(
      buildOverviewCards(MODULE_MANIFESTS, { ...ctx, takesRegistrations: false }, "side").map(
        (c) => c.key,
      ),
      ["event_speakers.list", "certificates.config"],
    );
    assert.deepEqual(buildOverviewCards(MODULE_MANIFESTS, ctx, "full"), []);
    assert.deepEqual(
      buildOverviewCards(MODULE_MANIFESTS, { ...ctx, isOwner: true }, "full").map((c) => c.key),
      ["hackathon.module"],
    );
  });
});

describe("module shell — organizer sidebar", () => {
  const basePath = "/organizer/o1";

  it("matches the legacy sidebar with every module on", () => {
    const access = Object.fromEntries(organizerNavGateKeys(MODULE_MANIFESTS).map((k) => [k, true]));
    const nav = buildOrganizerNav(MODULE_MANIFESTS, {
      basePath,
      access,
      previewing: false,
      extra: [
        { label: "Designer", path: "/designer", icon: "analytics", order: 50, show: true },
        { label: "Ushers", path: "/ushers", icon: "bookings", order: 60, show: true },
      ],
    });
    assert.deepEqual(
      nav.map((n) => n.label),
      [
        "Dashboard",
        "My Events",
        "Analytics",
        "Marketplace",
        "Designer",
        "Ushers",
        "Teams",
        "Forms",
        "Modules",
        "Connections",
        "Quotes",
      ],
    );
    const conn = nav.find((n) => n.label === "Connections");
    assert.deepEqual(conn, {
      label: "Connections",
      href: `${basePath}/settings/connections`,
      icon: "connections",
      activePrefix: `${basePath}/settings`,
    });
  });

  it("adds the account Plan item after Modules, hidden while previewing", () => {
    const access = Object.fromEntries(organizerNavGateKeys(MODULE_MANIFESTS).map((k) => [k, true]));
    const plan = {
      label: "Plan",
      path: "/plan",
      icon: "plans",
      order: 95,
      hideInPreview: true,
      show: true,
    };
    const own = buildOrganizerNav(MODULE_MANIFESTS, {
      basePath,
      access,
      previewing: false,
      extra: [plan],
    });
    const labels = own.map((n) => n.label);
    assert.equal(labels.indexOf("Plan"), labels.indexOf("Modules") + 1);
    assert.equal(own.find((n) => n.label === "Plan")?.href, `${basePath}/plan`);
    const preview = buildOrganizerNav(MODULE_MANIFESTS, {
      basePath,
      access,
      previewing: true,
      extra: [plan],
    });
    assert.ok(!preview.some((n) => n.label === "Plan"));
  });

  it("hides gated items without access, Modules while previewing, and teams on either key", () => {
    const nav = buildOrganizerNav(MODULE_MANIFESTS, {
      basePath,
      access: { teams_advanced_roles: true },
      previewing: true,
    });
    assert.deepEqual(
      nav.map((n) => n.label),
      ["Dashboard", "Teams", "Forms", "Connections"],
    );
  });
});
