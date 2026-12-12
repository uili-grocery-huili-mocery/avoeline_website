import "server-only";

import { cache } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { deriveAttentionItems, type AttentionCounts, type AttentionItem } from "./attention.logic";

const PAGE = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

type WaitingRow = {
  event_id: string;
  status: string;
  payment_proof_path: string | null;
  updated_at: string | null;
};

/** Registrations waiting on the organizer (proof review or approval), paged past 1,000. */
async function waitingRegistrations(organizerId: string): Promise<WaitingRow[]> {
  const rows: WaitingRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("event_id, status, payment_proof_path, updated_at")
      .eq("organizer_id", organizerId)
      .in("status", ["awaiting_payment", "pending_approval"])
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    const batch = (data ?? []) as WaitingRow[];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

export type DashboardAttention = {
  items: AttentionItem[];
  proofsToReview: number;
  proofsOverADay: number;
  publishedEvents: number;
};

/** What needs the organizer today: exact counts from a paged read of the waiting subset. */
export const getDashboardAttention = cache(
  async (organizerId: string, now: Date = new Date()): Promise<DashboardAttention> => {
    const [waiting, eventsRes] = await Promise.all([
      waitingRegistrations(organizerId),
      supabaseAdmin
        .from(TABLES.EVENTS)
        .select("id, title, status")
        .eq("organizer_id", organizerId)
        .is("deleted_at", null)
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(200),
    ]);
    if (eventsRes.error) throw eventsRes.error;

    const events = eventsRes.data ?? [];
    const titles = new Map(events.map((e) => [String(e.id), String(e.title || "Untitled event")]));

    const byEvent = new Map<string, AttentionCounts>();
    for (const r of waiting) {
      const id = String(r.event_id);
      const c = byEvent.get(id) ?? {
        eventId: id,
        eventTitle: titles.get(id) ?? "Event",
        proofsToReview: 0,
        proofsOverADay: 0,
        approvalsPending: 0,
      };
      if (r.status === "pending_approval") c.approvalsPending += 1;
      else if (r.payment_proof_path) {
        c.proofsToReview += 1;
        // No upload timestamp exists; the row's updated_at moves when the proof is attached.
        const at = r.updated_at ? Date.parse(r.updated_at) : NaN;
        if (Number.isFinite(at) && now.getTime() - at > DAY_MS) c.proofsOverADay += 1;
      }
      byEvent.set(id, c);
    }

    const counts = [...byEvent.values()];
    const drafts = events
      .filter((e) => String(e.status).toLowerCase() === "draft")
      .map((e) => ({ eventId: String(e.id), eventTitle: titles.get(String(e.id)) ?? "Event" }));

    return {
      items: deriveAttentionItems(organizerId, counts, drafts),
      proofsToReview: counts.reduce((n, c) => n + c.proofsToReview, 0),
      proofsOverADay: counts.reduce((n, c) => n + c.proofsOverADay, 0),
      publishedEvents: events.filter((e) => String(e.status).toLowerCase() === "published").length,
    };
  },
);
