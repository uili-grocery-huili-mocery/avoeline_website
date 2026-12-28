"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { PAYMENT_SCREENSHOTS_BUCKET, supabaseAdmin } from "@/data/supabase";
import { TABLES } from "@/data/collections";
import { AuthService } from "@/src/features/auth/server";
import { assertOwnedEvent } from "@/src/features/events/server";
import { sniffMime } from "@/src/features/files";
import { fail, ok } from "@/src/lib/action";
import { finishForm } from "@/src/lib/formRedirect";
import { logger } from "@/src/lib/logger";
import { rateLimit } from "@/src/lib/rateLimit";
import { grantEventPass, requestEventPass, requestTopup } from "../eventPass.service";

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const MAX_BYTES = 8 * 1024 * 1024;

/** Store a payment screenshot; the real type is read from the bytes, not the name. */
async function storeScreenshot(
  file: unknown,
  actorId: string,
): Promise<{ path: string | null } | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return { path: null };
  if (file.size > MAX_BYTES) return { error: "File must be 8MB or smaller." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(bytes);
  if (!mime || !EXT_BY_MIME[mime]) return { error: "Upload a JPEG, PNG, WebP, or PDF only." };
  const path = `event-pass/${actorId}/${randomUUID()}.${EXT_BY_MIME[mime]}`;
  const { error } = await supabaseAdmin.storage
    .from(PAYMENT_SCREENSHOTS_BUCKET)
    .upload(path, bytes, { contentType: mime, upsert: false });
  if (error) {
    logger.error("[eventPass] upload", { err: error.message });
    return { error: "Could not upload the screenshot." };
  }
  return { path };
}

/** Owner-only action context: the signed-in organizer who owns the event. */
async function ownerOf(eventId: string) {
  const user = await AuthService.getCurrentUser();
  if (!user) return null;
  const event = await assertOwnedEvent(eventId);
  if (!event || String(event.organizerId) !== user.userId) return null;
  return { user, event };
}

/** Buy an Event Pass for one event (bank transfer + screenshot → owner approval). */
export async function buyEventPassAction(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const back = String(formData.get("returnTo") ?? "/organizer");
  const ctx = await ownerOf(eventId);
  if (!ctx) return finishForm(formData, back, fail("Only the event owner can buy its Event Pass."));
  const limited = rateLimit(`event-pass:${ctx.user.userId}`, 5, 600);
  if (!limited.ok) return finishForm(formData, back, fail("Too many attempts. Try again shortly."));
  const stored = await storeScreenshot(formData.get("screenshot"), ctx.user.userId);
  if ("error" in stored) return finishForm(formData, back, fail(stored.error));
  const r = await requestEventPass({
    organizerId: ctx.user.userId,
    eventId,
    screenshotPath: stored.path,
  });
  revalidatePath(back);
  return finishForm(formData, back, r.ok ? ok() : fail(r.error), r.ok ? r.message : undefined);
}

/** Buy a top-up: 500 more registrations for this event, or 10 GB more storage. */
export async function buyTopupAction(formData: FormData): Promise<void> {
  const eventId = String(formData.get("eventId") ?? "");
  const kind = String(formData.get("kind") ?? "") === "storage" ? "storage" : "registrations";
  const back = String(formData.get("returnTo") ?? "/organizer");
  const ctx = await ownerOf(eventId);
  if (!ctx) return finishForm(formData, back, fail("Only the event owner can buy a top-up."));
  const limited = rateLimit(`event-topup:${ctx.user.userId}`, 5, 600);
  if (!limited.ok) return finishForm(formData, back, fail("Too many attempts. Try again shortly."));
  const stored = await storeScreenshot(formData.get("screenshot"), ctx.user.userId);
  if ("error" in stored) return finishForm(formData, back, fail(stored.error));
  const r = await requestTopup({
    organizerId: ctx.user.userId,
    kind,
    eventId,
    screenshotPath: stored.path,
  });
  revalidatePath(back);
  return finishForm(formData, back, r.ok ? ok() : fail(r.error), r.ok ? r.message : undefined);
}

/** SaaS owner grants an Event Pass without payment (launch offer or support). */
export async function grantEventPassAction(formData: FormData): Promise<void> {
  const back = "/admin/billing/pending";
  const admin = await AuthService.requireAdmin("tenants");
  if (!admin) return finishForm(formData, back, fail("Please sign in as an admin."));
  const ref = String(formData.get("event") ?? "").trim();
  const source = String(formData.get("source") ?? "") === "admin" ? "admin" : "launch_offer";
  // Accept the event's readable slug, a link ending in it, or its id. Validated before use.
  const last = ref.replace(/\/+$/, "").split("/").pop() ?? "";
  const isId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(last);
  const isSlug = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(last.toLowerCase());
  if (!isId && !isSlug) return finishForm(formData, back, fail("Paste the event's link or id."));
  const { data: ev } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("id")
    .eq(isId ? "id" : "slug", isId ? last : last.toLowerCase())
    .maybeSingle();
  if (!ev) return finishForm(formData, back, fail("No event with that link or id."));
  const r = await grantEventPass({ eventId: String(ev.id), source });
  return finishForm(formData, back, r.ok ? ok() : fail(r.error), r.ok ? r.message : undefined);
}
