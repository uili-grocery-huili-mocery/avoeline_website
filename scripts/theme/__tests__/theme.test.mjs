import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { contrast, hexToOklch, oklchToHex, rehue } from "../color.mjs";
import {
  applyDesign,
  buildCss,
  contrastResults,
  parseDesign,
  resolvedModes,
  resolveValue,
} from "../theme.mjs";

const tokens = JSON.parse(fs.readFileSync("src/styles/theme.tokens.json", "utf8"));

describe("theme colour maths", () => {
  it("round-trips hex through OKLCH", () => {
    for (const hex of ["#064e3b", "#ffffff", "#000000", "#1d4ed8", "#fcd34d"])
      assert.equal(oklchToHex(hexToOklch(hex)), hex);
  });

  it("computes WCAG contrast", () => {
    assert.equal(Math.round(contrast("#000000", "#ffffff")), 21);
    assert.equal(contrast("#064e3b", "#ffffff").toFixed(2), "9.72");
    assert.equal(contrast("var(--x)", "#fff"), null);
  });

  it("re-hue keeps lightness and is a no-op on the same hue", () => {
    assert.equal(rehue("#047857", { fromHue: 160, toHue: 160 }), "#047857");
    const moved = rehue("#047857", { fromHue: 160, toHue: 264, chromaScale: 1 });
    assert.ok(Math.abs(hexToOklch(moved).l - hexToOklch("#047857").l) < 0.01);
  });
});

describe("theme tokens", () => {
  it("resolve palette, alpha and inheritance", () => {
    // Read from the token file, so re-theming (npm run theme:apply) never breaks this.
    const brand900 = tokens.palette.brand["900"];
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(brand900.slice(i, i + 2), 16));
    assert.equal(resolveValue("{brand.900}", tokens), brand900);
    assert.equal(
      resolveValue("0 1px {brand.900 / 0.5}", tokens),
      `0 1px rgb(${r} ${g} ${b} / 0.5)`,
    );
    assert.throws(() => resolveValue("{brand.nope}", tokens), /Unknown theme reference/);
    const m = resolvedModes(tokens);
    assert.equal(m.dark["success-on-ink"], m.light["success-on-ink"]); // dark inherits light
    assert.equal(m.dark["mkt-max"], "80rem"); // marketing dark inherits marketing light
  });

  it("theme.css is generated from the tokens (run `npm run theme:build`)", () => {
    const norm = (s) => s.replace(/\r\n/g, "\n").trimEnd();
    assert.equal(norm(fs.readFileSync("src/styles/theme.css", "utf8")), norm(buildCss(tokens)));
  });

  it("every contrast pair passes in light and dark", () => {
    const fails = contrastResults(tokens).filter((r) => !r.ok);
    assert.deepEqual(fails, []);
  });
});

describe("applying a design", () => {
  it("reads colours from markdown lists, tables and dark-mode keys", () => {
    const pairs = parseDesign(
      [
        "# Our brand",
        "- **Primary**: `#1D4ED8`",
        "| Canvas | #f8fafc |",
        "dark canvas: #0b1020",
        "Some prose with #abcdef in it",
      ].join("\n"),
    );
    assert.deepEqual(pairs, [
      { mode: "light", key: "primary", hex: "#1d4ed8" },
      { mode: "light", key: "canvas", hex: "#f8fafc" },
      { mode: "dark", key: "canvas", hex: "#0b1020" },
    ]);
  });

  it("re-applying the current brand colour changes nothing", () => {
    const current = resolvedModes(tokens).light.primary;
    const { tokens: next } = applyDesign(tokens, [{ mode: "light", key: "primary", hex: current }]);
    assert.deepEqual(next, tokens);
  });

  it("a new brand colour becomes the primary and keeps every contrast pair passing", () => {
    for (const hex of ["#1d4ed8", "#7c3aed", "#c2410c", "#e11d48", "#0f172a", "#000000"]) {
      const { tokens: next } = applyDesign(tokens, [{ mode: "light", key: "primary", hex }]);
      assert.equal(resolvedModes(next).light.primary, hex);
      assert.deepEqual(
        contrastResults(next)
          .filter((r) => !r.ok)
          .map((r) => `${r.mode} ${r.fg}/${r.bg}`),
        [],
        hex,
      );
    }
  });

  it("applies explicit tokens and reports unknown names", () => {
    const { tokens: next, ignored } = applyDesign(tokens, [
      { mode: "dark", key: "canvas", hex: "#0b1020" },
      { mode: "light", key: "mkt-btn", hex: "#123456" },
      { mode: "light", key: "mascot", hex: "#ff00ff" },
    ]);
    assert.equal(next.product.dark.canvas, "#0b1020");
    assert.equal(next.marketing.light["mkt-btn"], "#123456");
    assert.deepEqual(ignored, ["mascot"]);
  });
});
