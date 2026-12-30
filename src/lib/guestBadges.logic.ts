/**
 * F8 (doc 30 §7): guest list and badges. Pure rules, unit-tested.
 */

export type GuestRow = {
  id: string;
  name: string;
  shortCode: string;
  tier: string;
  payment: string;
  status: string;
  answers: Record<string, unknown>;
  hackathonRole?: string | null;
};

/** A to Z by name (accents and case ignored), then by short code. */
export function sortGuests<T extends { name: string; shortCode: string }>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      a.name.localeCompare(b.name, "en", { sensitivity: "base" }) ||
      a.shortCode.localeCompare(b.shortCode),
  );
}

const ORG_KEY =
  /(organi[sz]ation|university|company|institute|institution|school|college|employer)/i;

/** The organization line for a badge, from the registration answers (first matching key). */
export function badgeOrganization(answers: Record<string, unknown>): string {
  for (const [k, v] of Object.entries(answers ?? {})) {
    if (ORG_KEY.test(k) && typeof v === "string" && v.trim()) return v.trim().slice(0, 80);
  }
  return "";
}

/** The role line: hackathon role when there is one, else the ticket tier. */
export function badgeRole(row: Pick<GuestRow, "hackathonRole" | "tier">): string {
  if (row.hackathonRole === "team_lead") return "Team lead";
  if (row.hackathonRole === "participant") return "Participant";
  return row.tier || "Attendee";
}

/** Stable colour per tier, cycling through the theme's chart colours. */
export function tierColor(
  tier: string,
  tiers: readonly string[],
  palette: readonly string[],
): string {
  const i = Math.max(0, tiers.indexOf(tier));
  return palette[i % palette.length] ?? palette[0] ?? "#2563eb";
}

export type BadgeLayout = "a6" | "a4x8";

export function parseBadgeLayout(v: unknown): BadgeLayout {
  return v === "a4x8" ? "a4x8" : "a6";
}

/** Page size and badge boxes in PDF points (origin bottom-left). */
export function badgeGrid(layout: BadgeLayout): {
  page: { width: number; height: number };
  boxes: Array<{ x: number; y: number; width: number; height: number }>;
} {
  if (layout === "a6") {
    return {
      page: { width: 297.64, height: 419.53 },
      boxes: [{ x: 0, y: 0, width: 297.64, height: 419.53 }],
    };
  }
  const page = { width: 595.28, height: 841.89 };
  const w = page.width / 2;
  const h = page.height / 4;
  const boxes = [];
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 2; col += 1)
      boxes.push({ x: col * w, y: page.height - (row + 1) * h, width: w, height: h });
  }
  return { page, boxes };
}

/** Escape text for the printable HTML guest list. */
export function escHtml(s: unknown): string {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

/** A self-contained, printable guest list page (A to Z, short code, tier, payment, tick box). */
export function guestListHtml(input: {
  eventTitle: string;
  rows: readonly GuestRow[];
  colors: { ink: string; soft: string; line: string; paper: string };
}): string {
  const rows = sortGuests(input.rows);
  const c = input.colors;
  const body = rows
    .map(
      (r, i) =>
        `<tr><td class="n">${i + 1}</td><td>${escHtml(r.name)}</td><td class="m">${escHtml(r.shortCode)}</td><td>${escHtml(r.tier)}</td><td>${escHtml(r.payment)}</td><td class="t"><span class="box"></span></td></tr>`,
    )
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Guest list · ${escHtml(input.eventTitle)}</title><style>
*{box-sizing:border-box}body{margin:0;padding:24px;font:14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:${c.ink};background:${c.paper}}
h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:${c.soft}}button{font:inherit;padding:8px 14px;border:1px solid ${c.line};border-radius:8px;background:${c.paper};color:${c.ink};cursor:pointer}
.wrap{overflow-x:auto}table{width:100%;min-width:560px;border-collapse:collapse}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid ${c.line};vertical-align:middle}
th{font-size:12px;color:${c.soft};font-weight:600}.n{width:40px;color:${c.soft}}.m{font-family:ui-monospace,Menlo,monospace;white-space:nowrap}.t{width:60px;text-align:center}
.box{display:inline-block;width:16px;height:16px;border:1.5px solid ${c.ink};border-radius:3px}
@media print{body{padding:0}button,.no-print{display:none}tr{break-inside:avoid}}
</style></head><body><h1>${escHtml(input.eventTitle)}</h1><p>Guest list · ${rows.length} people · A to Z</p>
<p class="no-print"><button onclick="window.print()">Print</button></p>
<div class="wrap"><table><thead><tr><th>#</th><th>Name</th><th>Short code</th><th>Tier</th><th>Payment</th><th>Here</th></tr></thead><tbody>${body}</tbody></table></div></body></html>`;
}
