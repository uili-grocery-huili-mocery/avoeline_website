/** Pure helpers for attendee Excel/Sheets import. */

/** Max data rows per import (excludes header). */
export const ATTENDEE_IMPORT_ROW_CAP = 500;

/** Insert chunk size inside commit. */
export const ATTENDEE_IMPORT_CHUNK_SIZE = 50;

export type ImportColumnKey =
  | "email"
  | "name"
  | "phone"
  | "tier"
  | "skip"
  // P7: organizer's own unique id (roll no., ticket no.) — re-import updates instead of duplicating.
  | "external_id"
  // P7 hackathon columns.
  | "competition"
  | "team_name"
  | "team_role"
  | "team_external_id"
  | `custom:${string}`;

/** P7 base column keys (besides custom:*), in template order. */
export const IMPORT_BASE_KEYS = ["external_id", "email", "name", "phone", "tier"] as const;
export const IMPORT_TEAM_KEYS = [
  "competition",
  "team_name",
  "team_role",
  "team_external_id",
] as const;

export type ImportFieldOption = {
  key: ImportColumnKey;
  label: string;
};

export type ParsedImportTable = {
  headers: string[];
  rows: string[][];
};

export type MappedImportRow = {
  rowIndex: number;
  email: string;
  name: string;
  phone: string;
  tier: string;
  customResponses: Record<string, string>;
  /** P7 */
  externalId: string;
  competition: string;
  teamName: string;
  teamRole: "lead" | "member" | "";
  teamExternalId: string;
};

export type ImportRowPreview =
  | { rowIndex: number; ok: true; row: MappedImportRow }
  | { rowIndex: number; ok: false; error: string; email?: string };

export function parseDelimitedText(text: string): ParsedImportTable {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
  if (!lines.length) return { headers: [], rows: [] };
  const split = (line: string) => {
    const cells: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQuotes = !inQuotes;
        continue;
      }
      if (ch === "," && !inQuotes) {
        cells.push(cur.trim());
        cur = "";
        continue;
      }
      cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  };
  const headers = split(lines[0]!).map((h) => h.trim());
  const rows = lines.slice(1).map(split);
  return { headers, rows };
}

export function matrixToTable(matrix: string[][]): ParsedImportTable {
  if (!matrix.length) return { headers: [], rows: [] };
  const headers = (matrix[0] || []).map((h) => String(h || "").trim());
  const width = headers.length;
  const rows = matrix.slice(1).map((r) => {
    const cells = r.map((c) => String(c || "").trim());
    while (cells.length < width) cells.push("");
    return cells.slice(0, width);
  });
  return { headers, rows };
}

export function guessColumnMap(headers: string[]): ImportColumnKey[] {
  return headers.map((h) => {
    const n = h.trim().toLowerCase();
    if (!n) return "skip";
    if (/(^e-?mail$|email address|attendee email)/i.test(n)) return "email";
    if (/^(full )?name$|attendee name|participant/i.test(n)) return "name";
    if (/phone|mobile|whatsapp/i.test(n)) return "phone";
    if (/^team ?(id|code|no\.?|number)$|team external/i.test(n)) return "team_external_id";
    if (/^team ?role$|^role$|lead ?\/ ?member/i.test(n)) return "team_role";
    if (/^team( name)?$/i.test(n)) return "team_name";
    if (/^(competition|track|category)$/i.test(n)) return "competition";
    if (
      /^(unique ?id|external ?id|id|roll ?no\.?|reg(istration)? ?(no\.?|number|id)|ticket ?(no\.?|number|id)|member ?id|student ?id)$/i.test(
        n,
      )
    )
      return "external_id";
    if (/^tier$|access tier|ticket/i.test(n)) return "tier";
    return "skip";
  });
}

export function mapRows(table: ParsedImportTable, columnMap: ImportColumnKey[]): MappedImportRow[] {
  return table.rows
    .map((cells, idx) => {
      let email = "";
      let name = "";
      let phone = "";
      let tier = "";
      let externalId = "";
      let competition = "";
      let teamName = "";
      let teamRoleRaw = "";
      let teamExternalId = "";
      const customResponses: Record<string, string> = {};
      columnMap.forEach((key, col) => {
        const val = String(cells[col] ?? "").trim();
        if (!key || key === "skip") return;
        if (key === "email") email = val.toLowerCase();
        else if (key === "name") name = val;
        else if (key === "phone") phone = val;
        else if (key === "tier") tier = val;
        else if (key === "external_id") externalId = val;
        else if (key === "competition") competition = val;
        else if (key === "team_name") teamName = val;
        else if (key === "team_role") teamRoleRaw = val;
        else if (key === "team_external_id") teamExternalId = val;
        else if (key.startsWith("custom:")) customResponses[key.slice(7)] = val;
      });
      return {
        rowIndex: idx + 2, // 1-based spreadsheet row (header is 1)
        email,
        name: name || email.split("@")[0] || "",
        phone,
        tier,
        customResponses,
        externalId,
        competition,
        teamName,
        teamRole: parseTeamRole(teamRoleRaw),
        teamExternalId,
      };
    })
    .filter(
      (r) => r.email || r.name || r.phone || r.externalId || Object.keys(r.customResponses).length,
    );
}

export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function previewMappedRows(
  mapped: MappedImportRow[],
  existingEmails: Set<string>,
): ImportRowPreview[] {
  const seen = new Set<string>();
  return mapped.map((row) => {
    if (!looksLikeEmail(row.email)) {
      return {
        rowIndex: row.rowIndex,
        ok: false,
        error: "Valid email required.",
        email: row.email,
      };
    }
    if (!row.name.trim()) {
      return { rowIndex: row.rowIndex, ok: false, error: "Name required.", email: row.email };
    }
    const email = row.email.toLowerCase();
    if (existingEmails.has(email) || seen.has(email)) {
      return {
        rowIndex: row.rowIndex,
        ok: false,
        error: existingEmails.has(email) ? "Already registered." : "Duplicate in file.",
        email,
      };
    }
    seen.add(email);
    return { rowIndex: row.rowIndex, ok: true, row: { ...row, email } };
  });
}

/** "Lead", "team lead", "captain", "L" → lead; "member", "M" → member; else "". */
export function parseTeamRole(raw: string): "lead" | "member" | "" {
  const v = raw.trim().toLowerCase();
  if (!v) return "";
  if (/^(l|lead|team ?lead|leader|captain|owner)$/.test(v)) return "lead";
  if (/^(m|member|participant|teammate)$/.test(v)) return "member";
  return "";
}

/** Template headers: Email, Name, Phone, Access tier, then custom field labels (skip Ignore). */
export function templateHeadersFromOptions(options: ImportFieldOption[]): string[] {
  const order: ImportColumnKey[] = ["email", "name", "phone", "tier"];
  const byKey = new Map(options.map((o) => [o.key, o.label]));
  const headers = order.map((k) => byKey.get(k) || k);
  for (const o of options) {
    if (o.key === "skip" || order.includes(o.key as ImportColumnKey)) continue;
    if (String(o.key).startsWith("custom:")) headers.push(o.label || o.key);
  }
  return headers;
}

/** Merge import batch markers into registration extra (Stage 8). */
export function withImportBatchExtra(
  extra: Record<string, unknown>,
  importBatchId: string,
): Record<string, unknown> {
  return { ...extra, imported: true, importBatchId };
}

/** Rows eligible for undo: matching batch id and not already cancelled. */
export function filterUndoableImportIds(
  rows: Array<{ id: string; status: string; importBatchId?: string | null }>,
  batchId: string,
): string[] {
  return rows
    .filter((r) => r.importBatchId === batchId && r.status !== "cancelled" && Boolean(r.id))
    .map((r) => r.id);
}

// ---------------------------------------------------------------------------
// P7 — upsert planning and hackathon team grouping (pure)
// ---------------------------------------------------------------------------

/** Existing registrations of the event, keyed for matching. Values are registration ids. */
export type ExistingIndex = {
  byEmail: Map<string, string>;
  byExternalId: Map<string, string>;
};

export type ImportPlanRow =
  | {
      rowIndex: number;
      ok: true;
      row: MappedImportRow;
      action: "create" | "update";
      /** Set when action = update. */
      registrationId?: string;
    }
  | { rowIndex: number; ok: false; error: string; email?: string };

/**
 * Decide create vs update per row. Match on the organizer's unique id first, then
 * email. Duplicates inside the file are refused (by unique id when present, else email).
 */
export function planImportRows(
  mapped: MappedImportRow[],
  existing: ExistingIndex,
): ImportPlanRow[] {
  const seenKeys = new Set<string>();
  const seenEmails = new Map<string, string>(); // email -> key that used it
  return mapped.map((row) => {
    const email = row.email.trim().toLowerCase();
    const externalId = row.externalId.trim();
    if (!looksLikeEmail(email)) {
      return { rowIndex: row.rowIndex, ok: false, error: "Valid email required.", email };
    }
    if (!row.name.trim()) {
      return { rowIndex: row.rowIndex, ok: false, error: "Name required.", email };
    }
    const key = externalId ? `id:${externalId.toLowerCase()}` : `email:${email}`;
    if (seenKeys.has(key)) {
      return {
        rowIndex: row.rowIndex,
        ok: false,
        error: externalId ? "Duplicate unique ID in file." : "Duplicate in file.",
        email,
      };
    }
    const emailOwner = seenEmails.get(email);
    if (emailOwner && emailOwner !== key) {
      return { rowIndex: row.rowIndex, ok: false, error: "Same email used twice in file.", email };
    }
    seenKeys.add(key);
    seenEmails.set(email, key);

    const byId = externalId ? existing.byExternalId.get(externalId.toLowerCase()) : undefined;
    const byEmail = existing.byEmail.get(email);
    if (byId && byEmail && byId !== byEmail) {
      return {
        rowIndex: row.rowIndex,
        ok: false,
        error: "This email already belongs to a different attendee.",
        email,
      };
    }
    const registrationId = byId || byEmail;
    return registrationId
      ? {
          rowIndex: row.rowIndex,
          ok: true,
          row: { ...row, email },
          action: "update",
          registrationId,
        }
      : { rowIndex: row.rowIndex, ok: true, row: { ...row, email }, action: "create" };
  });
}

export type ImportTrack = { id: string; name: string; maxTeamSize: number };

export type TeamPlan = {
  key: string;
  name: string;
  trackId: string;
  trackName: string;
  memberRowIndexes: number[];
  leadRowIndex: number;
};

export type TeamAssignment = { trackId: string; teamKey: string | null; isLead: boolean };

/**
 * Hackathon grouping: resolve each row's competition (by name or id; a single
 * competition is the default when blank), group rows into teams by Team ID or
 * (competition, team name), pick the lead (role "lead", else first row), and check
 * team size. Rows without a team are solo participants in their competition.
 */
export function planTeams(
  rows: Array<{ rowIndex: number; row: MappedImportRow }>,
  tracks: ImportTrack[],
): { teams: TeamPlan[]; assignments: Map<number, TeamAssignment>; errors: Map<number, string> } {
  const errors = new Map<number, string>();
  const assignments = new Map<number, TeamAssignment>();
  const byKey = new Map<string, TeamPlan & { leads: number[] }>();
  if (!tracks.length) return { teams: [], assignments, errors };

  const findTrack = (value: string): ImportTrack | undefined => {
    const v = value.trim().toLowerCase();
    if (!v) return tracks.length === 1 ? tracks[0] : undefined;
    return tracks.find((t) => t.id.toLowerCase() === v || t.name.trim().toLowerCase() === v);
  };

  for (const { rowIndex, row } of rows) {
    const track = findTrack(row.competition);
    if (!track) {
      errors.set(
        rowIndex,
        row.competition.trim()
          ? `Unknown competition "${row.competition.trim()}".`
          : "Competition required.",
      );
      continue;
    }
    const teamId = row.teamExternalId.trim().toLowerCase();
    const teamName = row.teamName.trim();
    const key = teamId
      ? `tid:${teamId}`
      : teamName
        ? `${track.id}::${teamName.toLowerCase()}`
        : null;
    if (!key) {
      assignments.set(rowIndex, { trackId: track.id, teamKey: null, isLead: false });
      continue;
    }
    let plan = byKey.get(key);
    if (!plan) {
      plan = {
        key,
        name: teamName || row.teamExternalId.trim(),
        trackId: track.id,
        trackName: track.name,
        memberRowIndexes: [],
        leadRowIndex: rowIndex,
        leads: [],
      };
      byKey.set(key, plan);
    } else if (plan.trackId !== track.id) {
      errors.set(rowIndex, `Team "${plan.name}" is already in ${plan.trackName}.`);
      continue;
    }
    if (!plan.name && teamName) plan.name = teamName;
    plan.memberRowIndexes.push(rowIndex);
    if (row.teamRole === "lead") plan.leads.push(rowIndex);
    assignments.set(rowIndex, { trackId: track.id, teamKey: key, isLead: false });
  }

  const teams: TeamPlan[] = [];
  for (const plan of byKey.values()) {
    const track = tracks.find((t) => t.id === plan.trackId)!;
    const fail = (msg: string) => {
      for (const idx of plan.memberRowIndexes) {
        errors.set(idx, msg);
        assignments.delete(idx);
      }
    };
    if (plan.leads.length > 1) {
      fail(`Team "${plan.name}" has more than one lead.`);
      continue;
    }
    if (track.maxTeamSize > 0 && plan.memberRowIndexes.length > track.maxTeamSize) {
      fail(
        `Team "${plan.name}" has ${plan.memberRowIndexes.length} members; ${track.name} allows ${track.maxTeamSize}.`,
      );
      continue;
    }
    const lead = plan.leads[0] ?? plan.memberRowIndexes[0]!;
    const a = assignments.get(lead);
    if (a) assignments.set(lead, { ...a, isLead: true });
    const { leads: _leads, ...clean } = plan;
    void _leads;
    teams.push({ ...clean, leadRowIndex: lead });
  }
  return { teams, assignments, errors };
}

/** Template headers for P7: Unique ID first; hackathon events add team columns. */
export function templateHeadersV2(options: ImportFieldOption[], hackathon: boolean): string[] {
  const base = templateHeadersFromOptions(options);
  const head = ["Unique ID", ...base];
  return hackathon ? [...head, "Competition", "Team name", "Team role", "Team ID"] : head;
}

/** S6 · Largest file accepted; it is committed in chunks of ATTENDEE_IMPORT_ROW_CAP rows. */
export const ATTENDEE_IMPORT_FILE_CAP = 5000;

/**
 * S6 · Split a big table into commit chunks of at most `size` rows, keeping every
 * row of one team in the same chunk (team external ID, else competition + team
 * name) so team creation sees the whole team. A team larger than `size` gets a
 * chunk of its own. Row order is otherwise kept.
 */
export function chunkImportTable(
  table: ParsedImportTable,
  columnMap: ImportColumnKey[],
  size = ATTENDEE_IMPORT_ROW_CAP,
): ParsedImportTable[] {
  const col = (key: ImportColumnKey) => columnMap.indexOf(key);
  const extCol = col("team_external_id");
  const nameCol = col("team_name");
  const compCol = col("competition");
  const cell = (row: string[], i: number) =>
    i >= 0
      ? String(row[i] ?? "")
          .trim()
          .toLowerCase()
      : "";

  const groups: string[][][] = [];
  const byKey = new Map<string, string[][]>();
  for (const row of table.rows) {
    const ext = cell(row, extCol);
    const name = cell(row, nameCol);
    const key = ext ? `x:${ext}` : name ? `n:${cell(row, compCol)}::${name}` : "";
    if (!key) {
      groups.push([row]);
      continue;
    }
    let g = byKey.get(key);
    if (!g) {
      g = [];
      byKey.set(key, g);
      groups.push(g);
    }
    g.push(row);
  }

  const chunks: ParsedImportTable[] = [];
  let current: string[][] = [];
  for (const g of groups) {
    if (current.length && current.length + g.length > size) {
      chunks.push({ headers: table.headers, rows: current });
      current = [];
    }
    current.push(...g);
    if (current.length >= size) {
      chunks.push({ headers: table.headers, rows: current });
      current = [];
    }
  }
  if (current.length) chunks.push({ headers: table.headers, rows: current });
  return chunks;
}

/** Columns an import may change on an existing registration (restored by undo). */
export const IMPORT_UPDATE_COLUMNS = [
  "attendee_name",
  "attendee_email",
  "attendee_phone",
  "tier",
  "pricing_tier",
  "custom_responses",
  "extra",
] as const;

export type ImportUpdateRecord = {
  id: string;
  before: Partial<Record<(typeof IMPORT_UPDATE_COLUMNS)[number], unknown>>;
  afterUpdatedAt: string | null;
};

/**
 * S6 · Undo plan. Teams with competition work (submissions / completions) are
 * kept; an updated registration is put back only if nobody changed it after the
 * import (its updated_at still matches).
 */
export function planImportUndo(input: {
  teamIds: string[];
  teamsWithWork: ReadonlySet<string>;
  updates: ImportUpdateRecord[];
  currentUpdatedAt: ReadonlyMap<string, string | null>;
}): {
  removeTeams: string[];
  keepTeams: string[];
  revert: ImportUpdateRecord[];
  changedSince: string[];
} {
  const removeTeams = input.teamIds.filter((id) => !input.teamsWithWork.has(id));
  const keepTeams = input.teamIds.filter((id) => input.teamsWithWork.has(id));
  const revert: ImportUpdateRecord[] = [];
  const changedSince: string[] = [];
  for (const u of input.updates) {
    if (!input.currentUpdatedAt.has(u.id)) continue; // row gone
    const now = input.currentUpdatedAt.get(u.id) ?? null;
    const same =
      now != null && u.afterUpdatedAt != null && Date.parse(now) === Date.parse(u.afterUpdatedAt);
    if (same) revert.push(u);
    else changedSince.push(u.id);
  }
  return { removeTeams, keepTeams, revert, changedSince };
}
