import { EventService } from "@/src/services/event.service";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import type { Speaker } from "@/src/services/models/event.model";
import { setSpeakerSessions } from "@/src/features/agendas/server";
import { LEGACY_SESSION_TITLE } from "../speakerForm.logic";

function mapSpeaker(row: Record<string, unknown>): Speaker {
  const sessionTitle = String(row.session_title || "");
  return {
    speakerId: String(row.id),
    name: String(row.name || ""),
    designation: String(row.designation || ""),
    bio: String(row.bio || ""),
    profileImage: String(row.profile_image || ""),
    // The old create form saved this placeholder on every speaker.
    sessionTitle: sessionTitle === LEGACY_SESSION_TITLE ? "" : sessionTitle,
    purpose: String(row.purpose || ""),
    start_time: String(row.start_time || ""),
    end_time: String(row.end_time || ""),
    email: String(row.email || ""),
    phone: String(row.phone || ""),
    isContactPublic: Boolean(row.is_contact_public),
    linkedin: String(row.linkedin || ""),
    twitter: String(row.twitter || ""),
    website: String(row.website || ""),
    company: String(row.company || ""),
  };
}

/** Columns the speaker form edits. Session timing belongs to agenda items. */
function speakerColumns(formData: FormData) {
  const text = (k: string, max: number) =>
    String(formData.get(k) || "")
      .trim()
      .slice(0, max);
  return {
    name: text("speakerName", 120),
    designation: text("title", 160),
    bio: text("bio", 500),
    profile_image: String(formData.get("profileImage") || ""),
    email: text("email", 200),
    phone: text("phone", 30),
    is_contact_public: formData.get("isPublic") === "on",
    linkedin: text("linkedin", 500),
    twitter: text("twitter", 500),
    website: text("website", 500),
    company: text("company", 160),
  };
}

export const SpeakerService = {
  async getAllSpeakers(event_id: string): Promise<Speaker[]> {
    const { data, error } = await supabaseAdmin
      .from(TABLES.EVENT_SPEAKERS)
      .select("*")
      .eq("event_id", event_id);
    if (error) throw error;
    return (data ?? []).map((row) => mapSpeaker(row as Record<string, unknown>));
  },

  async getSpeaker(event_id: string, speakerId: string): Promise<Speaker | null> {
    const { data, error } = await supabaseAdmin
      .from(TABLES.EVENT_SPEAKERS)
      .select("*")
      .eq("event_id", event_id)
      .eq("id", speakerId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapSpeaker(data as Record<string, unknown>) : null;
  },

  async createNewSpeaker(formData: FormData, event_id: string) {
    const Event = await EventService.getEventByID(event_id);
    if (!Event) throw new Error(`Event ${event_id} not found`);

    const { data, error } = await supabaseAdmin
      .from(TABLES.EVENT_SPEAKERS)
      .insert({ event_id, ...speakerColumns(formData), session_title: "" })
      .select("id")
      .single();
    if (error) throw error;
    const sessionIds = formData.getAll("sessionIds").map(String).filter(Boolean);
    if (data?.id && sessionIds.length) await setSpeakerSessions(String(data.id), sessionIds);
  },

  async updateSpeaker(formData: FormData, event_id: string, speakerId: string) {
    const { data, error } = await supabaseAdmin
      .from(TABLES.EVENT_SPEAKERS)
      .update(speakerColumns(formData))
      .eq("event_id", event_id)
      .eq("id", speakerId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("Speaker not found.");
    const sessionIds = formData.getAll("sessionIds").map(String).filter(Boolean);
    await setSpeakerSessions(speakerId, sessionIds);
  },

  async deleteSpeaker(event_id: string, speakerId: string) {
    const { data } = await supabaseAdmin
      .from(TABLES.EVENT_SPEAKERS)
      .select("id")
      .eq("event_id", event_id)
      .eq("id", speakerId)
      .maybeSingle();
    if (!data) return;
    await setSpeakerSessions(speakerId, []);
    const { error } = await supabaseAdmin
      .from(TABLES.EVENT_SPEAKERS)
      .delete()
      .eq("event_id", event_id)
      .eq("id", speakerId);
    if (error) throw error;
  },
};
