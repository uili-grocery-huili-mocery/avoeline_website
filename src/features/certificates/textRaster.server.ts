import "server-only";

import path from "node:path";
import { existsSync } from "node:fs";
import type { RasterTextRequest, RasterTextResult } from "./renderCertificate";

/**
 * Text that pdf-lib's standard fonts cannot draw (Urdu, Arabic, Ł, Đ, Cyrillic…)
 * is rendered by sharp's Pango/HarfBuzz engine with bundled Noto fonts (OFL,
 * assets/fonts/OFL.txt) and placed in the PDF as a high-resolution PNG. Pango
 * does the joining and right-to-left order Urdu needs, which pdf-lib cannot.
 *
 * Fonts are passed by file so the server does not depend on system fonts.
 */

const SCALE = 4; // 288 dpi — crisp when printed
const FONT_DIR = path.join(process.cwd(), "assets", "fonts");

const FONTS = {
  sans: { family: "Noto Sans", regular: "NotoSans-Regular.ttf", bold: "NotoSans-Bold.ttf" },
  naskh: {
    family: "Noto Naskh Arabic",
    regular: "NotoNaskhArabic-Regular.ttf",
    bold: "NotoNaskhArabic-Bold.ttf",
  },
} as const;

const ARABIC_SCRIPT = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;

function fontFile(name: string): string | null {
  const p = path.join(FONT_DIR, name);
  return existsSync(p) ? p : null;
}

function escapeMarkup(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function safeColor(hex: string | undefined): string {
  return /^#[0-9a-f]{6}$/i.test(String(hex || "")) ? String(hex) : "#111111";
}

let warmed: Promise<void> | null = null;

/**
 * libvips registers each `fontfile` with fontconfig for the process, so loading
 * every bundled face once lets Pango fall back between them per glyph (a name
 * mixing Latin and Urdu draws both).
 */
async function warmFonts(sharp: (typeof import("sharp"))["default"]): Promise<void> {
  if (!warmed) {
    warmed = (async () => {
      for (const set of Object.values(FONTS)) {
        for (const file of [set.regular, set.bold]) {
          const p = fontFile(file);
          if (!p) continue;
          await sharp({ text: { text: ".", fontfile: p, font: set.family, rgba: true } })
            .png()
            .toBuffer()
            .catch(() => undefined);
        }
      }
    })();
  }
  return warmed;
}

export async function rasterizeCertificateText(
  req: RasterTextRequest,
): Promise<RasterTextResult | null> {
  const text = req.text.trim();
  if (!text) return null;
  const sharp = (await import("sharp")).default;
  await warmFonts(sharp);

  const set = ARABIC_SCRIPT.test(text) ? FONTS.naskh : FONTS.sans;
  const other = set === FONTS.naskh ? FONTS.sans : FONTS.naskh;
  const file = fontFile(req.bold ? set.bold : set.regular) || fontFile(set.regular);
  const weight = req.bold ? " Bold" : "";
  const size = Math.max(4, Math.min(200, req.fontSize));
  const align = req.align === "center" ? "centre" : req.align === "right" ? "right" : "left";

  try {
    const { data, info } = await sharp({
      text: {
        text: `<span foreground="${safeColor(req.color)}">${escapeMarkup(text.slice(0, 500))}</span>`,
        font: `${set.family},${other.family}${weight} ${size}`,
        ...(file ? { fontfile: file } : {}),
        rgba: true,
        dpi: 72 * SCALE,
        align,
        ...(req.wrapWidth
          ? { width: Math.round(req.wrapWidth * SCALE), wrap: "word" as const }
          : {}),
      },
    })
      .png()
      .toBuffer({ resolveWithObject: true });
    return {
      png: new Uint8Array(data),
      width: info.width / SCALE,
      height: info.height / SCALE,
    };
  } catch {
    return null;
  }
}
