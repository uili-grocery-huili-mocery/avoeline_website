/**
 * P11 · "Assign to competitions": map people who registered before the event became a
 * hackathon (or who never picked one) onto competitions. Pure planning — the action
 * only stamps registrations; nothing is copied (plan §5).
 */

export const ASSIGN_MAX_PER_RUN = 500;

export type AssignCandidate = {
  registrationId: string;
  status: string;
  hackathonTrackId: string | null;
  answers: Record<string, unknown>;
};

export type AssignRule =
  | { mode: "manual"; registrationIds: string[]; trackId: string }
  /** `map` keys are normalized answers (see normalizeAnswer); "" value = leave as is. */
  | { mode: "answer"; fieldId: string; map: Record<string, string> };

export type AssignPlan = {
  assign: { registrationId: string; trackId: string }[];
  skipped: { registrationId: string; reason: "team" | "status" | "no_rule" | "same" | "unknown" }[];
  overLimit: number;
};

const INACTIVE = new Set(["cancelled", "rejected"]);

export function normalizeAnswer(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  return String(value).trim().replace(/\s+/g, " ").toLowerCase();
}

/** People who can be (re)assigned: active and not on a team yet. */
export function assignable(candidates: AssignCandidate[], teamedIds: ReadonlySet<string>) {
  return candidates.filter((c) => !teamedIds.has(c.registrationId) && !INACTIVE.has(c.status));
}

/** Distinct answers to one question among assignable people, most common first. */
export function distinctAnswers(
  candidates: AssignCandidate[],
  fieldId: string,
  limit = 40,
): { value: string; label: string; count: number }[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const c of candidates) {
    const raw = c.answers[fieldId];
    const key = normalizeAnswer(raw);
    if (!key) continue;
    const cur = counts.get(key);
    if (cur) cur.count += 1;
    else counts.set(key, { label: String(raw).trim(), count: 1 });
  }
  return [...counts.entries()]
    .map(([value, v]) => ({ value, label: v.label, count: v.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

export function planCompetitionAssignment(
  candidates: AssignCandidate[],
  teamedIds: ReadonlySet<string>,
  rule: AssignRule,
  validTrackIds: ReadonlySet<string>,
): AssignPlan {
  const plan: AssignPlan = { assign: [], skipped: [], overLimit: 0 };
  const byId = new Map(candidates.map((c) => [c.registrationId, c]));
  const pool =
    rule.mode === "manual"
      ? [...new Set(rule.registrationIds)].map(
          (id) =>
            byId.get(id) ?? { registrationId: id, status: "", hackathonTrackId: null, answers: {} },
        )
      : candidates;

  for (const c of pool) {
    if (!byId.has(c.registrationId)) {
      plan.skipped.push({ registrationId: c.registrationId, reason: "unknown" });
      continue;
    }
    if (teamedIds.has(c.registrationId)) {
      // In answer mode, people already on a team are simply out of scope.
      if (rule.mode === "manual")
        plan.skipped.push({ registrationId: c.registrationId, reason: "team" });
      continue;
    }
    if (INACTIVE.has(c.status)) {
      if (rule.mode === "manual")
        plan.skipped.push({ registrationId: c.registrationId, reason: "status" });
      continue;
    }
    const trackId =
      rule.mode === "manual"
        ? rule.trackId
        : rule.map[normalizeAnswer(c.answers[rule.fieldId])] || "";
    if (!trackId || !validTrackIds.has(trackId)) {
      plan.skipped.push({ registrationId: c.registrationId, reason: "no_rule" });
      continue;
    }
    if (c.hackathonTrackId === trackId) {
      plan.skipped.push({ registrationId: c.registrationId, reason: "same" });
      continue;
    }
    if (plan.assign.length >= ASSIGN_MAX_PER_RUN) {
      plan.overLimit += 1;
      continue;
    }
    plan.assign.push({ registrationId: c.registrationId, trackId });
  }
  return plan;
}
