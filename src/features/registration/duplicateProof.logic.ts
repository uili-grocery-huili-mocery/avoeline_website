/**
 * F1 (doc 30 §7): repeated payment-proof warning. Pure matching, unit-tested.
 * A registration is flagged when another registration of the SAME organizer used the
 * same proof file (sha256) or the same transaction ID. Members of one group may share
 * one proof, so a match inside the same group is not flagged. Never rejects anything.
 */

export type ProofFingerprint = {
  id: string;
  groupId: string | null;
  proofChecksum: string | null;
  transactionRef: string | null;
};

export type ProofCandidate = ProofFingerprint & {
  name: string;
  eventId: string;
  eventTitle: string;
  shortCode: string | null;
};

export type DuplicateProofHit = {
  registrationId: string;
  name: string;
  eventId: string;
  eventTitle: string;
  shortCode: string | null;
  reason: "same_file" | "same_transaction";
};

/** For each registration in `current`, the other registrations that share its proof. */
export function findDuplicateProofs(
  current: readonly ProofFingerprint[],
  candidates: readonly ProofCandidate[],
): Map<string, DuplicateProofHit[]> {
  const out = new Map<string, DuplicateProofHit[]>();
  for (const reg of current) {
    if (!reg.proofChecksum && !reg.transactionRef) continue;
    const hits: DuplicateProofHit[] = [];
    for (const other of candidates) {
      if (other.id === reg.id) continue;
      if (reg.groupId && other.groupId === reg.groupId) continue;
      const sameFile = Boolean(reg.proofChecksum && other.proofChecksum === reg.proofChecksum);
      const sameTxn = Boolean(reg.transactionRef && other.transactionRef === reg.transactionRef);
      if (!sameFile && !sameTxn) continue;
      hits.push({
        registrationId: other.id,
        name: other.name,
        eventId: other.eventId,
        eventTitle: other.eventTitle,
        shortCode: other.shortCode,
        reason: sameFile ? "same_file" : "same_transaction",
      });
    }
    if (hits.length) out.set(reg.id, hits);
  }
  return out;
}

/** "Possible duplicate: also used by {name}, {event}" (first hit; "+N more" after). */
export function duplicateProofLabel(hits: readonly DuplicateProofHit[]): string {
  if (!hits.length) return "";
  const [first] = hits;
  const more = hits.length > 1 ? ` (+${hits.length - 1} more)` : "";
  return `Possible duplicate: also used by ${first.name || "another registration"}, ${first.eventTitle || "another event"}${more}`;
}
