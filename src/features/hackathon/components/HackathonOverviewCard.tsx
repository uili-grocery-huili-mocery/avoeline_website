import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { EventService } from "@/src/services/event.service";
import { hasModuleAccess } from "@/src/features/permissions/server";
import type { OverviewCardProps } from "@/src/lib/moduleShell";
import { eventIsHackathon, listTracks } from "../hackathon.service";
import { HackathonModuleCard } from "./HackathonModuleCard";

/**
 * Overview card (manifest key "hackathon.module", owner-only): loads what the on/off
 * card needs. The shell decides who sees it; the toggle action re-checks on the server.
 */
export async function HackathonOverviewCard({ eventId, organizerId }: OverviewCardProps) {
  const event = await EventService.getEventByID(eventId);
  if (!event) return null;
  const [enabled, moduleAvailable, tracks, registrations] = await Promise.all([
    eventIsHackathon(event),
    hasModuleAccess(event.organizerId, "hackathon_ops").catch(() => false),
    listTracks(eventId).catch(() => []),
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .then(
        (r) => r.count ?? 0,
        () => 0,
      ),
  ]);
  return (
    <HackathonModuleCard
      eventId={eventId}
      organizerId={organizerId}
      enabled={enabled}
      moduleAvailable={moduleAvailable}
      competitions={tracks.length}
      registrations={registrations}
    />
  );
}
