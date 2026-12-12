/**
 * Event overview "Registration flow" (Cobalt V4): where every registration stands,
 * from sign-up to the door. Counts come from the event's registrations only.
 */

export type FlowReg = {
  /** App status (data/statusMaps regStatusFromDb): confirmed, pending, checked_in, … */
  status: string;
  proofPath?: string | null;
  paymentStatus?: string | null;
};

export type FlowStep = {
  key: "registered" | "review" | "confirmed" | "checkin";
  label: string;
  count: number;
  /** done = nothing waiting here; waiting = needs the organizer; upcoming = not started. */
  state: "done" | "waiting" | "upcoming";
  hint: string;
};

const WAITING = new Set(["pending", "pending_approval", "awaiting_payment"]);
const CONFIRMED = new Set(["confirmed", "registered", "checked_in", "attended"]);
const CHECKED_IN = new Set(["checked_in", "attended"]);
const GONE = new Set(["cancelled", "rejected", "no_show"]);
const PAID = new Set(["paid", "completed"]);

const n = (v: number) => v.toLocaleString("en-US");
const count = (v: number, one: string) => `${n(v)} ${one}${v === 1 ? "" : "s"}`;

export function registrationFlow(
  regs: FlowReg[],
  opts: { doorsOpenLabel?: string; started: boolean },
): FlowStep[] {
  let registered = 0;
  let proofs = 0;
  let approvals = 0;
  let confirmed = 0;
  let checkedIn = 0;
  for (const r of regs) {
    const s = String(r.status || "").toLowerCase();
    if (GONE.has(s)) continue;
    registered += 1;
    if (WAITING.has(s)) {
      const proof = Boolean(r.proofPath) && !PAID.has(String(r.paymentStatus || "").toLowerCase());
      if (proof) proofs += 1;
      else approvals += 1;
    }
    if (CONFIRMED.has(s)) confirmed += 1;
    if (CHECKED_IN.has(s)) checkedIn += 1;
  }
  const waiting = proofs + approvals;
  const reviewHint =
    waiting === 0
      ? "Nothing waiting"
      : [
          proofs ? count(proofs, "payment proof") : "",
          approvals ? count(approvals, "approval") : "",
        ]
          .filter(Boolean)
          .join(" · ");

  return [
    {
      key: "registered",
      label: "Registered",
      count: registered,
      state: registered > 0 ? "done" : "upcoming",
      hint: registered > 0 ? "Signed up" : "No sign-ups yet",
    },
    {
      key: "review",
      label: "Payment and approval review",
      count: waiting,
      state: waiting > 0 ? "waiting" : registered > 0 ? "done" : "upcoming",
      hint: reviewHint,
    },
    {
      key: "confirmed",
      label: "Confirmed",
      count: confirmed,
      state: confirmed > 0 ? "done" : "upcoming",
      hint: registered > 0 ? `${Math.round((confirmed / registered) * 100)}% of registered` : "—",
    },
    {
      key: "checkin",
      label: "QR check-in",
      count: checkedIn,
      // Anyone already scanned means check-in is under way, whatever the calendar says.
      state: checkedIn > 0 ? "done" : opts.started ? "waiting" : "upcoming",
      hint:
        checkedIn > 0 || opts.started
          ? confirmed > 0
            ? `${Math.round((checkedIn / confirmed) * 100)}% of confirmed`
            : "Nobody confirmed"
          : opts.doorsOpenLabel
            ? `Opens ${opts.doorsOpenLabel}`
            : "Opens on event day",
    },
  ];
}
