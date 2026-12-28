import { PDFDocument, rgb, StandardFonts, type PDFImage } from "pdf-lib";
import QRCode from "qrcode";
import type {
  CertificateData,
  CertificateLayout,
  LayoutElement,
  TemplateAssets,
} from "./layout.types";
import { escapeXml, interpolateTokens, shrinkFontSize } from "./interpolate";

export type ResolvedAssets = Record<string, string>;

export type RenderResult = {
  svg: string;
  width: number;
  height: number;
};

function sortedElements(layout: CertificateLayout): LayoutElement[] {
  return [...(layout.elements ?? [])].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
}

function resolveAsset(assets: ResolvedAssets | TemplateAssets, key?: string): string {
  if (!key) return "";
  return String((assets as Record<string, string | undefined>)[key] || "");
}

/** QR modules for a payload (sync, works in browser and Node). Null when it cannot encode. */
export function qrMatrix(
  text: string,
): { size: number; dark: (r: number, c: number) => boolean } | null {
  if (!text) return null;
  try {
    const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
    const size = qr.modules.size;
    const data = qr.modules.data;
    return { size, dark: (r, c) => Boolean(data[r * size + c]) };
  } catch {
    return null;
  }
}

/** Square QR drawn inside the element box with a 1-module white margin. */
function svgQr(el: LayoutElement, payload: string, rot: string, opacity: string): string {
  const side = Math.min(el.w, el.h);
  const ox = el.x + (el.w - side) / 2;
  const oy = el.y + (el.h - side) / 2;
  const m = qrMatrix(payload);
  const bg = `<rect x="${ox}" y="${oy}" width="${side}" height="${side}" fill="#ffffff"/>`;
  if (!m) {
    return `<g${rot}${opacity}>${bg}<title>${escapeXml(payload)}</title></g>`;
  }
  const cell = side / (m.size + 2);
  const cells: string[] = [];
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (!m.dark(r, c)) continue;
      const x = +(ox + (c + 1) * cell).toFixed(2);
      const y = +(oy + (r + 1) * cell).toFixed(2);
      const s = +(cell + 0.01).toFixed(2);
      cells.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="#111111"/>`);
    }
  }
  return `<g${rot}${opacity}>${bg}${cells.join("")}<title>${escapeXml(payload)}</title></g>`;
}

function renderSvgElement(
  el: LayoutElement,
  data: CertificateData,
  assets: ResolvedAssets,
): string {
  const rot = el.rotation
    ? ` transform="rotate(${el.rotation} ${el.x + el.w / 2} ${el.y + el.h / 2})"`
    : "";
  const opacity = el.style?.opacity != null ? ` opacity="${el.style.opacity}"` : "";

  if (el.type === "text") {
    const raw = interpolateTokens(el.content || "", data);
    const base = el.style?.fontSize ?? 16;
    const fit = el.fit || "shrink";
    const size = fit === "shrink" ? shrinkFontSize(raw, el.w, base) : base;
    const align = el.style?.align || "left";
    const anchor = align === "center" ? "middle" : align === "right" ? "end" : "start";
    const tx = align === "center" ? el.x + el.w / 2 : align === "right" ? el.x + el.w : el.x;
    const ty = el.y + size;
    const weight = el.style?.fontWeight ?? 400;
    const family = el.style?.fontFamily || "Inter, system-ui, sans-serif";
    const color = el.style?.color || "#111111";
    if (fit === "wrap") {
      const words = raw.split(/\s+/);
      const lineH = (el.style?.lineHeight ?? 1.3) * size;
      const lines: string[] = [];
      let line = "";
      const maxChars = Math.max(8, Math.floor(el.w / (size * 0.5)));
      for (const w of words) {
        const next = line ? `${line} ${w}` : w;
        if (next.length > maxChars && line) {
          lines.push(line);
          line = w;
        } else line = next;
      }
      if (line) lines.push(line);
      const maxLines = Math.max(1, Math.floor(el.h / lineH));
      const shown = lines.slice(0, maxLines);
      return `<text${rot}${opacity} x="${tx}" y="${ty}" text-anchor="${anchor}" font-family="${escapeXml(family)}" font-size="${size}" font-weight="${weight}" fill="${escapeXml(color)}">${shown
        .map((ln, i) => `<tspan x="${tx}" dy="${i === 0 ? 0 : lineH}">${escapeXml(ln)}</tspan>`)
        .join("")}</text>`;
    }
    const clip =
      fit === "clip"
        ? `<clipPath id="c-${escapeXml(el.id)}"><rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}"/></clipPath>`
        : "";
    const body = `<text${rot}${opacity}${fit === "clip" ? ` clip-path="url(#c-${escapeXml(el.id)})"` : ""} x="${tx}" y="${ty}" text-anchor="${anchor}" font-family="${escapeXml(family)}" font-size="${size}" font-weight="${weight}" fill="${escapeXml(color)}">${escapeXml(raw)}</text>`;
    return clip + body;
  }

  if (el.type === "image") {
    const href = resolveAsset(assets, el.assetKey);
    if (!href) return "";
    return `<image${rot}${opacity} href="${escapeXml(href)}" x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" preserveAspectRatio="xMidYMid meet"/>`;
  }

  if (el.type === "shape") {
    const fill = el.style?.fill || "#e2e8f0";
    const stroke = el.style?.stroke || "none";
    const sw = el.style?.strokeWidth ?? 0;
    if (el.shapeKind === "ellipse") {
      return `<ellipse${rot}${opacity} cx="${el.x + el.w / 2}" cy="${el.y + el.h / 2}" rx="${el.w / 2}" ry="${el.h / 2}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
    }
    const r = el.style?.radius ?? 0;
    return `<rect${rot}${opacity} x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" rx="${r}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
  }

  if (el.type === "line") {
    const stroke = el.style?.stroke || "#111111";
    const sw = el.style?.strokeWidth ?? 2;
    return `<line${rot}${opacity} x1="${el.x}" y1="${el.y}" x2="${el.x + el.w}" y2="${el.y + el.h}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"/>`;
  }

  if (el.type === "qr") {
    const payload = interpolateTokens(el.content || "{{verifyUrl}}", data);
    return svgQr(el, payload, rot, opacity);
  }

  return "";
}

/** Pure SVG preview for web / verify / editor. */
export function renderCertificateSvg(
  layout: CertificateLayout,
  data: CertificateData,
  assets: ResolvedAssets = {},
): RenderResult {
  const w = layout.page?.width || 842;
  const h = layout.page?.height || 595;
  const bg = layout.page?.background?.color || "#ffffff";
  const bgImage = layout.page?.background?.imageAsset
    ? resolveAsset(assets, layout.page.background.imageAsset)
    : resolveAsset(assets, "background");
  const bgLayer = bgImage
    ? `<image href="${escapeXml(bgImage)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>`
    : "";
  const body = sortedElements(layout)
    .map((el) => renderSvgElement(el, data, assets))
    .join("\n");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${escapeXml(bg)}"/>${bgLayer}${body}</svg>`;
  return { svg, width: w, height: h };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!m) return { r: 0.07, g: 0.07, b: 0.07 };
  return {
    r: parseInt(m[1]!, 16) / 255,
    g: parseInt(m[2]!, 16) / 255,
    b: parseInt(m[3]!, 16) / 255,
  };
}

const PNG_URI = /^data:image\/png;base64,/i;
const JPEG_URI = /^data:image\/jpe?g;base64,/i;

/** Text the standard fonts cannot encode, drawn by the server instead (textRaster.server.ts). */
export type RasterTextRequest = {
  text: string;
  /** Point size. */
  fontSize: number;
  bold: boolean;
  color: string;
  align: "left" | "center" | "right";
  /** Set for wrapped text: the box width in points. */
  wrapWidth?: number;
};

/** PNG plus its size in points. */
export type RasterTextResult = { png: Uint8Array; width: number; height: number };

export type RenderPdfOptions = {
  rasterText?: (req: RasterTextRequest) => Promise<RasterTextResult | null>;
  /**
   * Small text in the bottom-right corner, e.g. "Made with Avoeline" on the free
   * Certificates level (doc 30 §2.2). The full level renders without it.
   */
  mark?: string;
};

/** Whether a standard (WinAnsi) font can draw this text. */
function canEncode(font: { encodeText: (t: string) => unknown }, text: string): boolean {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Keep only what WinAnsi can draw, so a certificate never fails to render. */
function winAnsiSafe(font: { encodeText: (t: string) => unknown }, text: string): string {
  if (canEncode(font, text)) return text;
  const folded = text.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  return Array.from(folded)
    .map((ch) => (canEncode(font, ch) ? ch : "?"))
    .join("");
}

/**
 * Server PDF — streamed, never stored. Uses pdf-lib standard fonts (embedded).
 * Text they cannot encode (Urdu, Arabic, Ł…) goes through `opts.rasterText`
 * when the server provides it; otherwise it is folded to safe characters.
 * Images must be PNG/JPEG data URIs (the server converts stored assets first);
 * anything else is skipped so a bad asset never breaks a certificate.
 */
export async function renderCertificatePdf(
  layout: CertificateLayout,
  data: CertificateData,
  assets: ResolvedAssets = {},
  opts: RenderPdfOptions = {},
): Promise<Uint8Array> {
  const w = layout.page?.width || 842;
  const h = layout.page?.height || 595;
  const doc = await PDFDocument.create();
  const page = doc.addPage([w, h]);
  const bg = hexToRgb(layout.page?.background?.color || "#ffffff");
  page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(bg.r, bg.g, bg.b) });

  const embedded = new Map<string, PDFImage | null>();
  const embed = async (href: string): Promise<PDFImage | null> => {
    if (!href) return null;
    if (embedded.has(href)) return embedded.get(href)!;
    let img: PDFImage | null = null;
    try {
      if (PNG_URI.test(href)) img = await doc.embedPng(href);
      else if (JPEG_URI.test(href)) img = await doc.embedJpg(href);
    } catch {
      img = null;
    }
    embedded.set(href, img);
    return img;
  };

  // Background image covers the page (centered, overflow clipped by the page box).
  const bgHref = layout.page?.background?.imageAsset
    ? resolveAsset(assets, layout.page.background.imageAsset)
    : resolveAsset(assets, "background");
  const bgImg = await embed(bgHref);
  if (bgImg) {
    const s = Math.max(w / bgImg.width, h / bgImg.height);
    const iw = bgImg.width * s;
    const ih = bgImg.height * s;
    page.drawImage(bgImg, { x: (w - iw) / 2, y: (h - ih) / 2, width: iw, height: ih });
  }

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontSerif = await doc.embedFont(StandardFonts.TimesRoman);
  const fontSerifBold = await doc.embedFont(StandardFonts.TimesRomanBold);

  const pickFont = (family?: string, weight?: number | string) => {
    const bold = Number(weight) >= 600 || weight === "bold";
    const serif = /georgia|times|serif/i.test(family || "");
    if (serif) return bold ? fontSerifBold : fontSerif;
    return bold ? fontBold : fontRegular;
  };

  for (const el of sortedElements(layout)) {
    if (el.type === "text") {
      const original = interpolateTokens(el.content || "", data);
      const base = el.style?.fontSize ?? 16;
      const fit = el.fit || "shrink";
      const font = pickFont(el.style?.fontFamily, el.style?.fontWeight);
      const align = el.style?.align || "left";

      if (!canEncode(font, original) && opts.rasterText) {
        const shot = await opts
          .rasterText({
            text: original,
            fontSize: base,
            bold: Number(el.style?.fontWeight) >= 600 || el.style?.fontWeight === "bold",
            color: el.style?.color || "#111111",
            align,
            wrapWidth: fit === "wrap" ? el.w : undefined,
          })
          .catch(() => null);
        const img = shot ? await doc.embedPng(shot.png).catch(() => null) : null;
        if (shot && img) {
          // Shrink to the box like the font path does; never enlarge.
          const s = Math.min(1, el.w / shot.width, el.h > 0 ? el.h / shot.height : 1);
          const iw = shot.width * s;
          const ih = shot.height * s;
          let ix = el.x;
          if (align === "center") ix = el.x + (el.w - iw) / 2;
          if (align === "right") ix = el.x + el.w - iw;
          page.drawImage(img, { x: Math.max(0, ix), y: h - el.y - ih, width: iw, height: ih });
          continue;
        }
      }

      const raw = winAnsiSafe(font, original);
      const size = fit === "shrink" ? shrinkFontSize(raw, el.w, base) : base;
      const color = hexToRgb(el.style?.color || "#111111");
      // PDF y is bottom-up
      const textWidth = font.widthOfTextAtSize(raw, size);
      let x = el.x;
      if (align === "center") x = el.x + (el.w - textWidth) / 2;
      if (align === "right") x = el.x + el.w - textWidth;
      if (fit === "wrap") {
        const words = raw.split(/\s+/);
        const lineH = (el.style?.lineHeight ?? 1.3) * size;
        let line = "";
        let row = 0;
        const maxRows = Math.max(1, Math.floor(el.h / lineH));
        const flush = (ln: string) => {
          if (row >= maxRows) return;
          const tw = font.widthOfTextAtSize(ln, size);
          let lx = el.x;
          if (align === "center") lx = el.x + (el.w - tw) / 2;
          if (align === "right") lx = el.x + el.w - tw;
          const y = h - el.y - size - row * lineH;
          page.drawText(ln, { x: lx, y, size, font, color: rgb(color.r, color.g, color.b) });
          row += 1;
        };
        for (const word of words) {
          const next = line ? `${line} ${word}` : word;
          if (font.widthOfTextAtSize(next, size) > el.w && line) {
            flush(line);
            line = word;
          } else line = next;
        }
        if (line) flush(line);
      } else {
        const y = h - el.y - size;
        page.drawText(raw.slice(0, 500), {
          x: Math.max(0, x),
          y: Math.max(0, y),
          size,
          font,
          color: rgb(color.r, color.g, color.b),
          maxWidth: fit === "clip" ? el.w : undefined,
        });
      }
    } else if (el.type === "shape" || el.type === "line") {
      const stroke = hexToRgb(el.style?.stroke || "#111111");
      const fill = hexToRgb(el.style?.fill || "#e2e8f0");
      if (el.type === "line") {
        page.drawLine({
          start: { x: el.x, y: h - el.y },
          end: { x: el.x + el.w, y: h - (el.y + el.h) },
          thickness: el.style?.strokeWidth ?? 2,
          color: rgb(stroke.r, stroke.g, stroke.b),
        });
      } else {
        page.drawRectangle({
          x: el.x,
          y: h - el.y - el.h,
          width: el.w,
          height: el.h,
          color: rgb(fill.r, fill.g, fill.b),
          borderColor: rgb(stroke.r, stroke.g, stroke.b),
          borderWidth: el.style?.strokeWidth ?? 0,
        });
      }
    } else if (el.type === "image") {
      const img = await embed(resolveAsset(assets, el.assetKey));
      if (img) {
        // "meet": fit inside the box, centered.
        const s = Math.min(el.w / img.width, el.h / img.height);
        const iw = img.width * s;
        const ih = img.height * s;
        page.drawImage(img, {
          x: el.x + (el.w - iw) / 2,
          y: h - el.y - el.h + (el.h - ih) / 2,
          width: iw,
          height: ih,
          opacity: el.style?.opacity ?? 1,
        });
      }
    } else if (el.type === "qr") {
      const side = Math.min(el.w, el.h);
      const ox = el.x + (el.w - side) / 2;
      const oyTop = el.y + (el.h - side) / 2;
      page.drawRectangle({
        x: ox,
        y: h - oyTop - side,
        width: side,
        height: side,
        color: rgb(1, 1, 1),
      });
      const m = qrMatrix(interpolateTokens(el.content || "{{verifyUrl}}", data));
      if (m) {
        const cell = side / (m.size + 2);
        for (let r = 0; r < m.size; r++) {
          for (let c = 0; c < m.size; c++) {
            if (!m.dark(r, c)) continue;
            page.drawRectangle({
              x: ox + (c + 1) * cell,
              y: h - (oyTop + (r + 2) * cell),
              width: cell + 0.01,
              height: cell + 0.01,
              color: rgb(0.07, 0.07, 0.07),
            });
          }
        }
      }
    }
  }

  if (opts.mark) {
    const size = Math.max(7, Math.round(Math.min(w, h) / 70));
    const text = winAnsiSafe(fontRegular, opts.mark);
    const width = fontRegular.widthOfTextAtSize(text, size);
    page.drawText(text, {
      x: w - width - size * 1.5,
      y: size * 1.2,
      size,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.45),
      opacity: 0.8,
    });
  }

  return doc.save();
}

/** Unified entry used by preview + PDF paths. */
export function renderCertificate(
  layout: CertificateLayout,
  data: CertificateData,
  assets: ResolvedAssets = {},
): RenderResult {
  return renderCertificateSvg(layout, data, assets);
}
