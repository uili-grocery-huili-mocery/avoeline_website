/**
 * Read mail the app sent locally. Non-production sends that are not allow-listed go to
 * Mailpit (src/lib/email/emailTestGuard.ts); the local Supabase stack runs it with the UI
 * and API on :54324 and SMTP on :54325 (scripts/with-local-supabase.mjs wires the app).
 */
import { expect } from "@playwright/test";

const API = process.env.MAILPIT_API_URL || "http://127.0.0.1:54324/api/v1";

export type MailMessage = {
  ID: string;
  Subject: string;
  From: { Address: string; Name: string };
  To: { Address: string; Name: string }[];
  HTML: string;
  Text: string;
  Created: string;
};

type Summary = { ID: string; Subject: string; Created: string; To: { Address: string }[] };

async function search(query: string): Promise<Summary[]> {
  const res = await fetch(`${API}/search?query=${encodeURIComponent(query)}&limit=50`);
  if (!res.ok) throw new Error(`Mailpit search failed: ${res.status}`);
  const body = (await res.json()) as { messages?: Summary[] };
  return body.messages ?? [];
}

async function message(id: string): Promise<MailMessage> {
  const res = await fetch(`${API}/message/${id}`);
  if (!res.ok) throw new Error(`Mailpit message failed: ${res.status}`);
  return (await res.json()) as MailMessage;
}

/** Newest message to `to` (optionally subject contains `subjectIncludes`, newer than `since`). */
export async function waitForMail(opts: {
  to: string;
  subjectIncludes?: string;
  since?: Date;
  timeoutMs?: number;
}): Promise<MailMessage> {
  const deadline = Date.now() + (opts.timeoutMs ?? 30_000);
  const to = opts.to.toLowerCase();
  while (Date.now() < deadline) {
    const hits = (await search(`to:${to}`)).filter(
      (m) =>
        (!opts.subjectIncludes || m.Subject.includes(opts.subjectIncludes)) &&
        (!opts.since || new Date(m.Created) >= opts.since),
    );
    if (hits.length) return message(hits[0]!.ID);
    await new Promise((r) => setTimeout(r, 750));
  }
  throw new Error(
    `No mail to ${opts.to}${opts.subjectIncludes ? ` ("${opts.subjectIncludes}")` : ""}`,
  );
}

/** Every message to `to` so far (newest first). */
export async function mailTo(to: string): Promise<Summary[]> {
  return search(`to:${to.toLowerCase()}`);
}

/** CLAUDE.md rule 2: mail never carries passwords or secrets. */
export function assertMailHasNoSecrets(mail: MailMessage, ...secrets: string[]): void {
  const blob = `${mail.Subject}\n${mail.HTML}\n${mail.Text}`;
  for (const s of secrets.filter(Boolean)) {
    expect(blob.includes(s), "mail must not contain a password/secret").toBe(false);
  }
  expect(blob).not.toMatch(/password\s*[:=]\s*\S{6,}/i);
}
