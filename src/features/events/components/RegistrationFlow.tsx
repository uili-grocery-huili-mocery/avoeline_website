import type { FlowStep } from "../overviewFlow.logic";

const STATE: Record<FlowStep["state"], { bar: string; label: string; text: string }> = {
  done: { bar: "bg-primary", label: "Done", text: "text-accent" },
  waiting: { bar: "bg-warning", label: "Waiting", text: "text-warning" },
  upcoming: { bar: "bg-line-loud", label: "Not started", text: "text-ink-soft" },
};

/**
 * Cobalt "Registration flow": four stages side by side, each with its count, a coloured
 * bar and the state in words (colour is never the only signal).
 */
export default function RegistrationFlow({ steps }: { steps: FlowStep[] }) {
  return (
    <div>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s) => {
          const st = STATE[s.state];
          return (
            <li key={s.key} className="rounded-xl border border-line p-4">
              <span className={`block h-1 rounded-full ${st.bar}`} aria-hidden="true" />
              <p className={`mt-3 text-xs font-medium ${st.text}`}>{st.label}</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">
                {s.count.toLocaleString("en-US")}
              </p>
              <p className="text-sm font-medium text-ink">{s.label}</p>
              <p className="mt-0.5 text-xs text-ink-soft">{s.hint}</p>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-xs text-ink-soft">
        Blue is done, amber is waiting on you, grey has not started yet.
      </p>
    </div>
  );
}
