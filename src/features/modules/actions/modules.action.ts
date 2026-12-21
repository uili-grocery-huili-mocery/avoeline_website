"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { PAYMENT_SCREENSHOTS_BUCKET, supabaseAdmin } from "@/data/supabase";
import { AuthService } from "@/src/features/auth/server";
import { fail, ok } from "@/src/lib/action";
import { finishForm } from "@/src/lib/formRedirect";
import { logger } from "@/src/lib/logger";
import { rateLimit } from "@/src/lib/rateLimit";
import {
  removeModule,
  requestModuleBundle,
  requestModuleInstall,
} from "@/src/features/modules/tenantModules.service";
import { resolveModuleTenant } from "@/src/features/modules/moduleTenant.server";

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};
const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const MAX_BYTES = 8 * 1024 * 1024;

function uploadMime(file: File): string | null {
  const declared = (file.type || "").toLowerCase().trim();
  if (EXT_BY_MIME[declared]) return declared;
  const ext = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return MIME_BY_EXT[ext] ?? null;
}

/**
 * The organizer/vendor themself, or (S4) a club president / department admin
 * acting for their org — the form's hidden "tenant" field says which.
 */
async function currentTenant(formData: FormData) {
  const user = await AuthService.getCurrentUser();
  return resolveModuleTenant(user, String(formData.get("tenant") ?? "user"));
}

export async function installModuleAction(formData: FormData): Promise<void> {
  const scope = await currentTenant(formData);
  if (!scope) finishForm(formData, "/auth/signin", fail("You can't manage modules here."));
  const { tenant, path: back } = scope!;
  const actorId = tenant.kind === "user" ? tenant.userId : tenant.actorId;

  const limited = rateLimit(`modules:install:${actorId}`, 10, 600);
  if (!limited.ok) finishForm(formData, back, fail("Too many attempts. Try again shortly."));

  const moduleKey = String(formData.get("moduleKey") ?? "").trim();
  const period = String(formData.get("period") ?? "month") === "year" ? "year" : "month";
  if (!moduleKey) finishForm(formData, back, fail("Choose a module."));

  let screenshotPath: string | null = null;
  const file = formData.get("screenshot");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) finishForm(formData, back, fail("File must be 8MB or smaller."));
    const mime = uploadMime(file);
    if (!mime) finishForm(formData, back, fail("Upload a JPEG, PNG, WebP, or PDF only."));
    const path = `modules/${actorId}/${randomUUID()}.${EXT_BY_MIME[mime!]}`;
    const { error } = await supabaseAdmin.storage
      .from(PAYMENT_SCREENSHOTS_BUCKET)
      .upload(path, file, { contentType: mime!, upsert: false });
    if (error) {
      logger.error("[installModuleAction] upload", { err: error.message });
      finishForm(formData, back, fail("Could not upload the screenshot."));
    }
    screenshotPath = path;
  }

  const result = await requestModuleInstall({
    tenant,
    moduleKey,
    period,
    screenshotPath,
  });
  revalidatePath(back);
  finishForm(
    formData,
    back,
    result.ok ? ok() : fail(result.error),
    result.ok ? result.message : undefined,
  );
}

/** Store a payment screenshot; returns the storage path or an error. */
async function storeScreenshot(
  file: File,
  actorId: string,
): Promise<{ path: string } | { error: string }> {
  if (file.size > MAX_BYTES) return { error: "File must be 8MB or smaller." };
  const mime = uploadMime(file);
  if (!mime) return { error: "Upload a JPEG, PNG, WebP, or PDF only." };
  const path = `modules/${actorId}/${randomUUID()}.${EXT_BY_MIME[mime]}`;
  const { error } = await supabaseAdmin.storage
    .from(PAYMENT_SCREENSHOTS_BUCKET)
    .upload(path, file, { contentType: mime, upsert: false });
  if (error) {
    logger.error("[orderModulesAction] upload", { err: error.message });
    return { error: "Could not upload the screenshot." };
  }
  return { path };
}

/**
 * Order several modules with one payment (sign-up "Pick modules" and the
 * Modules page). Prices, dependencies and the total are decided on the server.
 */
export async function orderModulesAction(
  formData: FormData,
): Promise<{ success: boolean; error?: string; message?: string }> {
  const scope = await currentTenant(formData);
  if (!scope) return { success: false, error: "Sign in to choose modules." };
  const { tenant, path: back } = scope;
  const actorId = tenant.kind === "user" ? tenant.userId : tenant.actorId;
  const limited = rateLimit(`modules:order:${actorId}`, 10, 600);
  if (!limited.ok) return { success: false, error: "Too many attempts. Try again shortly." };

  const moduleKeys = formData
    .getAll("moduleKeys")
    .map((v) => String(v).trim())
    .filter(Boolean)
    .slice(0, 30);
  const period = String(formData.get("period") ?? "month") === "year" ? "year" : "month";

  let screenshotPath: string | null = null;
  const file = formData.get("screenshot");
  if (file instanceof File && file.size > 0) {
    const stored = await storeScreenshot(file, actorId);
    if ("error" in stored) return { success: false, error: stored.error };
    screenshotPath = stored.path;
  }

  const result = await requestModuleBundle({ tenant, moduleKeys, period, screenshotPath });
  revalidatePath(back);
  return result.ok
    ? { success: true, message: result.message }
    : { success: false, error: result.error };
}

export async function removeModuleAction(formData: FormData): Promise<void> {
  const scope = await currentTenant(formData);
  if (!scope) finishForm(formData, "/auth/signin", fail("You can't manage modules here."));
  const { tenant, path: back } = scope!;
  const moduleKey = String(formData.get("moduleKey") ?? "").trim();
  const result = await removeModule({ tenant, moduleKey });
  revalidatePath(back);
  finishForm(
    formData,
    back,
    result.ok ? ok() : fail(result.error),
    result.ok ? result.message : undefined,
  );
}
