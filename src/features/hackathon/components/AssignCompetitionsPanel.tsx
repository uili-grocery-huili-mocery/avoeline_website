"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { assignToCompetitionsAction } from "../actions/assignCompetitions.action";
import { distinctAnswers, type AssignCandidate } from "../assignCompetitions.logic";
import { buttonClass, fieldClass, labelClass } from "@/src/lib/ui";
import { Heading } from "@/src/shared_components/ui/Text";

export type AssignPerson = {
  registrationId: string;
  name: string;
  email: string;
  status: string;
  trackId: string | null;
  answers: Record<string, unknown>;
};

/**
 * P11 · Attendees → "Assign to competitions". For people not on a team yet: pick them
 * by hand, or route everyone by an answer on the registration form.
 */
export function AssignCompetitionsPanel({
  eventId,
  tracks,
  people,
  questions,
}: {
  eventId: string;
  tracks: { id: string; name: string }[];
  people: AssignPerson[];
  questions: { fieldId: string; label: string }[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"manual" | "answer">("manual");
  const [trackId, setTrackId] = useState(tracks[0]?.id ?? "");
  const [onlyUnassigned, setOnlyUnassigned] = useState(true);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [fieldId, setFieldId] = useState(questions[0]?.fieldId ?? "");
  const [map, setMap] = useState<Record<string, string>>({});
  const [solo, setSolo] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const trackName = useMemo(() => new Map(tracks.map((t) => [t.id, t.name])), [tracks]);
  const shown = useMemo(
    () => (onlyUnassigned ? people.filter((p) => !p.trackId) : people),
    [people, onlyUnassigned],
  );
  const answers = useMemo(() => {
    const candidates: AssignCandidate[] = people.map((p) => ({
      registrationId: p.registrationId,
      status: p.status,
      hackathonTrackId: p.trackId,
      answers: p.answers,
    }));
    return fieldId ? distinctAnswers(candidates, fieldId) : [];
  }, [people, fieldId]);

  if (!tracks.length || !people.length) return null;

  const submit = () => {
    const rule =
      mode === "manual"
        ? { mode: "manual" as const, registrationIds: [...picked], trackId }
        : { mode: "answer" as const, fieldId, map };
    if (mode === "manual" && !picked.size) {
      setMsg("Tick at least one person.");
      return;
    }
    if (mode === "answer" && !Object.values(map).some(Boolean)) {
      setMsg("Choose a competition for at least one answer.");
      return;
    }
    startTransition(async () => {
      const res = await assignToCompetitionsAction({ eventId, rule, soloTeams: solo });
      if (!res.ok) {
        setMsg(res.error.message);
        return;
      }
      const d = res.data;
      setMsg(
        [
          `Assigned ${d.assigned} ${d.assigned === 1 ? "person" : "people"}.`,
          d.skipped ? `${d.skipped} left as they were.` : "",
          d.overLimit ? `${d.overLimit} more need another run (500 at a time).` : "",
          solo ? `${d.soloCreated} solo team${d.soloCreated === 1 ? "" : "s"} created.` : "",
          d.soloFailed ? `${d.soloFailed} solo team(s) failed; use "People with no team".` : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
      setPicked(new Set());
      router.refresh();
    });
  };

  return (
    <section
      id="assign-competitions"
      className="mb-8 space-y-4 rounded-2xl border border-line bg-paper p-4"
    >
      <div>
        <Heading level={3} size="base">
          Assign to competitions
        </Heading>
        <p className="text-xs text-ink-soft">
          For people who registered before competitions existed, or never picked one. Their
          registration, ticket and QR stay the same; only the competition is set.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist">
        {(
          [
            ["manual", "Pick people"],
            ["answer", "By registration answer"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            className={buttonClass(mode === value ? "primary" : "secondary", "sm")}
            onClick={() => setMode(value)}
            disabled={value === "answer" && !questions.length}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "manual" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className={labelClass}>
              Competition
              <select
                className={`${fieldClass} mt-1 block`}
                value={trackId}
                onChange={(e) => setTrackId(e.target.value)}
              >
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-ink-soft">
              <input
                type="checkbox"
                checked={onlyUnassigned}
                onChange={(e) => setOnlyUnassigned(e.target.checked)}
              />
              Only people without a competition
            </label>
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              onClick={() =>
                setPicked((prev) =>
                  prev.size === shown.length
                    ? new Set()
                    : new Set(shown.map((p) => p.registrationId)),
                )
              }
            >
              {picked.size === shown.length && shown.length
                ? "Clear"
                : `Select all (${shown.length})`}
            </button>
          </div>
          <ul className="max-h-60 space-y-1 overflow-auto text-sm">
            {shown.map((p) => (
              <li key={p.registrationId}>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={picked.has(p.registrationId)}
                    onChange={(e) =>
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(p.registrationId);
                        else next.delete(p.registrationId);
                        return next;
                      })
                    }
                  />
                  <span className="min-w-0 truncate">
                    {p.name}
                    <span className="text-ink-soft"> · {p.email}</span>
                    {p.trackId ? (
                      <span className="text-ink-soft">
                        {" "}
                        · now in {trackName.get(p.trackId) || "another competition"}
                      </span>
                    ) : null}
                  </span>
                </label>
              </li>
            ))}
            {!shown.length ? (
              <li className="text-xs text-ink-soft">
                Everyone without a team already has a competition.
              </li>
            ) : null}
          </ul>
        </div>
      ) : (
        <div className="space-y-3">
          <label className={labelClass}>
            Question
            <select
              className={`${fieldClass} mt-1 block`}
              value={fieldId}
              onChange={(e) => {
                setFieldId(e.target.value);
                setMap({});
              }}
            >
              {questions.map((q) => (
                <option key={q.fieldId} value={q.fieldId}>
                  {q.label}
                </option>
              ))}
            </select>
          </label>
          {answers.length ? (
            <ul className="space-y-2">
              {answers.map((a) => (
                <li key={a.value} className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="min-w-40 text-ink">
                    {a.label} <span className="text-ink-soft">({a.count})</span>
                  </span>
                  <select
                    className={fieldClass}
                    aria-label={`Competition for answer ${a.label}`}
                    value={map[a.value] || ""}
                    onChange={(e) => setMap((m) => ({ ...m, [a.value]: e.target.value }))}
                  >
                    <option value="">Leave as is</option>
                    {tracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-soft">Nobody without a team answered this question.</p>
          )}
        </div>
      )}

      <label className="flex items-center gap-2 text-xs text-ink-soft">
        <input type="checkbox" checked={solo} onChange={(e) => setSolo(e.target.checked)} />
        Each person competes alone (make a one-person team for each)
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={buttonClass("primary", "sm")}
          disabled={pending}
          onClick={submit}
        >
          {pending ? "Assigning…" : "Assign"}
        </button>
        {msg ? (
          <p className="text-xs text-ink-soft" role="status">
            {msg}
          </p>
        ) : null}
      </div>
    </section>
  );
}
