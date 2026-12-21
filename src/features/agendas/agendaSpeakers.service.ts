import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";

export type AgendaItemOption = { id: string; title: string };

export async function listAgendaItemOptions(eventId: string): Promise<AgendaItemOption[]> {
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENT_AGENDA_ITEMS)
    .select("id, title")
    .eq("event_id", eventId);
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: String(r.id), title: String(r.title || "Session") }));
}

export async function setAgendaSpeakers(agendaItemId: string, speakerIds: string[]): Promise<void> {
  if (!agendaItemId) return;
  await supabaseAdmin
    .from(TABLES.EVENT_AGENDA_SPEAKERS)
    .delete()
    .eq("agenda_item_id", agendaItemId);
  const rows = [...new Set(speakerIds.filter(Boolean))].map((speaker_id) => ({
    agenda_item_id: agendaItemId,
    speaker_id,
  }));
  if (rows.length) {
    const { error } = await supabaseAdmin.from(TABLES.EVENT_AGENDA_SPEAKERS).insert(rows);
    if (error) throw error;
  }
}

export async function setSpeakerSessions(
  speakerId: string,
  agendaItemIds: string[],
): Promise<void> {
  if (!speakerId) return;
  await supabaseAdmin.from(TABLES.EVENT_AGENDA_SPEAKERS).delete().eq("speaker_id", speakerId);
  const rows = [...new Set(agendaItemIds.filter(Boolean))].map((agenda_item_id) => ({
    agenda_item_id,
    speaker_id: speakerId,
  }));
  if (rows.length) {
    const { error } = await supabaseAdmin.from(TABLES.EVENT_AGENDA_SPEAKERS).insert(rows);
    if (error) throw error;
  }
}

/** Agenda item ids a speaker is linked to (to pre-tick the edit form). */
export async function sessionIdsForSpeaker(speakerId: string): Promise<string[]> {
  if (!speakerId) return [];
  const { data } = await supabaseAdmin
    .from(TABLES.EVENT_AGENDA_SPEAKERS)
    .select("agenda_item_id")
    .eq("speaker_id", speakerId);
  return (data ?? []).map((r) => String(r.agenda_item_id)).filter(Boolean);
}

export async function sessionsForSpeaker(speakerId: string): Promise<string[]> {
  const bySpeaker = await sessionsBySpeakerIds([speakerId]);
  return bySpeaker.get(speakerId) ?? [];
}

/** One join query for an event’s speakers → session titles. */
export async function sessionsBySpeakerIds(speakerIds: string[]): Promise<Map<string, string[]>> {
  const unique = [...new Set(speakerIds.filter(Boolean))];
  const out = new Map<string, string[]>();
  for (const id of unique) out.set(id, []);
  if (!unique.length) return out;
  const { data: links } = await supabaseAdmin
    .from(TABLES.EVENT_AGENDA_SPEAKERS)
    .select("agenda_item_id, speaker_id")
    .in("speaker_id", unique);
  const agendaIds = [
    ...new Set((links ?? []).map((r) => String(r.agenda_item_id)).filter(Boolean)),
  ];
  if (!agendaIds.length) return out;
  const { data: items } = await supabaseAdmin
    .from(TABLES.EVENT_AGENDA_ITEMS)
    .select("id, title")
    .in("id", agendaIds);
  const titleById = new Map((items ?? []).map((i) => [String(i.id), String(i.title || "Session")]));
  for (const row of links ?? []) {
    const speakerId = String(row.speaker_id);
    const title = titleById.get(String(row.agenda_item_id));
    if (!title) continue;
    const list = out.get(speakerId) ?? [];
    list.push(title);
    out.set(speakerId, list);
  }
  return out;
}

export async function speakersByAgendaItem(eventId: string): Promise<Map<string, string[]>> {
  const items = await listAgendaItemOptions(eventId);
  const ids = items.map((i) => i.id);
  if (!ids.length) return new Map();
  const { data } = await supabaseAdmin
    .from(TABLES.EVENT_AGENDA_SPEAKERS)
    .select("agenda_item_id, speaker_id")
    .in("agenda_item_id", ids);
  const map = new Map<string, string[]>();
  for (const row of data ?? []) {
    const key = String(row.agenda_item_id);
    const list = map.get(key) ?? [];
    list.push(String(row.speaker_id));
    map.set(key, list);
  }
  return map;
}
