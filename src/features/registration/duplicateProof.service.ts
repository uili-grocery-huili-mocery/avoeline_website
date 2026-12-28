import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import {
  findDuplicateProofs,
  type DuplicateProofHit,
  type ProofCandidate,
  type ProofFingerprint,
} from "./duplicateProof.logic";

type Row = {
  id: string;
  event_id: string;
  group_id: string | null;
  attendee_name: string | null;
  short_code: string | null;
  proof_checksum: string | null;
  transaction_ref: string | null;
};

/**
 * F1: duplicate-proof hits for the given registrations of one event. Only ever reads the
 * same organizer's registrations (organizer_id filter), so another organizer's data is
 * never shown. Returns an empty map on any error — a warning must never block review.
 */
export async function duplicateProofsForEvent(
  organizerId: string,
  eventId: string,
): Promise<Map<string, DuplicateProofHit[]>> {
  const empty = new Map<string, DuplicateProofHit[]>();
  if (!organizerId || !eventId) return empty;
  try {
    const cols =
      "id, event_id, group_id, attendee_name, short_code, proof_checksum, transaction_ref";
    const { data: mine, error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select(cols)
      .eq("event_id", eventId)
      .eq("organizer_id", organizerId)
      .or("proof_checksum.not.is.null,transaction_ref.not.is.null");
    if (error) throw new Error(error.message);
    const current = (mine as Row[] | null) ?? [];
    if (!current.length) return empty;

    const sums = [...new Set(current.map((r) => r.proof_checksum).filter(Boolean))] as string[];
    const refs = [...new Set(current.map((r) => r.transaction_ref).filter(Boolean))] as string[];
    const found = new Map<string, Row>();
    for (const [col, values] of [
      ["proof_checksum", sums],
      ["transaction_ref", refs],
    ] as const) {
      for (let i = 0; i < values.length; i += 200) {
        const { data, error: e } = await supabaseAdmin
          .from(TABLES.REGISTRATIONS)
          .select(cols)
          .eq("organizer_id", organizerId)
          .in(col, values.slice(i, i + 200));
        if (e) throw new Error(e.message);
        for (const row of (data as Row[] | null) ?? []) found.set(row.id, row);
      }
    }

    const eventIds = [...new Set([...found.values()].map((r) => r.event_id))];
    const titles = new Map<string, string>();
    if (eventIds.length) {
      const { data: events } = await supabaseAdmin
        .from(TABLES.EVENTS)
        .select("id, title")
        .in("id", eventIds)
        .eq("organizer_id", organizerId);
      for (const ev of (events as Array<{ id: string; title: string | null }> | null) ?? []) {
        titles.set(ev.id, ev.title ?? "");
      }
    }

    const fp = (r: Row): ProofFingerprint => ({
      id: r.id,
      groupId: r.group_id,
      proofChecksum: r.proof_checksum,
      transactionRef: r.transaction_ref,
    });
    const candidates: ProofCandidate[] = [...found.values()].map((r) => ({
      ...fp(r),
      name: r.attendee_name ?? "",
      eventId: r.event_id,
      eventTitle: titles.get(r.event_id) ?? "",
      shortCode: r.short_code,
    }));
    return findDuplicateProofs(current.map(fp), candidates);
  } catch (err) {
    logger.error("[duplicateProofsForEvent]", {
      err: err instanceof Error ? err.message : "unknown",
    });
    return empty;
  }
}
