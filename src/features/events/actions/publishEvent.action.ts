"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/src/lib/action";
import { finishForm } from "@/src/lib/formRedirect";
import { assertOwnedEvent } from "@/src/features/events/ownership";
import { EventService } from "@/src/services/event.service";
import { AuthService } from "@/src/features/auth/authService";

/**
 * S8 · Publish a draft from the event page. Same legal step as publishing from the
 * wizard (Terms + Organizer Agreement + content rights, versioned acceptance).
 * Before this, a draft had no way to go live without recreating the event.
 */
async function publishEventImpl(formData: FormData): Promise<ActionResult> {
  const eventId = String(formData.get("eventId") ?? "").trim();
  if (!eventId) return fail("Missing event.");
  const event = await assertOwnedEvent(eventId);
  if (!event) return fail("You cannot publish this event.");
  if (String(event.status).toLowerCase() !== "draft") return fail("Only a draft can be published.");
  if (formData.get("agreeToTerms") !== "on" || formData.get("confirmRights") !== "on") {
    return fail("Accept the Terms, Organizer Agreement, and content-rights statement to publish.");
  }

  const me = await AuthService.getCurrentUser();
  const email = String(me?.email || "").trim();
  if (!me?.userId || !email.includes("@")) return fail("Sign in again to publish.");
  const { recordLegalAcceptance } = await import("@/src/features/website/consent.service");
  const { EVENT_PUBLISH_LEGAL_SLUGS } = await import("@/src/features/website/consent.logic");
  const legal = await recordLegalAcceptance({
    userId: me.userId,
    email,
    context: "event_publish",
    slugs: EVENT_PUBLISH_LEGAL_SLUGS,
  });
  if (!legal.ok) return fail(legal.error || "Could not record your acceptance.");

  try {
    await EventService.update_event(eventId, {
      status: "published",
      ...(event.publishedAt ? {} : { publishedAt: new Date().toISOString() }),
    });
  } catch (err) {
    console.error("[publishEvent]", err);
    return fail("Could not publish this event.");
  }

  revalidatePath(`/organizer/${event.organizerId}/events`);
  revalidatePath(`/organizer/${event.organizerId}/events/${eventId}`, "layout");
  revalidatePath(`/events/${eventId}`);
  return ok();
}

export async function publishEvent(formData: FormData): Promise<void> {
  const organizerId = String(formData.get("organizerId") ?? "").trim();
  const eventId = String(formData.get("eventId") ?? "").trim();
  finishForm(
    formData,
    `/organizer/${organizerId}/events/${eventId}`,
    await publishEventImpl(formData),
    "Event published — registration is open.",
  );
}
