import "server-only";

import sharp from "sharp";
import { getPublicEnv } from "@/src/env";
import { logger } from "@/src/lib/logger";

const MAX_BYTES = 10 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;
/** Long edge kept in the PDF; enough for print, keeps each PDF small. */
const MAX_EDGE = 2480;

function storageOrigin(): string | null {
  try {
    return new URL(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL).origin;
  } catch {
    return null;
  }
}

async function fetchBytes(url: string): Promise<Buffer | null> {
  const origin = storageOrigin();
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  // Only our own storage: organizer-typed URLs elsewhere are never fetched server-side (SSRF).
  if (!origin || parsed.origin !== origin) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(parsed, { signal: ctrl.signal });
    if (!res.ok) return null;
    const len = Number(res.headers.get("content-length") || 0);
    if (len > MAX_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > MAX_BYTES ? null : buf;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function decodeDataUri(uri: string): Buffer | null {
  const m = /^data:[^;,]+;base64,(.*)$/i.exec(uri);
  if (!m) return null;
  const buf = Buffer.from(m[1]!, "base64");
  return buf.length && buf.length <= MAX_BYTES ? buf : null;
}

/** PNG when the image has transparency (logos, signatures), JPEG otherwise. */
async function toPdfImage(bytes: Buffer): Promise<string | null> {
  try {
    const img = sharp(bytes, { failOn: "none" }).rotate();
    const meta = await img.metadata();
    const resized = img.resize({
      width: MAX_EDGE,
      height: MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    });
    if (meta.hasAlpha) {
      const out = await resized.png({ compressionLevel: 9 }).toBuffer();
      return `data:image/png;base64,${out.toString("base64")}`;
    }
    const out = await resized.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * Turns template asset URLs into PNG/JPEG data URIs pdf-lib can embed (WebP, SVG and
 * remote images are converted here). Assets that cannot be loaded are dropped.
 */
export async function toPdfSafeAssets(
  assets: Record<string, string>,
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    Object.entries(assets).map(async ([key, href]) => {
      if (!href) return;
      if (/^data:image\/(png|jpe?g);base64,/i.test(href)) {
        out[key] = href;
        return;
      }
      const bytes = href.startsWith("data:") ? decodeDataUri(href) : await fetchBytes(href);
      if (!bytes) {
        logger.warn("[certificates] asset skipped in PDF", { key });
        return;
      }
      const uri = await toPdfImage(bytes);
      if (uri) out[key] = uri;
    }),
  );
  return out;
}
