/**
 * P10 · Import an organizer's own certificate design (plan §10.2). Pure helpers:
 * page sizing for an uploaded image and mapping AI-detected boxes to layout elements.
 */
import {
  PAGE_PRESETS,
  type CertificateLayout,
  type LayoutElement,
  type PageSize,
} from "./layout.types";

export const DETECTABLE_FIELDS = [
  "name",
  "event",
  "date",
  "role",
  "competition",
  "team",
  "rank",
  "certificate_number",
  "verify_code",
  "issuer_name",
  "issuer_title",
  "qr",
] as const;
export type DetectableField = (typeof DETECTABLE_FIELDS)[number];

export const FIELD_LABELS: Record<DetectableField, string> = {
  name: "Recipient name",
  event: "Event title",
  date: "Event date",
  role: "Role / award",
  competition: "Competition",
  team: "Team name",
  rank: "Rank",
  certificate_number: "Certificate number",
  verify_code: "Verification code",
  issuer_name: "Issuer name",
  issuer_title: "Issuer title",
  qr: "Verification QR",
};

const FIELD_TOKENS: Record<Exclude<DetectableField, "qr">, string> = {
  name: "{{attendeeName}}",
  event: "{{eventTitle}}",
  date: "{{eventDate}}",
  role: "{{role}}",
  competition: "{{competitionName}}",
  team: "{{teamName}}",
  rank: "{{rank}}",
  certificate_number: "{{certificateNumber}}",
  verify_code: "{{verifyCode}}",
  issuer_name: "{{issuerName}}",
  issuer_title: "{{issuerTitle}}",
};

/** Long-edge pixels kept for an imported background (~A4 at 300 dpi). */
export const DESIGN_MAX_EDGE_PX = 2480;
export const DESIGN_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Picks the page for an image: a preset when the aspect ratio is within 3%,
 * otherwise a custom page whose long edge is 842pt (A4) with the image's ratio.
 */
export function pageForImage(
  widthPx: number,
  heightPx: number,
): {
  size: PageSize;
  width: number;
  height: number;
} {
  const w = Math.max(1, widthPx);
  const h = Math.max(1, heightPx);
  const ratio = w / h;
  const presets: PageSize[] = ["A4-landscape", "A4-portrait", "Letter-landscape"];
  for (const size of presets) {
    const p = PAGE_PRESETS[size];
    if (Math.abs(ratio - p.width / p.height) / (p.width / p.height) <= 0.03) {
      return { size, width: p.width, height: p.height };
    }
  }
  const LONG = 842;
  return ratio >= 1
    ? { size: "custom", width: LONG, height: Math.round(LONG / ratio) }
    : { size: "custom", width: Math.round(LONG * ratio), height: LONG };
}

/** Applies an imported background to a layout; optionally clears existing elements. */
export function applyImportedDesign(
  layout: CertificateLayout,
  page: { size: PageSize; width: number; height: number },
  opts: { clearElements: boolean },
): CertificateLayout {
  const sx = page.width / (layout.page?.width || page.width);
  const sy = page.height / (layout.page?.height || page.height);
  const elements = opts.clearElements
    ? []
    : (layout.elements ?? []).map((e) => ({
        ...e,
        x: Math.round(e.x * sx),
        y: Math.round(e.y * sy),
        w: Math.round(e.w * sx),
        h: Math.round(e.h * sy),
      }));
  return {
    ...layout,
    page: {
      ...layout.page,
      size: page.size,
      width: page.width,
      height: page.height,
      background: { color: layout.page?.background?.color || "#ffffff", imageAsset: "background" },
    },
    elements,
  };
}

export type FieldDetection = {
  field: DetectableField;
  /** Box in 0–1000 units of the image width/height (top-left origin). */
  x: number;
  y: number;
  w: number;
  h: number;
  align?: "left" | "center" | "right";
  /** Hex text color seen in the design, if any. */
  color?: string;
  /** Short text the model saw in that spot (for the organizer to confirm). */
  seen?: string;
};

/** Gemini responseSchema (OpenAPI subset). */
export const DETECT_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    fields: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          field: { type: "STRING", enum: [...DETECTABLE_FIELDS] },
          x: { type: "NUMBER" },
          y: { type: "NUMBER" },
          w: { type: "NUMBER" },
          h: { type: "NUMBER" },
          align: { type: "STRING", enum: ["left", "center", "right"] },
          color: { type: "STRING" },
          seen: { type: "STRING" },
        },
        required: ["field", "x", "y", "w", "h"],
      },
    },
  },
  required: ["fields"],
} as const;

export function buildDetectPrompt(): string {
  return [
    "This image is a certificate design. Find the places where per-recipient details go:",
    "placeholder text such as 'Name', 'Recipient Name', '{{name}}', '[Name]', 'Date', 'Event',",
    "'Certificate No.', blank lines above a label, or an empty square meant for a QR code.",
    `Use only these field keys: ${DETECTABLE_FIELDS.join(", ")}.`,
    "For each, return the box where the value should be written, in units of 0-1000 of the",
    "image width (x, w) and height (y, h), origin top-left. Include the text alignment, the",
    "text color as #rrggbb if visible, and the placeholder text you saw (max 40 chars).",
    "Do not return decorative or fixed text (titles like 'Certificate of Achievement',",
    "signatures, logos). Return each field key at most once. If none, return an empty list.",
  ].join(" ");
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Validates/clamps model output; drops unknown fields and duplicates (first wins). */
export function validateDetections(raw: unknown): FieldDetection[] {
  const list =
    raw && typeof raw === "object" && Array.isArray((raw as { fields?: unknown }).fields)
      ? (raw as { fields: unknown[] }).fields
      : [];
  const out: FieldDetection[] = [];
  const seen = new Set<string>();
  const clamp = (n: unknown) => Math.min(1000, Math.max(0, Number(n) || 0));
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const field = String(o.field || "") as DetectableField;
    if (!(DETECTABLE_FIELDS as readonly string[]).includes(field) || seen.has(field)) continue;
    const x = clamp(o.x);
    const y = clamp(o.y);
    const w = Math.min(clamp(o.w), 1000 - x);
    const h = Math.min(clamp(o.h), 1000 - y);
    if (w < 5 || h < 5) continue;
    seen.add(field);
    const align =
      o.align === "left" || o.align === "right" || o.align === "center" ? o.align : undefined;
    const color = typeof o.color === "string" && HEX.test(o.color) ? o.color : undefined;
    const seenText = typeof o.seen === "string" ? o.seen.slice(0, 40) : undefined;
    out.push({ field, x, y, w, h, align, color, seen: seenText });
  }
  return out.slice(0, DETECTABLE_FIELDS.length);
}

/** Converts confirmed detections into layout elements on a page of the given size. */
export function detectionsToElements(
  detections: FieldDetection[],
  page: { width: number; height: number },
  startZ = 10,
): LayoutElement[] {
  return detections.map((d, i) => {
    const x = Math.round((d.x / 1000) * page.width);
    const y = Math.round((d.y / 1000) * page.height);
    const w = Math.max(8, Math.round((d.w / 1000) * page.width));
    const h = Math.max(8, Math.round((d.h / 1000) * page.height));
    const id = `${d.field}-${i + 1}`;
    if (d.field === "qr") {
      const side = Math.min(w, h);
      return { id, type: "qr", x, y, w: side, h: side, z: startZ + i, content: "{{verifyUrl}}" };
    }
    const fontSize = Math.max(8, Math.min(72, Math.round(h * 0.75)));
    return {
      id,
      type: "text",
      x,
      y,
      w,
      h,
      z: startZ + i,
      fit: "shrink",
      content: FIELD_TOKENS[d.field],
      style: {
        fontFamily: d.field === "name" ? "Georgia" : "Inter",
        fontSize,
        fontWeight: d.field === "name" ? 700 : 400,
        color: d.color || "#111111",
        align: d.align || "center",
      },
    };
  });
}
