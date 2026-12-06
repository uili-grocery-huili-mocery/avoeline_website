import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultLayout } from "../layout.types";
import {
  applyImportedDesign,
  detectionsToElements,
  pageForImage,
  validateDetections,
} from "../designImport.logic";

describe("certificate design import", () => {
  it("matches A4 presets by aspect ratio", () => {
    assert.deepEqual(pageForImage(3508, 2480), { size: "A4-landscape", width: 842, height: 595 });
    assert.deepEqual(pageForImage(2480, 3508), { size: "A4-portrait", width: 595, height: 842 });
    assert.equal(pageForImage(3300, 2550).size, "Letter-landscape");
  });

  it("uses a custom page for other ratios", () => {
    const p = pageForImage(2000, 1000);
    assert.deepEqual(p, { size: "custom", width: 842, height: 421 });
    const tall = pageForImage(1000, 2000);
    assert.deepEqual(tall, { size: "custom", width: 421, height: 842 });
  });

  it("applies a design: background asset, optional clear, scaled elements", () => {
    const base = defaultLayout();
    const cleared = applyImportedDesign(
      base,
      { size: "A4-portrait", width: 595, height: 842 },
      { clearElements: true },
    );
    assert.equal(cleared.page.background.imageAsset, "background");
    assert.equal(cleared.elements.length, 0);
    assert.equal(cleared.page.width, 595);
    const kept = applyImportedDesign(
      base,
      { size: "custom", width: 421, height: 297 },
      { clearElements: false },
    );
    assert.equal(kept.elements.length, base.elements.length);
    assert.equal(kept.elements[0]!.x, Math.round(base.elements[0]!.x / 2));
  });

  it("validates model output: unknown, duplicate, tiny and out-of-range boxes", () => {
    const out = validateDetections({
      fields: [
        {
          field: "name",
          x: 200,
          y: 400,
          w: 600,
          h: 80,
          align: "center",
          color: "#1a2b3c",
          seen: "Recipient Name",
        },
        { field: "name", x: 0, y: 0, w: 100, h: 100 },
        { field: "signature", x: 0, y: 0, w: 100, h: 100 },
        { field: "date", x: 950, y: 990, w: 400, h: 400 },
        { field: "qr", x: 10, y: 10, w: 2, h: 2 },
        { field: "event", x: -50, y: 100, w: 300, h: 50, color: "red" },
      ],
    });
    assert.deepEqual(
      out.map((d) => d.field),
      ["name", "date", "event"],
    );
    assert.equal(out[0]!.color, "#1a2b3c");
    assert.equal(out[1]!.w, 50);
    assert.equal(out[1]!.h, 10);
    assert.equal(out[2]!.x, 0);
    assert.equal(out[2]!.color, undefined);
    assert.deepEqual(validateDetections(null), []);
    assert.deepEqual(validateDetections({ fields: "nope" }), []);
  });

  it("maps detections to token text and square QR elements", () => {
    const els = detectionsToElements(
      [
        { field: "name", x: 250, y: 400, w: 500, h: 80, align: "center" },
        { field: "qr", x: 850, y: 800, w: 100, h: 150 },
      ],
      { width: 842, height: 595 },
    );
    assert.equal(els[0]!.type, "text");
    assert.equal(els[0]!.content, "{{attendeeName}}");
    assert.equal(els[0]!.x, Math.round(0.25 * 842));
    assert.equal(els[1]!.type, "qr");
    assert.equal(els[1]!.w, els[1]!.h);
    assert.equal(els[1]!.content, "{{verifyUrl}}");
  });
});
