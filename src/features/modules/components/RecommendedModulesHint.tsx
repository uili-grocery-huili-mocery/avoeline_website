import Link from "next/link";
import { Check, Plus } from "lucide-react";
import { moduleHintsFor, type EventTypeOption } from "@/src/features/modules/recommendations.logic";

export type ModuleGuide = {
  types: EventTypeOption[];
  access: Record<string, boolean>;
  names: Record<string, string>;
  modulesHref: string;
};

/**
 * P5 — shows the modules recommended for the chosen event type and whether the
 * organizer already has each. Purely informational: nothing is installed here.
 */
export function RecommendedModulesHint({
  eventTypeId,
  guide,
}: {
  eventTypeId: string;
  guide?: ModuleGuide;
}) {
  if (!guide || !eventTypeId) return null;
  const hints = moduleHintsFor(eventTypeId, guide.types, guide.access, guide.names);
  if (!hints.length) return null;
  const missing = hints.filter((h) => !h.available);

  return (
    <div className="rounded-2xl border border-line bg-muted p-4">
      <p className="text-sm font-semibold text-ink">Recommended modules for this event type</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {hints.map((h) => (
          <li
            key={h.key}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
              h.available
                ? "border-success-line bg-success-soft text-success"
                : "border-line bg-paper text-ink-soft"
            }`}
          >
            {h.available ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {h.name}
            <span className="sr-only">{h.available ? "(on)" : "(not installed)"}</span>
          </li>
        ))}
      </ul>
      {missing.length ? (
        <p className="mt-2 text-xs text-ink-soft">
          {missing.length === 1 ? "One isn't" : `${missing.length} aren't`} on your account yet.{" "}
          <Link href={guide.modulesHref} className="font-medium text-ink underline" target="_blank">
            Add from Modules
          </Link>{" "}
          — you can keep building this event meanwhile.
        </p>
      ) : null}
    </div>
  );
}
