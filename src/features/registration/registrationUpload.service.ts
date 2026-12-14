import "server-only";

import { logger } from "@/src/lib/logger";
import { fileStore } from "@/src/features/files/server";
import { validateAndNormalizeProof } from "@/src/features/files";
import { assertPublicRegistrationEvent } from "./publicRegistrationEligibility";
import { mapProofUploadClientError, UPLOAD_FILE_HELP } from "./registrationErrors";
import { isOwnRegistrationUpload } from "./registrationUpload.logic";

export type RegistrationUploadResult =
  | { ok: true; fileId: string; storageRef: string }
  | { ok: false; status: number; code: string; message: string };

/**
 * Store a registration file (payment screenshot or a form "file" answer) for an event
 * that is open for registration. Validates and normalizes the bytes (type sniffing,
 * size, EXIF strip), stores them in the organizer's tenant storage (counted against
 * their quota) and returns a `file:{id}` storage ref. Shared by `POST /api/uploads/proof`
 * (website) and `POST /api/v1/events/{id}/uploads` (mobile).
 *
 * `uploadedBy` (signed-in uploads) is recorded so the registration step can check the
 * file was uploaded by the same person, for the same event.
 */
export async function storeRegistrationUpload(input: {
  eventId: string;
  bytes: Buffer;
  fileName: string;
  declaredMime: string;
  uploadedBy?: string | null;
}): Promise<RegistrationUploadResult> {
  const gate = await assertPublicRegistrationEvent(input.eventId);
  if (!gate.ok) {
    return { ok: false, status: gate.status, code: gate.code, message: gate.message };
  }

  const normalized = await validateAndNormalizeProof({
    bytes: input.bytes,
    fileName: input.fileName,
    declaredMime: input.declaredMime,
  });
  if (!normalized.ok) {
    return {
      ok: false,
      status: 400,
      code: normalized.code,
      message: mapProofUploadClientError(normalized.error),
    };
  }

  try {
    const put = await fileStore.put({
      name: normalized.name,
      mime: normalized.mime,
      bytes: normalized.bytes,
      checksum: normalized.checksum,
      category: "payment_proof",
      entityType: "event",
      entityId: input.eventId,
      organizerId: gate.event.organizerId,
      eventId: input.eventId,
      folderKind: "payment_proofs",
      allowFallback: true,
      linkLibrary: false,
      extra: input.uploadedBy ? { uploadedBy: input.uploadedBy } : undefined,
    });
    return { ok: true, fileId: put.fileId, storageRef: put.storageRef };
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 413) {
      return {
        ok: false,
        status: 413,
        code: "QUOTA",
        message: "The organizer's storage is full. Please contact them.",
      };
    }
    logger.error("[storeRegistrationUpload]", {
      err: err instanceof Error ? err.message : "unknown",
    });
    return { ok: false, status: 502, code: "UPLOAD_FAILED", message: UPLOAD_FILE_HELP };
  }
}

/**
 * Is `ref` a registration upload for this event made by this user? Unlike the web's
 * `registrationUploadExists` (which accepts any `file:` ref), this loads the stored file
 * and checks event, category and uploader, so one person's upload can't be attached to
 * another registration.
 */
export async function verifyOwnRegistrationUpload(
  ref: string,
  eventId: string,
  userId: string,
): Promise<boolean> {
  const { fileIdFromStorageRef } = await import("@/src/features/files");
  const fileId = fileIdFromStorageRef(ref);
  if (!fileId) return false;
  const row = await fileStore.get(fileId).catch(() => null);
  return isOwnRegistrationUpload(row, eventId, userId);
}
