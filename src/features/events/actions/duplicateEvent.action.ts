"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { fail } from "@/src/lib/action";
import { finishForm } from "@/src/lib/formRedirect";
import { AuthService } from "@/src/features/auth/server";
import { assertOwnedEvent } from "@/src/features/events/ownership";
import { checkPlanLimit } from "@/src/features/plans/server";
import { copyDayShift, copyTitle, parseCopyParts } from "../copyEvent.logic";

/**
 * F3 (doc 30 §7): copy the whole event. The organizer ticks what to bring along and
 * picks a new start date; all copied dates move by the same number of days. The copy
 * runs inside one database function (copy_event), so a failure leaves nothing half
 * made. Registrations, payments, proofs, issued certificates, promo use counts, access
 * codes, judge invites, flag solves and scores are never copied.
 */
export async function duplicateEvent(formData: FormData): Promise<void> {
  const organizerId = String(formData.get("organizerId") ?? "").trim();
  const eventId = String(formData.get("eventId") ?? "").trim();
  const fallback = organizerId ? `/organizer/${organizerId}/events` : "/organizer";

  if (!eventId) {
    finishForm(formData, fallback, fail("Missing event."), "");
    return;
  }

  const owned = await assertOwnedEvent(eventId);
  if (!owned) {
    finishForm(formData, fallback, fail("You cannot duplicate this event."), "");
    return;
  }

  // P3: the copy is a new draft event, so it counts toward the active-events limit.
  const eventLimit = await checkPlanLimit({ organizerId: owned.organizerId, kind: "events" });
  if (!eventLimit.allowed) {
    finishForm(formData, fallback, fail(eventLimit.message), "");
    return;
  }

  const { data: src, error: readErr } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("title, start_date")
    .eq("id", eventId)
    .maybeSingle();
  if (readErr || !src) {
    console.error("[duplicateEvent] read", readErr);
    finishForm(formData, fallback, fail("Could not load the event to duplicate."), "");
    return;
  }

  // Older one-click forms send no choices: copy every part, keep the dates.
  const hasChoices = formData.get("copyChoices") === "1";
  const parts = hasChoices
    ? parseCopyParts(formData.getAll("parts"))
    : parseCopyParts([
        "tickets",
        "promos",
        "form",
        "agenda",
        "speakers",
        "sponsors",
        "competitions",
        "staff",
        "budget",
      ]);
  const newStart = String(formData.get("newStartDate") ?? "").trim();
  const shift = copyDayShift(String(src.start_date ?? ""), newStart);
  const title = String(formData.get("title") ?? "").trim() || copyTitle(src.title);
  const actor = await AuthService.getCurrentUser().catch(() => null);

  const { data: newId, error } = await supabaseAdmin.rpc("copy_event", {
    p_source_id: eventId,
    p_actor_id: actor?.userId ?? owned.organizerId,
    p_title: title.slice(0, 300),
    p_day_shift: shift,
    p_parts: parts,
  });
  if (error || !newId) {
    console.error("[duplicateEvent] copy_event", error);
    finishForm(formData, fallback, fail("Could not copy this event. Nothing was created."), "");
    return;
  }

  revalidatePath(`/organizer/${owned.organizerId}/events`);
  redirect(`/organizer/${owned.organizerId}/events/${String(newId)}`);
}
