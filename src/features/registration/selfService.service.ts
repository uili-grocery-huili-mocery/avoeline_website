import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { regStatusFromDb } from "@/data/statusMaps";
import { logger } from "@/src/lib/logger";
import { escapeHtml } from "@/src/lib/email";
import { absoluteUrl } from "@/src/lib/appUrl";
import { eventPath } from "@/src/lib/readableUrls.server";
import { sendViaOrganizerConnection } from "@/src/features/email/server";
import {
  allowedEdits,
  parseSelfService,
  selfServiceLocked,
  transferBlockReason,
  type SelfServiceSettings,
} from "@/src/lib/selfService.logic";
import { generateShortCode } from "./shortCode";
import { isShortCodeUniqueViolation } from "./allocateShortCode";
import { signCheckInToken } from "./checkInToken";

export async function selfServiceFor(eventId: string): Promise<SelfServiceSettings> {
  const { data } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("extra")
    .eq("id", eventId)
    .maybeSingle();
  return parseSelfService((data?.extra as Record<string, unknown> | null)?.selfService);
}

type RegRow = {
  id: string;
  event_id: string;
  organizer_id: string | null;
  status: string;
  checked_in: boolean | null;
  attendee_name: string | null;
  attendee_email: string | null;
  attendee_phone: string | null;
  custom_responses: Record<string, unknown> | null;
  group_id: string | null;
  extra: Record<string, unknown> | null;
};

async function loadReg(registrationId: string, eventId: string): Promise<RegRow | null> {
  const { data } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select(
      "id, event_id, organizer_id, status, checked_in, attendee_name, attendee_email, attendee_phone, custom_responses, group_id, extra",
    )
    .eq("id", registrationId)
    .eq("event_id", eventId)
    .maybeSingle();
  return (data as RegRow | null) ?? null;
}

export type SelfServiceResult =
  { ok: true; newRegistrationId?: string } | { ok: false; error: string };

/** F7: change the answers the organizer allows, before the lock date. Logged. */
export async function editMyDetails(input: {
  registrationId: string;
  eventId: string;
  submitted: Record<string, unknown>;
  actorUserId: string | null;
}): Promise<SelfServiceResult> {
  const [settings, reg] = await Promise.all([
    selfServiceFor(input.eventId),
    loadReg(input.registrationId, input.eventId),
  ]);
  if (!reg) return { ok: false, error: "Ticket not found." };
  const status = regStatusFromDb(reg.status);
  if (["cancelled", "rejected"].includes(status))
    return { ok: false, error: "This ticket can no longer be changed." };
  if (selfServiceLocked(settings))
    return { ok: false, error: "Changes are closed for this event." };
  const edits = allowedEdits(settings, input.submitted);
  if (!Object.keys(edits).length) return { ok: false, error: "Nothing here can be changed." };

  const answers = { ...(reg.custom_responses ?? {}) } as Record<string, unknown>;
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  let phone = reg.attendee_phone ?? "";
  for (const [key, value] of Object.entries(edits)) {
    if (key === "phone") {
      if (phone !== value) {
        before.phone = phone;
        after.phone = value;
        phone = value;
      }
      continue;
    }
    if (String(answers[key] ?? "") !== value) {
      before[key] = answers[key] ?? null;
      after[key] = value;
      answers[key] = value;
    }
  }
  if (!Object.keys(after).length) return { ok: true };

  const extra = { ...(reg.extra ?? {}) } as Record<string, unknown>;
  const attendee = { ...((extra.attendee as Record<string, unknown>) ?? {}) };
  if ("phone" in after) attendee.phone = phone;
  const { error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .update({
      custom_responses: answers,
      attendee_phone: phone || null,
      extra: { ...extra, customResponses: answers, attendee: { ...attendee } },
      updated_at: new Date().toISOString(),
    })
    .eq("id", reg.id);
  if (error) return { ok: false, error: "Could not save your changes. Please try again." };
  await supabaseAdmin.from(TABLES.REGISTRATION_CHANGES).insert({
    registration_id: reg.id,
    event_id: reg.event_id,
    actor_user_id: input.actorUserId,
    actor_kind: "attendee",
    kind: "edit",
    changes: { before, after },
  });
  return { ok: true };
}

/** F7: pass a ticket on. The old QR and short code stop working at once. Logged; both emailed. */
export async function transferMyTicket(input: {
  registrationId: string;
  eventId: string;
  newName: string;
  newEmail: string;
  confirmEmail: string;
  actorUserId: string | null;
}): Promise<SelfServiceResult> {
  const [settings, reg] = await Promise.all([
    selfServiceFor(input.eventId),
    loadReg(input.registrationId, input.eventId),
  ]);
  if (!reg) return { ok: false, error: "Ticket not found." };
  const currentEmail = String(reg.attendee_email ?? "");
  // The ticket link is the key to this page, so also ask for the email on the ticket.
  if (input.confirmEmail.trim().toLowerCase() !== currentEmail.trim().toLowerCase()) {
    return { ok: false, error: "Type the email address this ticket was booked with." };
  }
  const newName = input.newName.trim().slice(0, 120);
  if (newName.length < 2) return { ok: false, error: "Enter the new person's name." };
  const hackRole = String((reg.extra ?? {}).hackathonRole ?? "");
  const block = transferBlockReason({
    settings,
    status: regStatusFromDb(reg.status),
    checkedIn: Boolean(reg.checked_in),
    inTeam: Boolean(reg.group_id || hackRole),
    currentEmail,
    newEmail: input.newEmail,
  });
  if (block) return { ok: false, error: block };

  let newId: string | null = null;
  for (let attempt = 0; attempt < 5 && !newId; attempt += 1) {
    const { data, error } = await supabaseAdmin.rpc("transfer_registration", {
      p_registration_id: reg.id,
      p_new_name: newName,
      p_new_email: input.newEmail.trim().toLowerCase(),
      p_new_short_code: generateShortCode(),
    });
    if (!error && data) newId = String(data);
    else if (error && !isShortCodeUniqueViolation(error)) {
      logger.warn("[transferMyTicket] rpc", { err: error.message });
      return { ok: false, error: "This ticket cannot be passed on right now." };
    }
  }
  if (!newId) return { ok: false, error: "Could not pass the ticket on. Please try again." };

  await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .update({ qr_code_data: signCheckInToken({ registrationId: newId, eventId: reg.event_id }) })
    .eq("id", newId);
  await supabaseAdmin.from(TABLES.REGISTRATION_CHANGES).insert({
    registration_id: reg.id,
    event_id: reg.event_id,
    actor_user_id: input.actorUserId,
    actor_kind: "attendee",
    kind: "transfer",
    changes: {
      from: { name: reg.attendee_name, email: currentEmail },
      to: { name: newName, email: input.newEmail.trim().toLowerCase() },
    },
    new_registration_id: newId,
  });

  await notifyTransfer({
    organizerId: String(reg.organizer_id ?? ""),
    eventId: reg.event_id,
    oldName: String(reg.attendee_name ?? ""),
    oldEmail: currentEmail,
    newName,
    newEmail: input.newEmail.trim().toLowerCase(),
    newId,
  }).catch((err) => logger.warn("[transferMyTicket] notify", { err: String(err) }));
  return { ok: true, newRegistrationId: newId };
}

/** Both people get an email, from the organizer's connected Gmail (CLAUDE.md rule 1). */
async function notifyTransfer(p: {
  organizerId: string;
  eventId: string;
  oldName: string;
  oldEmail: string;
  newName: string;
  newEmail: string;
  newId: string;
}): Promise<void> {
  if (!p.organizerId) return;
  const { data: ev } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("title")
    .eq("id", p.eventId)
    .maybeSingle();
  const title = String(ev?.title || "the event");
  const ticketUrl = await absoluteUrl(await eventPath(p.eventId, `/ticket/${p.newId}`));
  await sendViaOrganizerConnection({
    organizerId: p.organizerId,
    to: p.newEmail,
    subject: `Your ticket for ${title}`,
    html: `<p>Hi ${escapeHtml(p.newName)}, ${escapeHtml(p.oldName || "someone")} passed their ticket for <strong>${escapeHtml(title)}</strong> on to you.</p><p><a href="${escapeHtml(ticketUrl)}">View your ticket and QR code</a></p>`,
    text: `Hi ${p.newName}, ${p.oldName || "someone"} passed their ticket for ${title} on to you. View your ticket: ${ticketUrl}`,
    kind: "ticket",
    eventId: p.eventId,
  });
  await sendViaOrganizerConnection({
    organizerId: p.organizerId,
    to: p.oldEmail,
    subject: `You passed on your ticket for ${title}`,
    html: `<p>Your ticket for <strong>${escapeHtml(title)}</strong> now belongs to ${escapeHtml(p.newName)}. Your old QR code and short code no longer work.</p>`,
    text: `Your ticket for ${title} now belongs to ${p.newName}. Your old QR code and short code no longer work.`,
    kind: "ticket",
    eventId: p.eventId,
  });
}
