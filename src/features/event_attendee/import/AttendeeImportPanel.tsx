"use client";

import { useEffect, useState, useTransition } from "react";
import {
  commitAttendeeImportAction,
  downloadAttendeeImportTemplateAction,
  dryRunAttendeeImportAction,
  getAttendeeImportOptionsAction,
  parseAttendeeImportFileAction,
  parseAttendeeImportSheetAction,
  sendImportedAttendeeEmailsAction,
  sendImportTeamPacksAction,
  undoAttendeeImportAction,
} from "./attendeeImport.action";
import type { ImportColumnKey, ImportFieldOption, ParsedImportTable } from "./attendeeImport.logic";
import { ATTENDEE_IMPORT_FILE_CAP, chunkImportTable } from "./attendeeImport.logic";
import { listMyDriveConnectionsAction } from "@/src/features/connections/actions";
import { formatPickerUserError } from "@/src/features/connections/lib/pickerErrors";
import { buttonClass, fieldClass } from "@/src/lib/ui";
import { PAID_IMPORT_TOOLTIP } from "@/src/features/event_attendee/importGate";
import { Heading } from "@/src/shared_components/ui/Text";
import { Card } from "@/src/shared_components/ui/Card";

type Preview =
  | {
      rowIndex: number;
      ok: true;
      email?: string;
      action: "create" | "update";
      competition?: string;
      team?: string;
      lead?: boolean;
    }
  | { rowIndex: number; ok: false; error: string; email?: string };

type TeamSummary = { name: string; competition: string; members: number };

type Step = "upload" | "map" | "preview" | "done";

export function AttendeeImportPanel({ eventId }: { eventId: string }) {
  const [pending, start] = useTransition();
  const [step, setStep] = useState<Step>("upload");
  const [options, setOptions] = useState<ImportFieldOption[]>([]);
  const [connections, setConnections] = useState<Array<{ id: string; email: string }>>([]);
  const [connectionId, setConnectionId] = useState("");
  const [table, setTable] = useState<ParsedImportTable | null>(null);
  const [columnMap, setColumnMap] = useState<ImportColumnKey[]>([]);
  const [previews, setPreviews] = useState<Preview[] | null>(null);
  const [willCreate, setWillCreate] = useState(0);
  const [willUpdate, setWillUpdate] = useState(0);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [paidBlocked, setPaidBlocked] = useState(false);
  const [paidConfirmed, setPaidConfirmed] = useState(false);
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [updatedCount, setUpdatedCount] = useState(0);
  const [teamsSkipped, setTeamsSkipped] = useState<Array<{ team: string; reason: string }>>([]);
  const [emailMode, setEmailMode] = useState<"team" | "each">("team");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [registrationIds, setRegistrationIds] = useState<string[]>([]);
  const [createdCount, setCreatedCount] = useState(0);
  const [sendEmails, setSendEmails] = useState(false);
  const [emailsSent, setEmailsSent] = useState<string | null>(null);

  useEffect(() => {
    start(async () => {
      const [opts, conns] = await Promise.all([
        getAttendeeImportOptionsAction({ eventId }),
        listMyDriveConnectionsAction({}),
      ]);
      if (opts.ok) setOptions(opts.data.options);
      if (conns.ok) {
        setConnections(conns.data.connections);
        setConnectionId(conns.data.connections[0]?.id || "");
      }
    });
  }, [eventId]);

  const resetToUpload = () => {
    setStep("upload");
    setTable(null);
    setColumnMap([]);
    setPreviews(null);
    setWillCreate(0);
    setWillUpdate(0);
    setTeams([]);
    setPaidBlocked(false);
    setPaidConfirmed(false);
    setTeamIds([]);
    setUpdatedCount(0);
    setTeamsSkipped([]);
    setBatchId(null);
    setRegistrationIds([]);
    setCreatedCount(0);
    setSendEmails(false);
    setEmailsSent(null);
    setMessage(null);
    setError(null);
  };

  const applyParsed = (data: {
    headers: string[];
    guessedMap: ImportColumnKey[];
    table: ParsedImportTable;
  }) => {
    setTable(data.table);
    setColumnMap(data.guessedMap);
    setPreviews(null);
    setWillCreate(0);
    setStep("map");
    setMessage(
      `Loaded ${data.table.rows.length} data row(s) (max ${ATTENDEE_IMPORT_FILE_CAP}). Map columns, then preview.`,
    );
    setError(null);
  };

  const downloadTemplate = () => {
    start(async () => {
      const r = await downloadAttendeeImportTemplateAction({ eventId });
      if (!r.ok) {
        setError(r.error.message);
        return;
      }
      const bin = atob(r.data.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = r.data.filename;
      a.click();
      URL.revokeObjectURL(url);
      setMessage("Template downloaded. Fill rows, then upload.");
      setError(null);
    });
  };

  const onFile = (file: File | null) => {
    if (!file) return;
    start(async () => {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
      const base64 = btoa(binary);
      const r = await parseAttendeeImportFileAction({
        eventId,
        filename: file.name,
        base64,
      });
      if (!r.ok) {
        setError(r.error.message);
        return;
      }
      applyParsed(r.data);
    });
  };

  const pickSheet = () => {
    if (!connectionId) {
      setError("Connect Google Drive first.");
      return;
    }
    start(async () => {
      try {
        const res = await fetch(
          `/api/connections/google/picker-token?connectionId=${encodeURIComponent(connectionId)}`,
          { method: "GET", credentials: "same-origin" },
        );
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          accessToken?: string;
          apiKey?: string;
          appId?: string;
        };
        if (!res.ok || !json.ok || !json.accessToken || !json.apiKey || !json.appId) {
          setError(formatPickerUserError(json.error || "Could not start Google Picker."));
          return;
        }
        await loadPickerScript();
        await new Promise<void>((resolve, reject) => {
          window.gapi!.load("picker", () => resolve());
          setTimeout(() => reject(new Error("Picker load timeout")), 15000);
        });
        const view = new window.google!.picker.DocsView();
        view.setIncludeFolders(false);
        view.setSelectFolderEnabled(false);
        const picker = new window.google!.picker.PickerBuilder()
          .addView(view)
          .setOAuthToken(json.accessToken)
          .setDeveloperKey(json.apiKey)
          .setAppId(json.appId)
          .setCallback(async (data) => {
            if (data.action === window.google!.picker.Action.CANCEL) return;
            if (data.action !== window.google!.picker.Action.PICKED || !data.docs?.length) return;
            const doc = data.docs[0]!;
            const parsed = await parseAttendeeImportSheetAction({
              eventId,
              connectionId,
              spreadsheetId: doc.id,
            });
            if (!parsed.ok) {
              setError(parsed.error.message);
              return;
            }
            applyParsed(parsed.data);
          })
          .build();
        picker.setVisible(true);
      } catch (err) {
        setError(formatPickerUserError(err instanceof Error ? err.message : "Picker failed."));
      }
    });
  };

  const runPreview = (confirmPaid = paidConfirmed) => {
    if (!table) return;
    start(async () => {
      const r = await dryRunAttendeeImportAction({
        eventId,
        table,
        columnMap,
        paidConfirmed: confirmPaid,
      });
      if (!r.ok) {
        setError(r.error.message);
        return;
      }
      setPaidBlocked(r.data.paidBlocked);
      setWillCreate(r.data.willCreate);
      setWillUpdate(r.data.willUpdate);
      setTeams(r.data.teams);
      setPreviews(
        r.data.previews.map((p) =>
          p.ok
            ? {
                rowIndex: p.rowIndex,
                ok: true as const,
                email: p.row.email,
                action: p.action,
                competition: p.competition,
                team: p.team,
                lead: p.lead,
              }
            : { rowIndex: p.rowIndex, ok: false as const, error: p.error, email: p.email },
        ),
      );
      setStep("preview");
      setMessage(
        r.data.paidBlocked
          ? "This is a paid event. Tick the box below if everyone in the file has already paid."
          : `${r.data.willCreate} new, ${r.data.willUpdate} to update${r.data.teams.length ? `, ${r.data.teams.length} team(s)` : ""}.`,
      );
      setError(null);
    });
  };

  const runCommit = () => {
    if (!table || !(willCreate + willUpdate)) return;
    start(async () => {
      // S6: commit only rows the whole-file preview accepted (so duplicates across
      // chunks never turn into silent updates), in team-safe chunks of ≤500 rows
      // that all append to one batch — one Undo covers the whole file.
      const okRows = new Set((previews ?? []).filter((p) => p.ok).map((p) => p.rowIndex));
      const accepted: ParsedImportTable = {
        headers: table.headers,
        rows: table.rows.filter((_, i) => okRows.has(i + 2)),
      };
      const chunks = chunkImportTable(accepted, columnMap);
      let batch: string | null = null;
      let created = 0;
      let updated = 0;
      const regIds: string[] = [];
      const teamsMade: string[] = [];
      const teamsNot: Array<{ team: string; reason: string }> = [];
      const errors: string[] = [];
      for (let i = 0; i < chunks.length; i += 1) {
        if (chunks.length > 1) setMessage(`Importing part ${i + 1} of ${chunks.length}…`);
        const r = await commitAttendeeImportAction({
          eventId,
          table: chunks[i]!,
          columnMap,
          paidConfirmed,
          batchId: batch,
        });
        if (!r.ok) {
          errors.push(r.error.message);
          break;
        }
        batch = r.data.batchId ?? batch;
        created += r.data.created;
        updated += r.data.updated;
        regIds.push(...r.data.registrationIds);
        teamsMade.push(...r.data.teamIds);
        teamsNot.push(...r.data.teamsSkipped);
        errors.push(...r.data.errors.map((e) => e.error));
        if (!r.data.created && !r.data.updated && r.data.errors.length && i === 0) break;
      }
      setCreatedCount(created);
      setUpdatedCount(updated);
      setTeamIds(teamsMade);
      setTeamsSkipped(teamsNot);
      setEmailMode(teamsMade.length ? "team" : "each");
      setBatchId(batch);
      setRegistrationIds(regIds);
      setStep("done");
      setMessage(
        errors.length && !created && !updated
          ? errors[0]!
          : `Imported ${created} new, updated ${updated}${errors.length ? ` (${errors.length} row(s) failed)` : ""}.`,
      );
      setError(null);
    });
  };

  const runUndo = () => {
    if (!batchId) return;
    start(async () => {
      const r = await undoAttendeeImportAction({ eventId, batchId });
      if (!r.ok) {
        setError(r.error.message);
        return;
      }
      const d = r.data;
      setMessage(
        [
          `Undid import — cancelled ${d.cancelled} new registration(s)`,
          d.reverted ? `restored ${d.reverted} updated one(s)` : "",
          d.teamsRemoved ? `removed ${d.teamsRemoved} team(s)` : "",
          d.teamsKept ? `kept ${d.teamsKept} team(s) that already have submissions or scores` : "",
          d.changedSince
            ? `left ${d.changedSince} updated registration(s) alone because they were edited after the import`
            : "",
        ]
          .filter(Boolean)
          .join(", ") + ".",
      );
      setTeamIds([]);
      setBatchId(null);
      setRegistrationIds([]);
      setSendEmails(false);
      setEmailsSent(null);
      setError(null);
    });
  };

  const runSendEmails = () => {
    if (!registrationIds.length && !teamIds.length) return;
    start(async () => {
      if (emailMode === "team" && teamIds.length) {
        const r = await sendImportTeamPacksAction({ eventId, teamIds, registrationIds });
        if (!r.ok) {
          setError(r.error.message);
          return;
        }
        const t = r.data.teams;
        const so = r.data.solo;
        setEmailsSent(
          queuedMessage(
            t.queued + t.sentNow + so.queued + so.sentNow,
            t.notQueued + so.notQueued,
            `${t.queued + t.sentNow} team QR pack(s) to leads and ${so.queued + so.sentNow} individual ticket(s)`,
          ),
        );
        setError(null);
        return;
      }
      const r = await sendImportedAttendeeEmailsAction({ eventId, registrationIds });
      if (!r.ok) {
        setError(r.error.message);
        return;
      }
      setEmailsSent(
        queuedMessage(
          r.data.queued + r.data.sentNow,
          r.data.notQueued,
          `${r.data.queued + r.data.sentNow} ticket email(s) with QR codes`,
        ),
      );
      setError(null);
    });
  };

  const stepLabel =
    step === "upload"
      ? "1 · Upload"
      : step === "map"
        ? "2 · Map columns"
        : step === "preview"
          ? "3 · Preview"
          : "4 · Done";

  return (
    <Card as="section" className="space-y-4 p-5">
      <div>
        <p className="mb-1 text-2xs font-medium uppercase tracking-wider text-ink-soft">
          {stepLabel}
        </p>
        <Heading level={3} size="base">
          Import attendees
        </Heading>
        <p className="text-sm text-ink-soft">
          Upload Excel/CSV or pick a Google Sheet. Everyone gets their own QR ticket. Add a Unique
          ID column to update people on re-import instead of adding them twice. Hackathons can
          include competition and team columns. Up to {ATTENDEE_IMPORT_FILE_CAP} rows per file; big
          files are imported in parts and undone together.
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-ink-soft">{message}</p> : null}

      {step === "upload" ? (
        <div className="space-y-3">
          <button
            type="button"
            className={buttonClass("secondary", "sm")}
            disabled={pending}
            onClick={downloadTemplate}
          >
            Download template
          </button>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-xs text-ink">
              Excel or CSV
              <input
                type="file"
                accept=".xlsx,.xls,.csv,text/csv"
                className="mt-1 block w-full max-w-xs text-sm"
                disabled={pending}
                onChange={(e) => onFile(e.target.files?.[0] || null)}
              />
            </label>
            <div className="space-y-1">
              <label className="block text-xs text-ink">
                Drive account
                <select
                  className={`${fieldClass} mt-1 max-w-xs`}
                  value={connectionId}
                  onChange={(e) => setConnectionId(e.target.value)}
                  disabled={pending || !connections.length}
                >
                  {connections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.email}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className={buttonClass("secondary", "sm")}
                disabled={pending || !connectionId}
                onClick={pickSheet}
              >
                Pick Google Sheet
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {step === "map" && table ? (
        <div className="space-y-3">
          <p className="text-xs font-medium text-ink">Column mapping</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {table.headers.map((h, i) => (
              <label key={`${h}-${i}`} className="block text-xs text-ink-soft">
                {h || `(column ${i + 1})`}
                <select
                  className={`${fieldClass} mt-1`}
                  value={columnMap[i] || "skip"}
                  onChange={(e) => {
                    const next = [...columnMap];
                    next[i] = e.target.value as ImportColumnKey;
                    setColumnMap(next);
                    setPreviews(null);
                  }}
                >
                  {options.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={pending}
              onClick={resetToUpload}
            >
              Back
            </button>
            <button
              type="button"
              className={buttonClass("primary", "sm")}
              disabled={pending}
              onClick={() => runPreview()}
            >
              Preview
            </button>
          </div>
        </div>
      ) : null}

      {step === "preview" && previews ? (
        <div className="space-y-3">
          <div className="max-h-64 overflow-auto rounded-lg border border-line">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-muted text-ink-soft">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Row</th>
                  <th className="px-2 py-1.5 font-medium">Email</th>
                  {teams.length || previews.some((p) => p.ok && p.competition) ? (
                    <th className="px-2 py-1.5 font-medium">Competition · Team</th>
                  ) : null}
                  <th className="px-2 py-1.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {previews.map((p) => (
                  <tr key={p.rowIndex} className="border-t border-line">
                    <td className="px-2 py-1 text-ink-soft">{p.rowIndex}</td>
                    <td className="px-2 py-1 text-ink">{p.email || "—"}</td>
                    {teams.length || previews.some((x) => x.ok && x.competition) ? (
                      <td className="px-2 py-1 text-ink-soft">
                        {p.ok
                          ? [p.competition, p.team ? `${p.team}${p.lead ? " (lead)" : ""}` : "solo"]
                              .filter(Boolean)
                              .join(" · ")
                          : ""}
                      </td>
                    ) : null}
                    <td className={`px-2 py-1 ${p.ok ? "text-primary" : "text-danger"}`}>
                      {p.ok ? (p.action === "update" ? "Update" : "New") : p.error}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {paidBlocked || paidConfirmed ? (
            <label className="flex items-start gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="mt-1"
                checked={paidConfirmed}
                disabled={pending}
                onChange={(e) => {
                  setPaidConfirmed(e.target.checked);
                  runPreview(e.target.checked);
                }}
              />
              <span>
                Everyone in this file has already paid (collected outside Avoeline). They are marked
                as paid and get a confirmed ticket.
              </span>
            </label>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={pending}
              onClick={() => setStep("map")}
            >
              Back
            </button>
            <button
              type="button"
              className={buttonClass("primary", "sm")}
              disabled={pending || !(willCreate + willUpdate) || paidBlocked}
              onClick={runCommit}
              title={paidBlocked ? PAID_IMPORT_TOOLTIP : undefined}
            >
              Import {willCreate + willUpdate || ""}
            </button>
          </div>
        </div>
      ) : null}

      {step === "done" ? (
        <div className="space-y-3">
          <p className="text-sm text-ink">
            Created <span className="font-medium">{createdCount}</span>, updated{" "}
            <span className="font-medium">{updatedCount}</span>
            {teamIds.length ? (
              <>
                , <span className="font-medium">{teamIds.length}</span> team(s)
              </>
            ) : null}
            {batchId ? (
              <>
                {" "}
                (batch <code className="text-2xs text-ink-soft">{batchId.slice(0, 8)}…</code>)
              </>
            ) : null}
            .
          </p>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={sendEmails}
              disabled={
                pending || !(registrationIds.length || teamIds.length) || Boolean(emailsSent)
              }
              onChange={(e) => setSendEmails(e.target.checked)}
            />
            Email QR tickets now (sent from your connected Gmail)
          </label>
          {teamsSkipped.length ? (
            <ul className="list-disc pl-5 text-xs text-ink-soft">
              {teamsSkipped.map((t) => (
                <li key={t.team}>
                  Team &quot;{t.team}&quot; not created: {t.reason}
                </li>
              ))}
            </ul>
          ) : null}
          {sendEmails && teamIds.length && !emailsSent ? (
            <div className="space-y-1 text-sm text-ink">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="emailMode"
                  checked={emailMode === "team"}
                  onChange={() => setEmailMode("team")}
                />
                One email per team to the lead, with every member&apos;s QR code
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="emailMode"
                  checked={emailMode === "each"}
                  onChange={() => setEmailMode("each")}
                />
                One email to each new attendee with their own QR code
              </label>
            </div>
          ) : null}
          {emailsSent ? <p className="text-sm text-ink-soft">{emailsSent}</p> : null}
          <div className="flex flex-wrap gap-2">
            {sendEmails && !emailsSent ? (
              <button
                type="button"
                className={buttonClass("primary", "sm")}
                disabled={pending || !(registrationIds.length || teamIds.length)}
                onClick={runSendEmails}
              >
                Send emails
              </button>
            ) : null}
            {batchId ? (
              <button
                type="button"
                className={buttonClass("secondary", "sm")}
                disabled={pending}
                onClick={runUndo}
              >
                Undo import
              </button>
            ) : null}
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={pending}
              onClick={resetToUpload}
            >
              Import another file
            </button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

/** P8: emails go through the queue; big lists spread over days within plan limits. */
function queuedMessage(total: number, notQueued: number, what: string): string {
  const base = total
    ? `Queued ${what}. They go out from your Gmail within your daily limit; big lists continue over the next days (see Settings → Connections → Email batches).`
    : "Nothing was queued.";
  return notQueued
    ? `${base} ${notQueued} not queued (already emailed in the last 24h, or over your plan's per-send limit) — send them later from Attendees → Email.`
    : base;
}

function loadPickerScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.gapi?.load) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-api="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Picker script failed")));
      return;
    }
    const s = document.createElement("script");
    s.src = "https://apis.google.com/js/api.js";
    s.async = true;
    s.dataset.googleApi = "1";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Picker script failed"));
    document.head.appendChild(s);
  });
}
