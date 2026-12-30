import "server-only";

import { randomUUID } from "crypto";
import { PAYMENT_SCREENSHOTS_BUCKET, supabaseAdmin } from "@/data/supabase";
import { sniffMime } from "@/src/features/files";
import { logger } from "@/src/lib/logger";

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Store a payment screenshot in the private payment bucket under `{folder}/{actorId}/`.
 * The real type is read from the bytes, not the file name. No file → `{ path: null }`.
 */
export async function storePaymentScreenshot(
  file: unknown,
  actorId: string,
  folder: string,
): Promise<{ path: string | null } | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return { path: null };
  if (file.size > MAX_BYTES) return { error: "File must be 8MB or smaller." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(bytes);
  if (!mime || !EXT_BY_MIME[mime]) return { error: "Upload a JPEG, PNG, WebP, or PDF only." };
  const path = `${folder}/${actorId}/${randomUUID()}.${EXT_BY_MIME[mime]}`;
  const { error } = await supabaseAdmin.storage
    .from(PAYMENT_SCREENSHOTS_BUCKET)
    .upload(path, bytes, { contentType: mime, upsert: false });
  if (error) {
    logger.error("[paymentScreenshot] upload", { folder, err: error.message });
    return { error: "Could not upload the screenshot." };
  }
  return { path };
}
