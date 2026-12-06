"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { PAYMENT_SCREENSHOTS_BUCKET, supabaseAdmin } from "@/data/supabase";
import { AuthService } from "@/src/features/auth/authService";
import { fail, ok } from "@/src/lib/action";
import { finishForm } from "@/src/lib/formRedirect";
import { logger } from "@/src/lib/logger";
import { rateLimit } from "@/src/lib/rateLimit";
import {
  removeModule,
  requestModuleInstall,
  type ModuleAudience,
} from "@/src/features/modules/tenantModules.service";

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

/** Only the tenant themself (organizer or vendor) manages their modules. */
async function currentTenant(): Promise<{ userId: string; audience: ModuleAudience } | null> {
  const user = await AuthService.getCurrentUser();
  if (!user?.userId) return null;
  const t = String(user.userType || "").toLowerCase();
  if (t !== "organizer" && t !== "vendor") return null;
  return { userId: user.userId, audience: t };
}

function modulesPath(t: { userId: string; audience: ModuleAudience }) {
  return `/${t.audience}/${t.userId}/modules`;
}

export async function installModuleAction(formData: FormData): Promise<void> {
  const tenant = await currentTenant();
  if (!tenant) finishForm(formData, "/auth/signin", fail("Please sign in."));
  const t = tenant!;
  const back = modulesPath(t);

  const limited = rateLimit(`modules:install:${t.userId}`, 10, 600);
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
    const path = `modules/${t.userId}/${randomUUID()}.${EXT_BY_MIME[mime!]}`;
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
    userId: t.userId,
    audience: t.audience,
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

export async function removeModuleAction(formData: FormData): Promise<void> {
  const tenant = await currentTenant();
  if (!tenant) finishForm(formData, "/auth/signin", fail("Please sign in."));
  const t = tenant!;
  const back = modulesPath(t);
  const moduleKey = String(formData.get("moduleKey") ?? "").trim();
  const result = await removeModule({ userId: t.userId, moduleKey });
  revalidatePath(back);
  finishForm(
    formData,
    back,
    result.ok ? ok() : fail(result.error),
    result.ok ? result.message : undefined,
  );
}
