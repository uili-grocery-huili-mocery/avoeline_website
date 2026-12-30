import "server-only";

import type { PDFDocument, PDFFont, PDFPage } from "pdf-lib";
import { rgb } from "pdf-lib";
import { rasterizeCertificateText } from "./textRaster.server";

/** "#2563eb" → pdf-lib colour. */
export function hexColor(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x111111;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function canEncode(font: PDFFont, text: string): boolean {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Draw one line of text, shrinking it to fit `maxWidth`. Text the standard PDF fonts
 * cannot encode (Urdu, Arabic, Ł…) is drawn through the certificate text rasterizer,
 * the same path certificates use (doc 30 §7 F8: "including non-Latin text").
 * `y` is the baseline from the bottom of the page.
 */
export async function drawFitText(
  doc: PDFDocument,
  page: PDFPage,
  font: PDFFont,
  opts: {
    text: string;
    x: number;
    y: number;
    maxWidth: number;
    size: number;
    minSize?: number;
    color: string;
    bold?: boolean;
    align?: "left" | "center";
  },
): Promise<void> {
  const text = opts.text.replace(/\s+/g, " ").trim();
  if (!text) return;
  if (!canEncode(font, text)) {
    const shot = await rasterizeCertificateText({
      text,
      fontSize: opts.size,
      bold: Boolean(opts.bold),
      color: opts.color,
      align: opts.align === "center" ? "center" : "left",
    }).catch(() => null);
    const img = shot ? await doc.embedPng(shot.png).catch(() => null) : null;
    if (shot && img) {
      const s = Math.min(1, opts.maxWidth / shot.width);
      const w = shot.width * s;
      const h = shot.height * s;
      const x = opts.align === "center" ? opts.x + (opts.maxWidth - w) / 2 : opts.x;
      page.drawImage(img, { x, y: opts.y - h * 0.25, width: w, height: h });
      return;
    }
  }
  // Keep only what the font can draw, so a badge never fails to render.
  const safe = [...text].filter((ch) => canEncode(font, ch)).join("");
  let size = opts.size;
  const min = opts.minSize ?? Math.max(6, opts.size * 0.55);
  while (size > min && font.widthOfTextAtSize(safe, size) > opts.maxWidth) size -= 0.5;
  const width = font.widthOfTextAtSize(safe, size);
  const x = opts.align === "center" ? opts.x + Math.max(0, (opts.maxWidth - width) / 2) : opts.x;
  page.drawText(safe, { x, y: opts.y, size, font, color: hexColor(opts.color) });
}
