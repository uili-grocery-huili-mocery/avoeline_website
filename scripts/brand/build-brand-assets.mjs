#!/usr/bin/env node
/**
 * Builds the favicon, app icons and the default link-preview (Open Graph) image from
 * the Avoeline mark (public/brand/avoeline-mark.png) and the theme tokens.
 *
 *   node scripts/brand/build-brand-assets.mjs
 *
 * Writes (all committed; rerun after the logo or brand colours change):
 *   src/app/favicon.ico        32×32 + 16×16 (PNG-in-ICO)
 *   src/app/icon.png           512×512  (Next adds <link rel="icon">)
 *   src/app/apple-icon.png     180×180  (iOS home screen)
 *   public/brand/og-default.png 1200×630 (WhatsApp / LinkedIn / X / Slack previews)
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(
  path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")),
  "../..",
);
const p = (...s) => path.join(root, ...s);

const tokens = JSON.parse(await readFile(p("src/styles/theme.tokens.json"), "utf8"));
const brand = tokens.palette.brand["600"];
const ink = tokens.palette.tint.ink;
const inkSoft = tokens.palette.tint["ink-soft"];
const canvas = tokens.palette.tint.canvas;
const paper = "#ffffff";

const markSrc = await readFile(p("public/brand/avoeline-mark.png"));
// Trim the transparent margin so the mark fills the icon evenly.
const mark = await sharp(markSrc).trim().png().toBuffer();

/** Mark centred on a rounded white square (visible on light and dark browser tabs). */
async function squareIcon(size, { radius = 0.22, pad = 0.16 } = {}) {
  const r = Math.round(size * radius);
  const bg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" ry="${r}" fill="${paper}"/></svg>`,
  );
  const inner = Math.round(size * (1 - pad * 2));
  const m = await sharp(mark)
    .resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  return sharp(bg)
    .composite([{ input: m, gravity: "center" }])
    .png()
    .toBuffer();
}

/** ICO container holding PNG images (supported by every current browser). */
function pngIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + 16 * images.length;
  for (const { size, buf } of images) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); // planes
    e.writeUInt16LE(32, 6); // bpp
    e.writeUInt32LE(buf.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += buf.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.buf)]);
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

async function ogImage() {
  const W = 1200;
  const H = 630;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="${canvas}"/>
  <rect x="0" y="${H - 14}" width="${W}" height="14" fill="${brand}"/>
  <rect x="80" y="165" width="300" height="300" rx="56" fill="${paper}"/>
  <text x="440" y="285" font-family="Segoe UI, Inter, Helvetica, Arial, sans-serif" font-size="96" font-weight="700" fill="${ink}">Avoeline</text>
  <text x="444" y="355" font-family="Segoe UI, Inter, Helvetica, Arial, sans-serif" font-size="38" fill="${inkSoft}">${esc("Run every event from one place")}</text>
  <text x="444" y="420" font-family="Segoe UI, Inter, Helvetica, Arial, sans-serif" font-size="28" fill="${brand}">${esc("Registration · QR check-in · Certificates")}</text>
</svg>`;
  const m = await sharp(mark)
    .resize(220, 220, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  return sharp(Buffer.from(svg))
    .composite([{ input: m, left: 120, top: 205 }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

const ico = pngIco([
  { size: 32, buf: await squareIcon(32, { pad: 0.1 }) },
  { size: 16, buf: await squareIcon(16, { pad: 0.08 }) },
]);
await writeFile(p("src/app/favicon.ico"), ico);
await writeFile(p("src/app/icon.png"), await squareIcon(512));
await writeFile(p("src/app/apple-icon.png"), await squareIcon(180, { radius: 0 }));
await writeFile(p("public/brand/og-default.png"), await ogImage());
console.log(
  "brand assets written: favicon.ico, icon.png, apple-icon.png, public/brand/og-default.png",
);
