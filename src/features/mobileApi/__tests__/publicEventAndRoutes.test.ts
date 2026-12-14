import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { toAppPublicEvent } from "../publicEvent.logic";
import { toAppEventList } from "../eventList.logic";
import { dtoContainsForbiddenKey } from "@/src/features/events/publicEvent.logic";
import type { PublicEventDto } from "@/src/features/events";

function dto(over: Partial<PublicEventDto> = {}): PublicEventDto {
  return {
    id: "ev1",
    title: "Tech Summit",
    sharePath: "/events/ev1",
    registerState: "open",
    registerOpensAt: null,
    registration: {
      state: "open",
      opensAt: null,
      closesAt: null,
      closeInherited: false,
      message: "Closes 27 Nov",
      ctaLabel: "Register",
      canRegister: true,
      reminder: null,
    },
    ...over,
  } as unknown as PublicEventDto;
}

describe("toAppPublicEvent", () => {
  it("unavailable → notFound", () => {
    assert.deepEqual(toAppPublicEvent({ kind: "unavailable" }, "https://x.test"), {
      notFound: true,
    });
  });

  it("gated → access gated with reason only (nothing about the event body)", () => {
    const out = toAppPublicEvent(
      { kind: "gated", title: "Private", eventId: "ev1", reason: "needs_code" },
      "https://x.test",
    );
    assert.deepEqual(out, {
      access: "gated",
      reason: "needs_code",
      eventId: "ev1",
      title: "Private",
    });
  });

  it("full → drops deprecated/web-only fields and adds an absolute webUrl", () => {
    const out = toAppPublicEvent({ kind: "full", dto: dto(), preview: false }, "https://x.test/");
    assert.equal(out.notFound, undefined);
    if (out.notFound || out.access !== "open") throw new Error("expected open");
    assert.equal(out.event.webUrl, "https://x.test/events/ev1");
    assert.equal("registerState" in out.event, false);
    assert.equal("registerOpensAt" in out.event, false);
    assert.equal("sharePath" in out.event, false);
    assert.equal(out.event.registration.canRegister, true);
    assert.equal(dtoContainsForbiddenKey(out), null);
  });

  it("preview never looks registrable", () => {
    const out = toAppPublicEvent({ kind: "full", dto: dto(), preview: true }, "https://x.test");
    if (out.notFound || out.access !== "open") throw new Error("expected open");
    assert.equal(out.preview, true);
    assert.equal(out.event.registration.canRegister, false);
    assert.equal(out.event.registration.ctaLabel, null);
  });
});

/** Every v1 route goes through the v1()/v1Public() wrapper (auth, rate limit, error envelope). */
describe("api/v1 route guardrail", () => {
  const root = path.join(process.cwd(), "src/app/api/v1");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name === "route.ts") files.push(p);
    }
  };
  walk(root);

  it("finds the routes", () => {
    assert.ok(files.length >= 11, `found ${files.length}`);
  });

  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    if (rel === "version/route.ts") continue; // public, static JSON
    it(`${rel} uses the v1 wrapper`, () => {
      const src = readFileSync(file, "utf8");
      const handlers = [...src.matchAll(/export const (GET|POST|PUT|PATCH|DELETE)\s*=\s*(\w+)/g)];
      assert.ok(handlers.length > 0, "exports a handler");
      for (const [, method, wrapper] of handlers) {
        assert.ok(wrapper === "v1" || wrapper === "v1Public", `${method} uses ${wrapper}`);
      }
      assert.doesNotMatch(src, /export (async )?function (GET|POST|PUT|PATCH|DELETE)/);
    });
  }

  it("only discovery/detail routes are public (v1Public)", () => {
    const publicRoutes = files
      .filter((f) => /=\s*v1Public\b/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(root, f).replace(/\\/g, "/"));
    for (const r of publicRoutes) assert.match(r, /^public\//, r);
  });

  it("no v1 route reads the service-role client directly", () => {
    for (const file of files) {
      assert.doesNotMatch(readFileSync(file, "utf8"), /supabaseAdmin|SERVICE_ROLE/, file);
    }
  });
});

describe("toAppEventList", () => {
  const card = (id: string, featured = false) => ({
    id,
    title: id,
    shortDescription: "",
    category: "tech",
    eventType: "",
    format: "",
    startDate: "2026-12-20",
    startTime: "10:00",
    city: "Lahore",
    venueName: "",
    imageUrl: "",
    priceLabel: "Free",
    isPaid: false,
    href: `/events/${id}`,
    websiteFeatured: featured,
    availableSeats: null,
    capacityTotal: null,
  });
  const dir = {
    spotlight: card("a", true),
    events: [card("b"), card("c"), card("d")],
    facets: { cities: ["Lahore"], categories: ["tech"] },
    total: 4,
  };

  it("puts the spotlight first, pages, and makes absolute URLs", () => {
    const p1 = toAppEventList(dir, { offset: 0, limit: 2, origin: "https://x.test" });
    assert.deepEqual(
      p1.events.map((e) => e.id),
      ["a", "b"],
    );
    assert.equal(p1.events[0]!.featured, true);
    assert.equal(p1.events[0]!.webUrl, "https://x.test/events/a");
    assert.equal("href" in p1.events[0]!, false);
    assert.equal(p1.total, 4);
    assert.equal(p1.nextOffset, 2);
    const p2 = toAppEventList(dir, { offset: 2, limit: 2, origin: "https://x.test" });
    assert.deepEqual(
      p2.events.map((e) => e.id),
      ["c", "d"],
    );
    assert.equal(p2.nextOffset, null);
  });

  it("clamps limit and offset", () => {
    const big = toAppEventList(dir, { offset: -5, limit: 10_000, origin: "https://x.test" });
    assert.equal(big.events.length, 4);
    const bad = toAppEventList(dir, { offset: NaN, limit: NaN, origin: "https://x.test" });
    assert.equal(bad.events.length, 4);
  });
});
