"use client";

import { useState, useTransition } from "react";
import type { EventTypeOption } from "@/src/features/modules/recommendations.logic";

/**
 * Onboarding "Your events" step (P5): which kinds of events the organizer runs.
 * Drives the "best fit" plan hint and module suggestions. Optional — Skip works.
 */
export function EventTypesStep({
  types,
  initial = [],
  onSave,
  onNext,
}: {
  types: EventTypeOption[];
  initial?: string[];
  onSave: (typeIds: string[]) => Promise<{ success: boolean; error?: string }>;
  onNext: (typeIds: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  return (
    <div className="mkt-card w-full max-w-2xl space-y-6 rounded-2xl p-6 sm:p-8">
      <div>
        <h2 className="font-display text-xl font-semibold text-[var(--mkt-ink)]">
          What events do you run?
        </h2>
        <p className="mt-1 text-sm text-[var(--mkt-muted)]">
          Pick all that apply. We&apos;ll suggest the plan and modules that fit — you can change
          this any time.
        </p>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {types.length ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {types.map((t) => {
            const on = selected.includes(t.id);
            return (
              <label
                key={t.id}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                  on
                    ? "border-[var(--mkt-accent)] bg-[var(--mkt-accent-soft)] text-[var(--mkt-ink)]"
                    : "border-[var(--mkt-line)] text-[var(--mkt-ink)]"
                }`}
              >
                <input type="checkbox" checked={on} onChange={() => toggle(t.id)} />
                {t.name}
              </label>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-[var(--mkt-muted)]">No event types are configured yet.</p>
      )}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={pending}
          className="text-sm text-[var(--mkt-muted)] underline"
          onClick={() => onNext([])}
        >
          Skip
        </button>
        <button
          type="button"
          disabled={pending}
          className="mkt-btn rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await onSave(selected);
              if (!r.success) {
                setError(r.error || "Could not save. Try again.");
                return;
              }
              onNext(selected);
            })
          }
        >
          {pending ? "Saving…" : "Continue"}
        </button>
      </div>
    </div>
  );
}
