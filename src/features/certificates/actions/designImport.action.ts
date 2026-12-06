"use server";

import sharp from "sharp";
import { z } from "zod";
import { MEDIA_BUCKET, supabaseAdmin } from "@/data/supabase";
import { getPublicEnv } from "@/src/env";
import { assertOwnedEvent } from "@/src/features/events/ownership";
import { hasModuleAccess } from "@/src/features/permissions/permissions.service";
import { pathForUploadKind } from "@/src/features/files/uploadKinds";
import { assertMediaQuota, recordMediaUsage } from "@/src/features/media/mediaQuota.service";
import {
  buildDetectPrompt,
  DESIGN_MAX_EDGE_PX,
  DESIGN_MAX_UPLOAD_BYTES,
  DETECT_RESPONSE_SCHEMA,
  pageForImage,
  validateDetections,
  type FieldDetection,
} from "@/src/features/certificates/designImport.logic";
import type { PageSize } from "@/src/features/certificates/layout.types";
import { logger } from "@/src/lib/logger";
import { rateLimit } from "@/src/lib/rateLimit";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";

async function gate(eventId: string) {
  const event = await assertOwnedEvent(eventId);
  if (!event) return { error: "You cannot edit that event's certificate template." } as const;
  const allowed = await hasModuleAccess(event.organizerId, "certificates");
  if (!allowed) return { error: "Certificates module is not enabled for this organizer." } as const;
  return { event } as const;
}

export type ImportDesignResult =
  | {
      success: true;
      url: string;
      page: { size: PageSize; width: number; height: number };
    }
  | { success: false; error: string };

/**
 * P10 · Upload the organizer's own certificate design as the template background.
 * Stored compressed in public media (counts toward the storage quota); the template
 * only references it, and PDFs are still rendered on demand (rule 5).
 */
export async function importCertificateDesignAction(
  formData: FormData,
): Promise<ImportDesignResult> {
  try {
    const eventId = String(formData.get("eventId") || "").trim();
    const file = formData.get("file");
    if (!z.string().uuid().safeParse(eventId).success) {
      return { success: false, error: "Missing event." };
    }
    const g = await gate(eventId);
    if ("error" in g) return { success: false, error: g.error! };
    const organizerId = g.event.organizerId;

    const limited = rateLimit(`cert:design:${organizerId}`, 20, 3600);
    if (!limited.ok) {
      return { success: false, error: `Too many uploads. Try again in ${limited.retryAfterSec}s.` };
    }
    if (!file || typeof file === "string") return { success: false, error: "Choose an image." };
    const f = file as File;
    const mime = (f.type || "").toLowerCase();
    if (mime === "application/pdf" || /\.pdf$/i.test(f.name || "")) {
      return {
        success: false,
        error:
          "PDF designs aren't supported yet. Export the first page as PNG or JPG and upload that.",
      };
    }
    if (!/^image\/(png|jpe?g|webp)$/.test(mime)) {
      return { success: false, error: "Use a PNG, JPG or WebP image of your design." };
    }
    if (f.size > DESIGN_MAX_UPLOAD_BYTES) {
      return { success: false, error: "That image is too large (max 10 MB)." };
    }

    const input = Buffer.from(await f.arrayBuffer());
    let out: { data: Buffer; info: { width: number; height: number } };
    try {
      out = await sharp(input, { failOn: "none" })
        .rotate()
        .resize({
          width: DESIGN_MAX_EDGE_PX,
          height: DESIGN_MAX_EDGE_PX,
          fit: "inside",
          withoutEnlargement: true,
        })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
    } catch {
      return { success: false, error: "That file doesn't look like a readable image." };
    }
    if (Math.max(out.info.width, out.info.height) < 1000) {
      return {
        success: false,
        error: "That image is too small to print well (use at least 1200 px on the long side).",
      };
    }

    const quota = await assertMediaQuota({ organizerId, addBytes: out.data.length });
    if (!quota.ok) return { success: false, error: quota.error };

    const key = pathForUploadKind({
      kind: "certificate_asset",
      ownerId: organizerId,
      eventId,
      fileId: crypto.randomUUID(),
      safeName: "design.jpg",
    });
    const { error } = await supabaseAdmin.storage
      .from(MEDIA_BUCKET)
      .upload(key, out.data, { contentType: "image/jpeg", upsert: false });
    if (error) {
      logger.error("[certificates] design upload failed", { code: error.message });
      return { success: false, error: "Upload failed. Please try again." };
    }
    await recordMediaUsage({ organizerId, addBytes: out.data.length });
    const { data } = supabaseAdmin.storage.from(MEDIA_BUCKET).getPublicUrl(key);
    return {
      success: true,
      url: data.publicUrl,
      page: pageForImage(out.info.width, out.info.height),
    };
  } catch (err) {
    logger.error("[certificates] importDesign", {
      err: err instanceof Error ? err.message : "unknown",
    });
    return { success: false, error: "Upload failed. Please try again." };
  }
}

/** Only designs uploaded for this event in our public media bucket are sent to Gemini. */
function allowedDesignUrl(url: string, eventId: string): boolean {
  try {
    const origin = new URL(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL).origin;
    const u = new URL(url);
    return (
      u.origin === origin &&
      u.pathname.startsWith(`/storage/v1/object/public/${MEDIA_BUCKET}/certificates/${eventId}/`)
    );
  } catch {
    return false;
  }
}

/**
 * P10 · Optional "Detect fields": Gemini vision proposes boxes for name/date/event/QR…
 * The organizer confirms before anything is added. Only the design image is sent —
 * never attendee data.
 */
export const detectCertificateFieldsAction = safeAction({
  input: z.object({ eventId: z.string().uuid(), imageUrl: z.string().url() }),
  run: async (input) => {
    const g = await gate(input.eventId);
    if ("error" in g) return safeFail("FORBIDDEN", g.error!);
    const key = (process.env.GEMINI_API_KEY || "").trim();
    if (!key) {
      return safeFail("UNAVAILABLE", "Field detection isn't set up yet. Place the fields by hand.");
    }
    if (!allowedDesignUrl(input.imageUrl, input.eventId)) {
      return safeFail("VALIDATION", "Upload your design first, then detect fields.");
    }
    const limited = rateLimit(`cert:detect:${g.event.organizerId}`, 10, 3600);
    if (!limited.ok) {
      return safeFail(
        "RATE_LIMIT",
        `Detection limit reached. Try again in ${limited.retryAfterSec}s.`,
      );
    }

    const res = await fetch(input.imageUrl);
    if (!res.ok) return safeFail("NOT_FOUND", "Couldn't read the design image.");
    const small = await sharp(Buffer.from(await res.arrayBuffer()), { failOn: "none" })
      .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();

    const model = (process.env.GEMINI_MODEL || "").trim() || "gemini-2.0-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    let detections: FieldDetection[] = [];
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { inline_data: { mime_type: "image/jpeg", data: small.toString("base64") } },
                { text: buildDetectPrompt() },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: DETECT_RESPONSE_SCHEMA,
            temperature: 0.1,
          },
        }),
      });
      if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const raw = json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "{}";
      detections = validateDetections(JSON.parse(raw));
    } catch (err) {
      logger.warn("[certificates] field detection failed", {
        err: err instanceof Error ? err.message : "unknown",
      });
      return safeFail(
        "UPSTREAM",
        "Detection didn't work this time. Place the fields by hand or try again.",
      );
    }
    return safeOk({ detections });
  },
});
