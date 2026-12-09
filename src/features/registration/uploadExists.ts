import "server-only";

import { PAYMENT_SCREENSHOTS_BUCKET, supabaseAdmin } from "@/data/supabase";

/**
 * Does an uploaded registration proof exist? Server-only (QA 2026-12-09): it used to live in a
 * "use server" file, which made it a public action anyone could call to probe storage paths.
 */
export async function registrationUploadExists(path: string): Promise<boolean> {
  if (!path) return false;
  // O1 FileStore / legacy Drive refs.
  if (path.startsWith("file:") && path.length > 10) return true;
  if (path.startsWith("/api/files/") && path.length > 12) return true;
  if (path.startsWith("drive:") && path.length > 10) return true;
  if (path.includes("drive.google.com/") && path.length > 20) return true;
  // Legacy Supabase payment-screenshots path.
  if (!path.startsWith("registration/")) return false;
  const { data, error } = await supabaseAdmin.storage
    .from(PAYMENT_SCREENSHOTS_BUCKET)
    .createSignedUrl(path, 30);
  return !error && !!data?.signedUrl;
}
