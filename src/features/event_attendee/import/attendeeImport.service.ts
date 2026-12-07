import "server-only";

import { randomUUID } from "crypto";
import ExcelJS from "exceljs";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { EventService } from "@/src/services/event.service";
import { checkPlanLimit } from "@/src/features/plans/planLimits.service";
import { RegService } from "@/src/services/registeration.service";
import { isPaidEvent } from "@/src/features/registration/registration.service";
import {
  listAllFields,
  fieldsToCustomForm,
} from "@/src/features/registration/forms/formFields.service";
import { sanitizeAnswers } from "@/src/lib/customFields";
import { generateAndHostQr } from "@/src/features/registration/qr";
import { generateShortCode } from "@/src/features/registration/shortCode";
import { isShortCodeUniqueViolation } from "@/src/features/registration/allocateShortCode";
import { readSpreadsheetValuesForActor } from "@/src/features/connections/server/sheetRead.service";
import {
  ATTENDEE_IMPORT_CHUNK_SIZE,
  ATTENDEE_IMPORT_FILE_CAP,
  ATTENDEE_IMPORT_ROW_CAP,
  filterUndoableImportIds,
  IMPORT_UPDATE_COLUMNS,
  mapRows,
  matrixToTable,
  parseDelimitedText,
  planImportRows,
  planImportUndo,
  planTeams,
  templateHeadersV2,
  withImportBatchExtra,
  type ExistingIndex,
  type ImportColumnKey,
  type ImportFieldOption,
  type ImportPlanRow,
  type ImportUpdateRecord,
  type MappedImportRow,
  type ParsedImportTable,
  type TeamAssignment,
  type TeamPlan,
} from "./attendeeImport.logic";
import { listTracks, joinCodeTaken } from "@/src/features/hackathon/hackathon.service";
import { makeJoinCode } from "@/src/features/hackathon/types";
import {
  createHackathonTeamWithMembers,
  patchRegistration,
} from "@/src/features/hackathon/teamWrite";
import type { EmailIncludeBlock } from "@/src/features/event_attendee/emailTypes";
import {
  queueTicketEmails,
  type QueuedEmails,
} from "@/src/features/event_attendee/queueEmails.service";

/** Tracks = competitions; present only on hackathon events. Read failure → none. */
async function importTracks(eventId: string) {
  const tracks = await listTracks(eventId).catch(() => []);
  return tracks.map((t) => ({
    id: t.id,
    name: t.name,
    maxTeamSize: Number(t.maxTeamSize) || 0,
  }));
}

export async function importFieldOptions(eventId: string): Promise<ImportFieldOption[]> {
  const base: ImportFieldOption[] = [
    { key: "skip", label: "Ignore" },
    { key: "external_id", label: "Unique ID" },
    { key: "email", label: "Email" },
    { key: "name", label: "Name" },
    { key: "phone", label: "Phone" },
    { key: "tier", label: "Access tier" },
  ];
  const [fields, tracks] = await Promise.all([
    listAllFields(eventId).catch(() => []),
    importTracks(eventId),
  ]);
  if (tracks.length) {
    base.push(
      { key: "competition", label: "Competition" },
      { key: "team_name", label: "Team name" },
      { key: "team_role", label: "Team role (lead/member)" },
      { key: "team_external_id", label: "Team ID" },
    );
  }
  for (const f of fields) {
    if (["name", "email", "phone"].includes(f.key)) continue;
    base.push({ key: `custom:${f.key}`, label: f.label || f.key });
  }
  return base;
}

/** Build XLSX template bytes (header row only) for free-event roster import. */
export async function buildAttendeeImportTemplateBuffer(eventId: string): Promise<{
  filename: string;
  base64: string;
}> {
  const [options, tracks] = await Promise.all([importFieldOptions(eventId), importTracks(eventId)]);
  const hackathon = tracks.length > 0;
  const headers = templateHeadersV2(options, hackathon);
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Attendees");
  sheet.addRow(headers);
  sheet.getRow(1).font = { bold: true };
  const help = wb.addWorksheet("How to fill");
  const lines = [
    "One row per person. Email and Name are required.",
    "Unique ID (optional): your own id, e.g. roll no. or ticket no. Re-importing the same ID updates that person instead of adding them twice. Without it, email is used.",
    "Each person gets their own QR ticket and short code (AVO-XXXXXX) automatically.",
  ];
  if (hackathon) {
    lines.push(
      `Competition: one of — ${tracks.map((t) => t.name).join(", ")}${tracks.length === 1 ? " (can be left blank)" : ""}.`,
      "Team name: people with the same team name in the same competition form one team. Leave blank for solo participants.",
      "Team role: lead or member. One lead per team; if none, the first row of the team becomes lead.",
      "Team ID (optional): use instead of team name to group people (useful when names repeat).",
      `Max team size per competition: ${tracks.map((t) => `${t.name} ${t.maxTeamSize || "—"}`).join(", ")}.`,
    );
  }
  for (const l of lines) help.addRow([l]);
  help.getColumn(1).width = 120;
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return {
    filename: "attendee-import-template.xlsx",
    base64: buf.toString("base64"),
  };
}

export async function parseUploadBuffer(buf: Buffer, filename: string): Promise<ParsedImportTable> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    return parseDelimitedText(buf.toString("utf8"));
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  const sheet = wb.worksheets[0];
  if (!sheet) return { headers: [], rows: [] };
  const matrix: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = row.values;
    const arr = Array.isArray(values) ? values.slice(1) : [];
    matrix.push(arr.map((c) => String(c ?? "").trim()));
  });
  return matrixToTable(matrix);
}

export async function readGoogleSheetTable(opts: {
  actorId: string;
  connectionId: string;
  spreadsheetId: string;
}): Promise<ParsedImportTable> {
  const matrix = await readSpreadsheetValuesForActor({
    actorId: opts.actorId,
    connectionId: opts.connectionId,
    spreadsheetId: opts.spreadsheetId,
  });
  return matrixToTable(matrix);
}

export type ImportPreviewRow = ImportPlanRow & {
  /** Hackathon: competition / team this row lands in. */
  competition?: string;
  team?: string;
  lead?: boolean;
};

export type ImportDryRun = {
  paidBlocked: boolean;
  previews: ImportPreviewRow[];
  willCreate: number;
  willUpdate: number;
  teams: Array<{ name: string; competition: string; members: number }>;
};

function externalIdOf(extra: unknown): string {
  if (!extra || typeof extra !== "object" || Array.isArray(extra)) return "";
  return String((extra as Record<string, unknown>).externalId || "").trim();
}

/** Plan an import: create vs update per row, plus hackathon team grouping. */
async function planImport(opts: {
  eventId: string;
  table: ParsedImportTable;
  columnMap: ImportColumnKey[];
}) {
  const event = await EventService.getEventByID(opts.eventId);
  if (!event) throw new Error("Event not found.");
  if (opts.table.rows.length > ATTENDEE_IMPORT_FILE_CAP) {
    throw new Error(`Too many rows (max ${ATTENDEE_IMPORT_FILE_CAP}). Split the file.`);
  }
  const [regs, tracks, { data: extraRows }] = await Promise.all([
    RegService.getRegsOfEvent(opts.eventId),
    importTracks(opts.eventId),
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id, extra, status")
      .eq("event_id", opts.eventId)
      .neq("status", "cancelled"),
  ]);
  const existing: ExistingIndex = { byEmail: new Map(), byExternalId: new Map() };
  for (const r of regs) {
    if (r.status === "cancelled") continue;
    const email = (r.attendee?.email || "").trim().toLowerCase();
    if (email && !existing.byEmail.has(email)) existing.byEmail.set(email, r.registrationId);
  }
  for (const r of extraRows ?? []) {
    const ext = externalIdOf(r.extra).toLowerCase();
    if (ext) existing.byExternalId.set(ext, String(r.id));
  }

  const mapped = mapRows(opts.table, opts.columnMap);
  const plan = planImportRows(mapped, existing);
  const okRows = plan.filter((p): p is Extract<ImportPlanRow, { ok: true }> => p.ok);
  const teamPlan = planTeams(
    okRows.map((p) => ({ rowIndex: p.rowIndex, row: p.row })),
    tracks,
  );
  const trackName = new Map(tracks.map((t) => [t.id, t.name]));
  const teamByKey = new Map(teamPlan.teams.map((t) => [t.key, t]));
  const previews: ImportPreviewRow[] = plan.map((p) => {
    if (!p.ok) return p;
    const err = teamPlan.errors.get(p.rowIndex);
    if (err) return { rowIndex: p.rowIndex, ok: false as const, error: err, email: p.row.email };
    const a = teamPlan.assignments.get(p.rowIndex);
    if (!a) return p;
    return {
      ...p,
      competition: trackName.get(a.trackId) || "",
      team: a.teamKey ? teamByKey.get(a.teamKey)?.name || "" : "",
      lead: a.isLead,
    };
  });
  return { event, previews, teamPlan, tracks };
}

export async function dryRunAttendeeImport(opts: {
  eventId: string;
  table: ParsedImportTable;
  columnMap: ImportColumnKey[];
  /** P7: organizer confirms everyone in the file already paid (paid events). */
  paidConfirmed?: boolean;
}): Promise<ImportDryRun> {
  const { event, previews, teamPlan, tracks } = await planImport(opts);
  const paidBlocked = isPaidEvent(event) && !opts.paidConfirmed;
  const ok = previews.filter((p) => p.ok);
  const trackName = new Map(tracks.map((t) => [t.id, t.name]));
  return {
    paidBlocked,
    previews,
    willCreate: paidBlocked ? 0 : ok.filter((p) => p.ok && p.action === "create").length,
    willUpdate: paidBlocked ? 0 : ok.filter((p) => p.ok && p.action === "update").length,
    teams: teamPlan.teams.map((t) => ({
      name: t.name,
      competition: trackName.get(t.trackId) || "",
      members: t.memberRowIndexes.length,
    })),
  };
}

async function insertImportedRow(opts: {
  eventId: string;
  organizerId: string;
  row: MappedImportRow;
  customForm: ReturnType<typeof fieldsToCustomForm>;
  importBatchId: string;
  paidOffline: boolean;
  assignment?: TeamAssignment;
}): Promise<{ ok: true; registrationId: string } | { ok: false; error: string }> {
  const registrationId = randomUUID();
  const now = new Date().toISOString();
  const status = "confirmed";
  const qr = await generateAndHostQr({
    registrationId,
    eventId: opts.eventId,
  });
  const customResponses = sanitizeAnswers(opts.customForm, opts.row.customResponses);
  let shortCode = generateShortCode();
  let lastError = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    shortCode = attempt === 0 ? shortCode : generateShortCode();
    const { error } = await supabaseAdmin.from(TABLES.REGISTRATIONS).insert({
      id: registrationId,
      event_id: opts.eventId,
      user_id: null,
      attendee_name: opts.row.name.trim(),
      attendee_email: opts.row.email.trim().toLowerCase(),
      attendee_phone: opts.row.phone || null,
      organizer_id: opts.organizerId,
      status,
      waitlist_position: null,
      invite_id: null,
      custom_responses: customResponses,
      registration_source: "admin_panel",
      tier: opts.row.tier || "General",
      pricing_tier: opts.row.tier || "General",
      final_price: 0,
      payment_status: "completed",
      amount_paid: 0,
      payment_proof_path: null,
      checked_in: false,
      qr_code_data: qr?.data || "",
      qr_code_image_url: null,
      short_code: shortCode,
      certificate_issued: false,
      ticket_tier_id: null,
      promo_code_used: null,
      communications: [],
      status_history: [{ status, timestamp: now, note: "Imported by organizer" }],
      group_id: null,
      extra: withImportBatchExtra(
        {
          attendee: {
            name: opts.row.name.trim(),
            email: opts.row.email.trim().toLowerCase(),
            phone: opts.row.phone || "",
          },
          shortCode,
          ...(opts.row.externalId.trim() ? { externalId: opts.row.externalId.trim() } : {}),
          ...(opts.paidOffline ? { paidOffline: true } : {}),
          ...(opts.assignment
            ? {
                hackathonTrackId: opts.assignment.trackId,
                hackathonRole: opts.assignment.teamKey
                  ? opts.assignment.isLead
                    ? "team_lead"
                    : "participant"
                  : "team_lead",
              }
            : {}),
        },
        opts.importBatchId,
      ),
      created_at: now,
      updated_at: now,
    });
    if (!error) return { ok: true, registrationId };
    if (!isShortCodeUniqueViolation(error)) return { ok: false, error: error.message };
    lastError = error.message;
  }
  return { ok: false, error: lastError || "Could not allocate short_code" };
}

/** Re-import of an existing person: refresh contact details; QR / short code unchanged. */
async function updateImportedRow(opts: {
  registrationId: string;
  row: MappedImportRow;
  customForm: ReturnType<typeof fieldsToCustomForm>;
  assignment?: TeamAssignment;
}): Promise<{ ok: true; before: ImportUpdateRecord["before"] } | { ok: false; error: string }> {
  const { data: current, error: readErr } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select(
      "attendee_name, attendee_email, attendee_phone, tier, pricing_tier, custom_responses, extra",
    )
    .eq("id", opts.registrationId)
    .maybeSingle();
  if (readErr || !current)
    return { ok: false, error: readErr?.message || "Registration not found." };
  const extra = (current.extra && typeof current.extra === "object" ? current.extra : {}) as Record<
    string,
    unknown
  >;
  const answers = sanitizeAnswers(opts.customForm, opts.row.customResponses);
  const prevAttendee = (
    extra.attendee && typeof extra.attendee === "object" ? extra.attendee : {}
  ) as Record<string, unknown>;
  const nextExtra: Record<string, unknown> = {
    ...extra,
    attendee: {
      ...prevAttendee,
      name: opts.row.name.trim(),
      email: opts.row.email.trim().toLowerCase(),
      phone: opts.row.phone || String(prevAttendee.phone || ""),
    },
    ...(opts.row.externalId.trim() ? { externalId: opts.row.externalId.trim() } : {}),
  };
  // Track only filled when the person is not on a team yet (team moves are manual).
  if (opts.assignment && !extra.hackathonTeamId && !extra.hackathon_team_id) {
    nextExtra.hackathonTrackId = opts.assignment.trackId;
  }
  const { error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .update({
      attendee_name: opts.row.name.trim(),
      attendee_email: opts.row.email.trim().toLowerCase(),
      ...(opts.row.phone ? { attendee_phone: opts.row.phone } : {}),
      ...(opts.row.tier ? { tier: opts.row.tier, pricing_tier: opts.row.tier } : {}),
      custom_responses: {
        ...((current.custom_responses as Record<string, unknown>) || {}),
        ...answers,
      },
      extra: nextExtra,
      updated_at: new Date().toISOString(),
    })
    .eq("id", opts.registrationId);
  if (error) return { ok: false, error: error.message };
  // S6: what undo restores.
  const before = Object.fromEntries(
    IMPORT_UPDATE_COLUMNS.map((c) => [
      c,
      (current as unknown as Record<string, unknown>)[c] ?? null,
    ]),
  );
  return { ok: true, before };
}

/** Create hackathon teams for planned groups whose members are not on a team yet. */
async function createImportedTeams(opts: {
  eventId: string;
  organizerId: string;
  teams: TeamPlan[];
  regIdByRow: Map<number, string>;
  rowByIndex: Map<number, MappedImportRow>;
  tracks: Array<{ id: string; maxTeamSize: number }>;
}): Promise<{ teamIds: string[]; skipped: Array<{ team: string; reason: string }> }> {
  const teamIds: string[] = [];
  const skipped: Array<{ team: string; reason: string }> = [];
  if (!opts.teams.length) return { teamIds, skipped };
  const { data: existingTeams } = await supabaseAdmin
    .from(TABLES.HACKATHON_TEAMS)
    .select("name, track_id, member_registration_ids")
    .eq("event_id", opts.eventId);
  const onTeam = new Set<string>(
    (existingTeams ?? []).flatMap((t) => (t.member_registration_ids as string[] | null) ?? []),
  );
  const nameTaken = new Set(
    (existingTeams ?? []).map((t) => `${t.track_id}::${String(t.name).trim().toLowerCase()}`),
  );

  for (const team of opts.teams) {
    const ids = team.memberRowIndexes
      .map((i) => opts.regIdByRow.get(i))
      .filter(Boolean) as string[];
    if (ids.length !== team.memberRowIndexes.length) {
      skipped.push({ team: team.name, reason: "Some members could not be imported." });
      continue;
    }
    if (nameTaken.has(`${team.trackId}::${team.name.trim().toLowerCase()}`)) {
      skipped.push({
        team: team.name,
        reason: "A team with this name already exists — members not changed.",
      });
      continue;
    }
    if (ids.some((id) => onTeam.has(id))) {
      skipped.push({ team: team.name, reason: "A member is already on another team." });
      continue;
    }
    const leadId = opts.regIdByRow.get(team.leadRowIndex)!;
    const members = team.memberRowIndexes.map((i) => {
      const row = opts.rowByIndex.get(i)!;
      const registrationId = opts.regIdByRow.get(i)!;
      return {
        registrationId,
        name: row.name.trim(),
        email: row.email.trim().toLowerCase(),
        isOwner: registrationId === leadId,
      };
    });
    const track = opts.tracks.find((t) => t.id === team.trackId);
    const created = await createHackathonTeamWithMembers({
      eventId: opts.eventId,
      organizerId: opts.organizerId,
      trackId: team.trackId,
      name: team.name,
      members,
      maxTeamSize: Math.max(track?.maxTeamSize || 0, members.length),
      fee: 0,
      allocateJoinCode: async () => {
        for (let attempt = 0; attempt < 6; attempt += 1) {
          const candidate = makeJoinCode();
          if (!(await joinCodeTaken(candidate))) return candidate;
        }
        return null;
      },
    }).catch((err) => ({
      ok: false as const,
      error: err instanceof Error ? err.message : "failed",
    }));
    if (!created.ok) {
      skipped.push({ team: team.name, reason: created.error });
      continue;
    }
    // Members also carry the competition (createHackathonTeamWithMembers sets team + role).
    await Promise.all(
      ids.map((id) =>
        patchRegistration(id, { extra: { hackathonTrackId: team.trackId } }).catch(() => undefined),
      ),
    );
    teamIds.push(created.teamId);
    ids.forEach((id) => onTeam.add(id));
  }
  return { teamIds, skipped };
}

export async function commitAttendeeImport(opts: {
  eventId: string;
  table: ParsedImportTable;
  columnMap: ImportColumnKey[];
  paidConfirmed?: boolean;
  /** S6: later chunks of one big file append to the first chunk's batch. */
  batchId?: string | null;
  actorId?: string | null;
}): Promise<{
  batchId: string | null;
  registrationIds: string[];
  created: number;
  updated: number;
  skipped: number;
  teamIds: string[];
  teamsSkipped: Array<{ team: string; reason: string }>;
  errors: Array<{ rowIndex: number; error: string }>;
}> {
  const empty = {
    batchId: null,
    registrationIds: [] as string[],
    created: 0,
    updated: 0,
    skipped: 0,
    teamIds: [] as string[],
    teamsSkipped: [] as Array<{ team: string; reason: string }>,
  };
  const { event, previews, teamPlan, tracks } = await planImport(opts);
  if (isPaidEvent(event) && !opts.paidConfirmed) {
    return {
      ...empty,
      errors: [
        {
          rowIndex: 0,
          error: "This is a paid event. Confirm everyone in the file has already paid to import.",
        },
      ],
    };
  }
  const okRows = previews.filter(
    (p): p is Extract<ImportPreviewRow, { ok: true }> => p.ok === true,
  );
  const toCreate = okRows.filter((p) => p.action === "create");

  // P3: refuse the whole batch up front if new people would exceed the plan limit.
  const attendeeLimit = await checkPlanLimit({
    organizerId: event.organizerId,
    kind: "attendees",
    eventId: opts.eventId,
    adding: toCreate.length,
  });
  if (!attendeeLimit.allowed) {
    return { ...empty, errors: [{ rowIndex: 0, error: attendeeLimit.message }] };
  }

  const fields = await listAllFields(opts.eventId).catch(() => []);
  const customForm = fieldsToCustomForm(fields);
  const importBatchId = await openImportBatch({
    eventId: opts.eventId,
    organizerId: event.organizerId,
    actorId: opts.actorId ?? null,
    batchId: opts.batchId ?? null,
  });
  if (!importBatchId) {
    return {
      ...empty,
      errors: [{ rowIndex: 0, error: "That import batch can no longer be added to." }],
    };
  }
  const updates: ImportUpdateRecord[] = [];
  const errors: Array<{ rowIndex: number; error: string }> = [];
  const registrationIds: string[] = [];
  const regIdByRow = new Map<number, string>();
  let updated = 0;
  for (const p of previews) {
    if (!p.ok) errors.push({ rowIndex: p.rowIndex, error: p.error });
  }

  for (let i = 0; i < okRows.length; i += ATTENDEE_IMPORT_CHUNK_SIZE) {
    const chunk = okRows.slice(i, i + ATTENDEE_IMPORT_CHUNK_SIZE);
    for (const p of chunk) {
      const assignment = teamPlan.assignments.get(p.rowIndex);
      if (p.action === "update" && p.registrationId) {
        const r = await updateImportedRow({
          registrationId: p.registrationId,
          row: p.row,
          customForm,
          assignment,
        });
        if (r.ok) {
          updated += 1;
          regIdByRow.set(p.rowIndex, p.registrationId);
          updates.push({ id: p.registrationId, before: r.before, afterUpdatedAt: null });
        } else errors.push({ rowIndex: p.rowIndex, error: r.error });
        continue;
      }
      const r = await insertImportedRow({
        eventId: opts.eventId,
        organizerId: event.organizerId,
        row: p.row,
        customForm,
        importBatchId,
        paidOffline: isPaidEvent(event),
        assignment,
      });
      if (r.ok) {
        registrationIds.push(r.registrationId);
        regIdByRow.set(p.rowIndex, r.registrationId);
      } else errors.push({ rowIndex: p.row.rowIndex, error: r.error });
    }
  }

  const { teamIds, skipped: teamsSkipped } = await createImportedTeams({
    eventId: opts.eventId,
    organizerId: event.organizerId,
    teams: teamPlan.teams,
    regIdByRow,
    rowByIndex: new Map(okRows.map((p) => [p.rowIndex, p.row])),
    tracks,
  });

  // S6: stamp "after" times once teams are made (team creation touches members too),
  // so undo can tell whether anyone edited the row since.
  if (updates.length) {
    const { data: stamps } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id, updated_at")
      .in(
        "id",
        updates.map((u) => u.id),
      );
    const at = new Map((stamps ?? []).map((r) => [String(r.id), String(r.updated_at ?? "")]));
    for (const u of updates) u.afterUpdatedAt = at.get(u.id) || null;
  }
  await appendImportBatch(importBatchId, { registrationIds, teamIds, updates });

  const created = registrationIds.length;
  const changed = created + updated + teamIds.length > 0;
  return {
    batchId: changed || opts.batchId ? importBatchId : null,
    registrationIds,
    created,
    updated,
    skipped: previews.length - created - updated,
    teamIds,
    teamsSkipped,
    errors,
  };
}

type BatchRow = {
  id: string;
  event_id: string;
  registration_ids: string[] | null;
  team_ids: string[] | null;
  updates: ImportUpdateRecord[] | null;
  undone_at: string | null;
};

/** S6 · New batch, or the existing one when a later chunk appends (same event, not undone). */
async function openImportBatch(opts: {
  eventId: string;
  organizerId: string;
  actorId: string | null;
  batchId: string | null;
}): Promise<string | null> {
  if (opts.batchId) {
    const { data } = await supabaseAdmin
      .from(TABLES.ATTENDEE_IMPORT_BATCHES)
      .select("id, event_id, undone_at")
      .eq("id", opts.batchId)
      .maybeSingle();
    if (!data || data.event_id !== opts.eventId || data.undone_at) return null;
    return String(data.id);
  }
  const id = randomUUID();
  const { error } = await supabaseAdmin.from(TABLES.ATTENDEE_IMPORT_BATCHES).insert({
    id,
    event_id: opts.eventId,
    organizer_id: opts.organizerId,
    created_by: opts.actorId,
  });
  // Table missing (migration not applied) → still import; undo falls back to the extra marker.
  if (error) logger.warn("[attendeeImport] batch insert failed", { err: error.message });
  return id;
}

async function appendImportBatch(
  batchId: string,
  add: { registrationIds: string[]; teamIds: string[]; updates: ImportUpdateRecord[] },
): Promise<void> {
  if (!add.registrationIds.length && !add.teamIds.length && !add.updates.length) return;
  const { data } = await supabaseAdmin
    .from(TABLES.ATTENDEE_IMPORT_BATCHES)
    .select("registration_ids, team_ids, updates")
    .eq("id", batchId)
    .maybeSingle();
  if (!data) return;
  const { error } = await supabaseAdmin
    .from(TABLES.ATTENDEE_IMPORT_BATCHES)
    .update({
      registration_ids: [...((data.registration_ids as string[]) ?? []), ...add.registrationIds],
      team_ids: [...((data.team_ids as string[]) ?? []), ...add.teamIds],
      updates: [...((data.updates as ImportUpdateRecord[]) ?? []), ...add.updates],
    })
    .eq("id", batchId);
  if (error) logger.warn("[attendeeImport] batch append failed", { err: error.message });
}

export type UndoImportResult = {
  cancelled: number;
  reverted: number;
  teamsRemoved: number;
  teamsKept: number;
  changedSince: number;
};

/**
 * S6 · Undo everything one import did: delete the teams it created (teams with
 * submissions or task completions are kept), cancel the registrations it created,
 * and restore re-imported registrations nobody has edited since.
 */
export async function undoAttendeeImport(opts: {
  eventId: string;
  batchId: string;
}): Promise<UndoImportResult> {
  const { data: batch } = await supabaseAdmin
    .from(TABLES.ATTENDEE_IMPORT_BATCHES)
    .select("id, event_id, registration_ids, team_ids, updates, undone_at")
    .eq("id", opts.batchId)
    .maybeSingle();
  const row = batch as BatchRow | null;
  if (row && row.event_id !== opts.eventId)
    throw new Error("That import belongs to another event.");
  if (row?.undone_at) throw new Error("This import was already undone.");

  // 1. Teams.
  const teamIds = row?.team_ids ?? [];
  let teamsWithWork = new Set<string>();
  if (teamIds.length) {
    const [{ data: subs }, { data: done }] = await Promise.all([
      supabaseAdmin
        .from(TABLES.HACKATHON_TASK_SUBMISSIONS)
        .select("team_id")
        .in("team_id", teamIds),
      supabaseAdmin
        .from(TABLES.HACKATHON_TASK_COMPLETIONS)
        .select("hackathon_team_id")
        .in("hackathon_team_id", teamIds),
    ]);
    teamsWithWork = new Set([
      ...(subs ?? []).map((r) => String(r.team_id)),
      ...(done ?? []).map((r) => String(r.hackathon_team_id)),
    ]);
  }

  // 3. (read first) Which updated rows are untouched since the import.
  const updates = row?.updates ?? [];
  const { data: stamps } = updates.length
    ? await supabaseAdmin
        .from(TABLES.REGISTRATIONS)
        .select("id, updated_at")
        .eq("event_id", opts.eventId)
        .in(
          "id",
          updates.map((u) => u.id),
        )
    : { data: [] as { id: string; updated_at: string | null }[] };
  const plan = planImportUndo({
    teamIds,
    teamsWithWork,
    updates,
    currentUpdatedAt: new Map(
      (stamps ?? []).map((r) => [String(r.id), r.updated_at ? String(r.updated_at) : null]),
    ),
  });

  if (plan.removeTeams.length) {
    const { error } = await supabaseAdmin
      .from(TABLES.HACKATHON_TEAMS)
      .delete()
      .eq("event_id", opts.eventId)
      .in("id", plan.removeTeams);
    if (error) throw new Error(error.message);
  }

  // 2. Created registrations (batch record, else the legacy extra marker).
  let created = row?.registration_ids ?? [];
  if (!row) {
    const { data: rows, error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("id, status, extra")
      .eq("event_id", opts.eventId)
      .contains("extra", { importBatchId: opts.batchId })
      .limit(ATTENDEE_IMPORT_FILE_CAP);
    if (error) throw new Error(error.message);
    created = filterUndoableImportIds(
      (rows ?? []).map((r) => ({
        id: String(r.id),
        status: String(r.status || ""),
        importBatchId:
          r.extra && typeof r.extra === "object" && !Array.isArray(r.extra)
            ? String((r.extra as Record<string, unknown>).importBatchId || "")
            : null,
      })),
      opts.batchId,
    );
  }
  const now = new Date().toISOString();
  let cancelled = 0;
  for (let i = 0; i < created.length; i += ATTENDEE_IMPORT_ROW_CAP) {
    const ids = created.slice(i, i + ATTENDEE_IMPORT_ROW_CAP);
    // Soft-cancel (D6): status is enough for undo; rows stay for the audit trail.
    const { data: upd, error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .update({ status: "cancelled", updated_at: now } as never)
      .in("id", ids)
      .eq("event_id", opts.eventId)
      .neq("status", "cancelled")
      .select("id");
    if (error) throw new Error(error.message);
    cancelled += upd?.length ?? 0;
  }

  // 3. Restore updated registrations.
  let reverted = 0;
  for (const u of plan.revert) {
    const { error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .update({ ...u.before, updated_at: now } as never)
      .eq("id", u.id)
      .eq("event_id", opts.eventId);
    if (!error) reverted += 1;
  }

  const summary: UndoImportResult = {
    cancelled,
    reverted,
    teamsRemoved: plan.removeTeams.length,
    teamsKept: plan.keepTeams.length,
    changedSince: plan.changedSince.length,
  };
  if (row) {
    await supabaseAdmin
      .from(TABLES.ATTENDEE_IMPORT_BATCHES)
      .update({ undone_at: now, undo_summary: summary })
      .eq("id", row.id);
  }
  return summary;
}

/**
 * Optional post-import ticket emails (default off in UI). P8: queued through the
 * outbox (bulk lane) — plan caps apply and big lists spread over days.
 */
export async function sendImportedAttendeeConfirmations(opts: {
  eventId: string;
  registrationIds: string[];
  actorId: string;
}): Promise<QueuedEmails> {
  const event = await EventService.getEventByID(opts.eventId);
  if (!event) throw new Error("Event not found.");
  const ids = new Set([...new Set(opts.registrationIds)].slice(0, ATTENDEE_IMPORT_FILE_CAP));
  if (!ids.size) return { batchId: null, sentNow: 0, queued: 0, notQueued: 0 };
  const regs = (await RegService.getRegsOfEvent(opts.eventId)).filter((r) =>
    ids.has(r.registrationId),
  );
  return queueTicketEmails({ event, actorId: opts.actorId, registrations: regs });
}

const TEAM_PACK_BLOCKS: EmailIncludeBlock[] = [
  "team_name",
  "competition",
  "event_details",
  "ticket_url",
  "qr_code",
  "team_members",
  "email_members_qr",
];

/**
 * P7 team QR packs: one email per imported team, to the lead, listing every member
 * with their QR code. People not on an imported team get their own ticket email.
 * P8: both go through the outbox (bulk lane) so plan caps and multi-day spreading apply.
 */
export async function sendImportTeamPacks(opts: {
  eventId: string;
  teamIds: string[];
  registrationIds: string[];
  actorId: string;
}): Promise<{ teams: QueuedEmails; solo: QueuedEmails }> {
  const event = await EventService.getEventByID(opts.eventId);
  if (!event) throw new Error("Event not found.");
  const teamIds = [...new Set(opts.teamIds)].slice(0, ATTENDEE_IMPORT_FILE_CAP);
  const { data: teams } = teamIds.length
    ? await supabaseAdmin
        .from(TABLES.HACKATHON_TEAMS)
        .select("id, member_registration_ids, extra")
        .eq("event_id", opts.eventId)
        .in("id", teamIds)
    : {
        data: [] as Array<{ id: string; member_registration_ids: string[] | null; extra: unknown }>,
      };

  const regs = await RegService.getRegsOfEvent(opts.eventId);
  const byId = new Map(regs.map((r) => [r.registrationId, r]));
  const covered = new Set<string>();
  const leads = [];
  for (const t of teams ?? []) {
    const memberIds = (t.member_registration_ids as string[] | null) ?? [];
    memberIds.forEach((id) => covered.add(id));
    const members = ((t.extra as { members?: Array<{ registrationId: string; isOwner?: boolean }> })
      ?.members ?? []) as Array<{ registrationId: string; isOwner?: boolean }>;
    const leadId = members.find((m) => m.isOwner)?.registrationId ?? memberIds[0];
    const lead = leadId ? byId.get(leadId) : undefined;
    if (lead) leads.push(lead);
  }
  const solos = [...new Set(opts.registrationIds)]
    .filter((id) => !covered.has(id))
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));

  const none: QueuedEmails = { batchId: null, sentNow: 0, queued: 0, notQueued: 0 };
  const teamsQueued = leads.length
    ? await queueTicketEmails({
        event,
        actorId: opts.actorId,
        registrations: leads,
        includeBlocks: TEAM_PACK_BLOCKS,
      })
    : none;
  const soloQueued = solos.length
    ? await queueTicketEmails({ event, actorId: opts.actorId, registrations: solos })
    : none;
  return { teams: teamsQueued, solo: soloQueued };
}
