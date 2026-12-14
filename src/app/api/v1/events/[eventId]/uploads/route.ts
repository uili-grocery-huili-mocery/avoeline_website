import { v1, ApiError, clientIp } from "@/src/features/mobileApi/server";
import { storeRegistrationUpload } from "@/src/features/registration/server";
import { rateLimit } from "@/src/lib/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Images/PDFs up to 5 MB after validation; refuse obviously larger bodies before reading. */
const MAX_BODY_BYTES = 6 * 1024 * 1024;

/**
 * Upload a payment screenshot or a form file for an event open for registration.
 * multipart/form-data with a `file` part. Returns `{ fileRef: "file:{id}" }`, which the
 * app then sends as `paymentProof` (or a file answer) to POST …/registrations, or to
 * POST /registrations/{id}/payment-proof. The file is tied to this account and event.
 */
export const POST = v1<{ eventId: string }>(
  async ({ req, params, user }) => {
    const declared = Number(req.headers.get("content-length") || 0);
    if (declared > MAX_BODY_BYTES) {
      throw new ApiError(413, "TOO_LARGE", "Use an image or PDF under 5 MB.");
    }
    if (!(req.headers.get("content-type") || "").includes("multipart/form-data")) {
      throw new ApiError(400, "BAD_REQUEST", "Send the file as multipart/form-data.");
    }
    const ipLimit = rateLimit(`v1-upload-ip:${clientIp(req)}`, 40, 60);
    if (!ipLimit.ok)
      throw new ApiError(429, "RATE_LIMITED", "Too many uploads. Try again shortly.");

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new ApiError(400, "BAD_REQUEST", "Send the file as multipart/form-data.");
    }
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new ApiError(400, "BAD_REQUEST", "Choose a file to upload.");
    }
    if (file.size > MAX_BODY_BYTES)
      throw new ApiError(413, "TOO_LARGE", "Use an image or PDF under 5 MB.");

    const stored = await storeRegistrationUpload({
      eventId: params.eventId,
      bytes: Buffer.from(await file.arrayBuffer()),
      fileName: file.name || "upload",
      declaredMime: file.type || "",
      uploadedBy: user.userId,
    });
    if (!stored.ok) throw new ApiError(stored.status, stored.code, stored.message);
    return { fileRef: stored.storageRef };
  },
  { name: "uploads", limit: 15 },
);
