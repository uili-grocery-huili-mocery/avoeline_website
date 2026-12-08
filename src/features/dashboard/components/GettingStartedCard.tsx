"use client";

import { useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { buttonClass } from "@/src/lib/ui";
import { dismissConnectionsChecklistAction } from "@/src/features/connections/actions";
import type { GettingStartedStep } from "../gettingStarted.logic";
import { Card } from "@/src/shared_components/ui/Card";

/** S8 · First-run checklist for the organizer journey (dismissible). */
export function GettingStartedCard({
  organizerId,
  steps,
}: {
  organizerId: string;
  steps: GettingStartedStep[];
}) {
  const [pending, start] = useTransition();
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);

  return (
    <Card as="section" radius="2xl" className="p-5" aria-labelledby="gs-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="gs-title" className="font-display text-lg text-ink">
            Getting started
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            {doneCount} of {steps.length} done
            {next ? ` · next: ${next.label.toLowerCase()}` : ""}
          </p>
        </div>
        <button
          type="button"
          disabled={pending}
          className={buttonClass("ghost", "sm")}
          onClick={() =>
            start(async () => {
              await dismissConnectionsChecklistAction({ organizerId });
            })
          }
        >
          Hide
        </button>
      </div>

      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
        aria-label="Getting started progress"
      >
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${Math.round((doneCount / steps.length) * 100)}%` }}
        />
      </div>

      <ol className="mt-4 divide-y divide-line">
        {steps.map((s) => (
          <li key={s.key} className="flex items-start justify-between gap-3 py-2.5">
            <div className="flex min-w-0 gap-2.5">
              {s.done ? (
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-success" aria-hidden />
              ) : (
                <Circle size={18} className="mt-0.5 shrink-0 text-ink-faint" aria-hidden />
              )}
              <div className="min-w-0">
                <p
                  className={`text-sm font-medium ${s.done ? "text-ink-soft line-through" : "text-ink"}`}
                >
                  {s.label}
                  <span className="sr-only">{s.done ? " (done)" : " (to do)"}</span>
                </p>
                {!s.done ? <p className="text-xs text-ink-soft">{s.hint}</p> : null}
              </div>
            </div>
            {!s.done ? (
              <Link
                href={s.href}
                className={buttonClass(s === next ? "primary" : "secondary", "sm", "shrink-0")}
              >
                {s.cta}
              </Link>
            ) : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}
