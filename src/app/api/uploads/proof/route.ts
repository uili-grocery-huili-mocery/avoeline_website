import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/src/lib/rateLimit";
import { logger } from "@/src/lib/logger";
import { storeRegistrationUpload } from "@/src/features/registration/server";
import { mapProofUploadClientError, UPLOAD_FILE_HELP } from "@/src/features/registration";

export const runtime = "nodejs";
export const maxDuration = 60;

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "anon"
  );
}

/**
 * Public payment/proof upload → FileStore (Drive first, fallback).
 * Returns `{ fileId }` only — no Drive URLs or tokens.
 * Attendee-facing errors are plain language (never raw Drive/Zod).
 */
export async function POST(req: NextRequest) {
  let eventId = "";
  let fileName = "proof";
  let declaredMime = "";
  let bytes: Buffer | null = null;

  const contentType = req.headers.get("content-type") || "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      eventId = String(form.get("eventId") || "").trim();
      const file = form.get("file");
      if (file instanceof File) {
        fileName = file.name || "proof";
        declaredMime = file.type || "";
        bytes = Buffer.from(await file.arrayBuffer());
      }
    } else {
      const body = (await req.json()) as {
        eventId?: string;
        fileName?: string;
        contentType?: string;
        contentBase64?: string;
      };
      eventId = String(body.eventId || "").trim();
      fileName = String(body.fileName || "proof").slice(0, 200);
      declaredMime = String(body.contentType || "");
      if (body.contentBase64) {
        bytes = Buffer.from(body.contentBase64, "base64");
      }
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: UPLOAD_FILE_HELP, code: "INVALID_BODY" },
      { status: 400 },
    );
  }

  if (!bytes) {
    return NextResponse.json(
      { ok: false, error: UPLOAD_FILE_HELP, code: "MISSING_FILE" },
      { status: 400 },
    );
  }

  // Rate limit before any database or storage work.
  const ip = clientIp(req);
  const limited = rateLimit(`uploads-proof:${eventId}:${ip}`, 15, 60);
  if (!limited.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: mapProofUploadClientError("Too many uploads.", 429),
        code: "RATE_LIMIT",
        retryAfterSec: limited.retryAfterSec,
      },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  const stored = await storeRegistrationUpload({ eventId, bytes, fileName, declaredMime });
  if (!stored.ok) {
    if (stored.code === "UPLOAD_FAILED") {
      logger.warn("[uploads/proof] store failed", { eventId });
    }
    return NextResponse.json(
      { ok: false, error: stored.message, code: stored.code },
      { status: stored.status },
    );
  }
  return NextResponse.json({ ok: true, fileId: stored.fileId });
}
