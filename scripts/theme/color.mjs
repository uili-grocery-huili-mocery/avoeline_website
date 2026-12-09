/**
 * Small colour toolkit for the theme scripts (no dependencies).
 * hex ↔ OKLCH (for re-hueing a palette to a new brand colour) and WCAG contrast.
 */

export function parseHex(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

export function toHex([r, g, b]) {
  const c = (v) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** WCAG relative luminance of a hex colour. */
export function luminance(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio (1–21), or null when either colour is not a hex. */
export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  if (la == null || lb == null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function hexToOklch(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return { l: L, c: C, h: H };
}

function oklchToLinear({ l: L, c: C, h: H }) {
  const A = C * Math.cos((H * Math.PI) / 180);
  const B = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** OKLCH → hex, reducing chroma until the colour fits sRGB (keeps lightness and hue). */
export function oklchToHex({ l, c, h }) {
  let lo = 0;
  let hi = c;
  const inGamut = (cc) => oklchToLinear({ l, c: cc, h }).every((v) => v >= -1e-4 && v <= 1 + 1e-4);
  if (inGamut(c)) return toHex(oklchToLinear({ l, c, h }).map(fromLinear));
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(mid)) lo = mid;
    else hi = mid;
  }
  return toHex(oklchToLinear({ l, c: lo, h }).map(fromLinear));
}

/**
 * Move a palette colour from one brand hue to another.
 *
 * - Lightness stays, so contrast with the neutrals it sits on stays close.
 * - The colour keeps its offset from the old brand hue (a teal next to an emerald
 *   stays slightly cooler than the new brand), clamped to ±`maxOffset` degrees so a
 *   small offset cannot swing into a different colour family on a new hue.
 * - Chroma is multiplied by `chromaScale`; when that boosts it, it is capped at
 *   `maxChroma` so mid-tones do not turn neon.
 * - Same hue and scale 1 returns the colour unchanged (re-applying a brand is a no-op).
 */
export function rehue(
  hex,
  { fromHue, toHue, chromaScale = 1, maxChroma = Infinity, maxOffset = 10 },
) {
  const o = hexToOklch(hex);
  if (!o) return hex;
  if (fromHue === toHue && chromaScale === 1) return hex.toLowerCase();
  const offset = ((o.h - fromHue + 540) % 360) - 180;
  const h = (toHue + Math.max(-maxOffset, Math.min(maxOffset, offset)) + 360) % 360;
  const c = chromaScale > 1 ? Math.min(o.c * chromaScale, maxChroma) : o.c * chromaScale;
  return oklchToHex({ l: o.l, c, h });
}
