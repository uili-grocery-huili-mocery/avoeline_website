import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  filterUndoableImportIds,
  guessColumnMap,
  mapRows,
  parseDelimitedText,
  previewMappedRows,
  templateHeadersFromOptions,
  withImportBatchExtra,
} from "../import/attendeeImport.logic";

describe("attendee import logic", () => {
  it("parses csv and maps email/name", () => {
    const table = parseDelimitedText("Email,Name,Phone\na@b.com,Ada,111\nb@c.com,Bob,222\n");
    assert.deepEqual(table.headers, ["Email", "Name", "Phone"]);
    const map = guessColumnMap(table.headers);
    const rows = mapRows(table, map);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.email, "a@b.com");
    const preview = previewMappedRows(rows, new Set(["b@c.com"]));
    assert.equal(preview[0]?.ok, true);
    assert.equal(preview[1]?.ok, false);
  });

  it("builds template headers from field options", () => {
    const headers = templateHeadersFromOptions([
      { key: "skip", label: "Ignore" },
      { key: "email", label: "Email" },
      { key: "name", label: "Name" },
      { key: "phone", label: "Phone" },
      { key: "tier", label: "Access tier" },
      { key: "custom:org", label: "Organization" },
    ]);
    assert.deepEqual(headers, ["Email", "Name", "Phone", "Access tier", "Organization"]);
  });

  it("stamps importBatchId on extra", () => {
    const extra = withImportBatchExtra({ shortCode: "AB12" }, "batch-1");
    assert.equal(extra.imported, true);
    assert.equal(extra.importBatchId, "batch-1");
    assert.equal(extra.shortCode, "AB12");
  });

  it("filters undoable ids by batch and status", () => {
    const ids = filterUndoableImportIds(
      [
        { id: "a", status: "confirmed", importBatchId: "b1" },
        { id: "b", status: "cancelled", importBatchId: "b1" },
        { id: "c", status: "confirmed", importBatchId: "other" },
      ],
      "b1",
    );
    assert.deepEqual(ids, ["a"]);
  });
});

import {
  parseTeamRole,
  planImportRows,
  planTeams,
  templateHeadersV2,
  type ExistingIndex,
  type MappedImportRow,
} from "../import/attendeeImport.logic";

function row(i: number, p: Partial<MappedImportRow> = {}): MappedImportRow {
  return {
    rowIndex: i,
    email: `p${i}@x.com`,
    name: `P${i}`,
    phone: "",
    tier: "",
    customResponses: {},
    externalId: "",
    competition: "",
    teamName: "",
    teamRole: "",
    teamExternalId: "",
    ...p,
  };
}

const NONE: ExistingIndex = { byEmail: new Map(), byExternalId: new Map() };

describe("P7 column guessing and roles", () => {
  it("guesses unique id and hackathon columns", () => {
    const map = guessColumnMap([
      "Roll No",
      "Email",
      "Name",
      "Competition",
      "Team Name",
      "Team Role",
      "Team ID",
    ]);
    assert.deepEqual(map, [
      "external_id",
      "email",
      "name",
      "competition",
      "team_name",
      "team_role",
      "team_external_id",
    ]);
  });

  it("maps team role words", () => {
    assert.equal(parseTeamRole("Team Lead"), "lead");
    assert.equal(parseTeamRole("captain"), "lead");
    assert.equal(parseTeamRole("M"), "member");
    assert.equal(parseTeamRole("judge"), "");
  });

  it("maps unique id and team columns from a CSV", () => {
    const table = parseDelimitedText(
      "Unique ID,Email,Name,Competition,Team name,Team role\nR1,a@b.com,Ada,CTF,Alpha,lead\n",
    );
    const rows = mapRows(table, guessColumnMap(table.headers));
    assert.equal(rows[0]?.externalId, "R1");
    assert.equal(rows[0]?.competition, "CTF");
    assert.equal(rows[0]?.teamName, "Alpha");
    assert.equal(rows[0]?.teamRole, "lead");
  });
});

describe("planImportRows (upsert)", () => {
  it("creates new, updates matches by unique id first, then email", () => {
    const existing: ExistingIndex = {
      byEmail: new Map([["p2@x.com", "reg-2"]]),
      byExternalId: new Map([["r3", "reg-3"]]),
    };
    const plan = planImportRows(
      [row(1), row(2), row(3, { externalId: "R3", email: "new3@x.com" })],
      existing,
    );
    assert.deepEqual(
      plan.map((p) => (p.ok ? `${p.action}:${p.registrationId ?? ""}` : "err")),
      ["create:", "update:reg-2", "update:reg-3"],
    );
  });

  it("refuses duplicates in the file and email clashes", () => {
    const existing: ExistingIndex = {
      byEmail: new Map([["taken@x.com", "reg-9"]]),
      byExternalId: new Map([["r5", "reg-5"]]),
    };
    const plan = planImportRows(
      [
        row(1, { externalId: "A" }),
        row(2, { externalId: "a", email: "other@x.com" }),
        row(3, { email: "dup@x.com" }),
        row(4, { email: "dup@x.com" }),
        row(5, { externalId: "R5", email: "taken@x.com" }),
        row(6, { email: "bad" }),
      ],
      existing,
    );
    const errs = plan.map((p) => (p.ok ? "ok" : p.error));
    assert.equal(errs[0], "ok");
    assert.match(errs[1]!, /Duplicate unique ID/);
    assert.equal(errs[2], "ok");
    assert.match(errs[3]!, /Duplicate in file/);
    assert.match(errs[4]!, /different attendee/);
    assert.match(errs[5]!, /Valid email/);
  });

  it("still works with no existing data", () => {
    assert.equal(planImportRows([row(1)], NONE)[0]?.ok, true);
  });
});

describe("planTeams", () => {
  const TRACKS = [
    { id: "t-ctf", name: "CTF", maxTeamSize: 3 },
    { id: "t-web", name: "Web Dev", maxTeamSize: 2 },
  ];
  const wrap = (rows: MappedImportRow[]) => rows.map((r) => ({ rowIndex: r.rowIndex, row: r }));

  it("groups by competition + team name, picks the lead, keeps solos", () => {
    const { teams, assignments, errors } = planTeams(
      wrap([
        row(2, { competition: "ctf", teamName: "Alpha" }),
        row(3, { competition: "CTF", teamName: "alpha", teamRole: "lead" }),
        row(4, { competition: "Web Dev" }),
      ]),
      TRACKS,
    );
    assert.equal(errors.size, 0);
    assert.equal(teams.length, 1);
    assert.deepEqual(teams[0]?.memberRowIndexes, [2, 3]);
    assert.equal(teams[0]?.leadRowIndex, 3);
    assert.equal(assignments.get(3)?.isLead, true);
    assert.deepEqual(assignments.get(4), { trackId: "t-web", teamKey: null, isLead: false });
  });

  it("first row leads when nobody is marked lead; Team ID groups across names", () => {
    const { teams } = planTeams(
      wrap([
        row(2, { competition: "CTF", teamExternalId: "T1", teamName: "Red" }),
        row(3, { competition: "CTF", teamExternalId: "t1" }),
      ]),
      TRACKS,
    );
    assert.equal(teams.length, 1);
    assert.equal(teams[0]?.leadRowIndex, 2);
    assert.equal(teams[0]?.name, "Red");
  });

  it("flags unknown competitions, oversize teams, two leads, cross-competition teams", () => {
    const { errors, teams } = planTeams(
      wrap([
        row(2, { competition: "Robotics" }),
        row(3, { competition: "Web Dev", teamName: "Big" }),
        row(4, { competition: "Web Dev", teamName: "Big" }),
        row(5, { competition: "Web Dev", teamName: "Big" }),
        row(6, { competition: "CTF", teamName: "Duo", teamRole: "lead" }),
        row(7, { competition: "CTF", teamName: "Duo", teamRole: "lead" }),
        row(8, { competition: "CTF", teamExternalId: "X" }),
        row(9, { competition: "Web Dev", teamExternalId: "X" }),
        row(10, { competition: "" }),
      ]),
      TRACKS,
    );
    assert.match(errors.get(2)!, /Unknown competition/);
    assert.match(errors.get(3)!, /allows 2/);
    assert.match(errors.get(6)!, /more than one lead/);
    assert.match(errors.get(9)!, /already in CTF/);
    assert.match(errors.get(10)!, /Competition required/);
    assert.deepEqual(
      teams.map((t) => t.key),
      ["tid:x"],
    );
  });

  it("a single competition is the default when blank; no tracks → no grouping", () => {
    const one = planTeams(wrap([row(2)]), [{ id: "only", name: "Main", maxTeamSize: 4 }]);
    assert.equal(one.assignments.get(2)?.trackId, "only");
    const none = planTeams(wrap([row(2, { teamName: "A" })]), []);
    assert.equal(none.teams.length + none.errors.size + none.assignments.size, 0);
  });
});

describe("templateHeadersV2", () => {
  it("adds Unique ID, and team columns for hackathons", () => {
    const opts = [
      { key: "email" as const, label: "Email" },
      { key: "name" as const, label: "Name" },
    ];
    assert.deepEqual(templateHeadersV2(opts, false).slice(0, 3), ["Unique ID", "Email", "Name"]);
    assert.deepEqual(templateHeadersV2(opts, true).slice(-4), [
      "Competition",
      "Team name",
      "Team role",
      "Team ID",
    ]);
  });
});
