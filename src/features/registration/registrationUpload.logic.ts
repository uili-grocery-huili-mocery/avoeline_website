/** Pure checks for registration uploads (unit-tested; no server-only imports). */

export type UploadRowLike = {
  eventId: string | null;
  category: string;
  entityType: string;
  extra: Record<string, unknown> | null;
} | null;

/** The stored file belongs to this event's registration uploads and was uploaded by `userId`. */
export function isOwnRegistrationUpload(
  row: UploadRowLike,
  eventId: string,
  userId: string,
): boolean {
  if (!row || !eventId || !userId) return false;
  if (row.eventId !== eventId) return false;
  if (row.category !== "payment_proof" || row.entityType !== "event") return false;
  const uploadedBy = row.extra && typeof row.extra === "object" ? row.extra.uploadedBy : null;
  return typeof uploadedBy === "string" && uploadedBy === userId;
}
