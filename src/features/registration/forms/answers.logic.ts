/**
 * Registration answers → the pieces createPublicRegistration needs. Pure (unit-tested),
 * shared by the web form action and the mobile API so both store answers the same way.
 */

/** Built-in form keys that map to registration columns, not custom answers. */
export const SYSTEM_ANSWER_KEYS = new Set([
  "name",
  "email",
  "phone",
  "payment_screenshot",
  "transaction_id",
]);

/** F1: transaction IDs are compared trimmed, without spaces, in one letter case. */
export function normalizeTransactionRef(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.replace(/\s+/g, "").toUpperCase().slice(0, 64);
  return v ? v : null;
}

export type SplitAnswers = {
  name: string;
  email: string;
  phone: string;
  custom: Record<string, string | number | boolean>;
  proofPath: string | null;
  /** F1: optional bank transaction ID, normalized. */
  transactionRef: string | null;
};

export function splitSystemAnswers(answers: Record<string, unknown>): SplitAnswers {
  const name = String(answers.name ?? "").trim();
  const email = String(answers.email ?? "").trim();
  const phone = String(answers.phone ?? "").trim();
  const custom: Record<string, string | number | boolean> = {};
  let proofPath: string | null = null;
  const transactionRef = normalizeTransactionRef(answers.transaction_id);
  for (const [key, value] of Object.entries(answers)) {
    if (SYSTEM_ANSWER_KEYS.has(key) && key !== "payment_screenshot") continue;
    if (key === "website") continue;
    if (key === "payment_screenshot") {
      if (value && typeof value === "object" && "path" in value) {
        proofPath = String((value as { path: string }).path);
      }
      continue;
    }
    if (value === undefined || value === null || value === "") continue;
    if (typeof value === "object" && value !== null && "path" in value) {
      custom[key] = String((value as { path: string }).path);
      continue;
    }
    if (typeof value === "boolean" || typeof value === "number") custom[key] = value;
    else if (Array.isArray(value)) custom[key] = value.join(", ");
    else custom[key] = String(value);
  }
  return { name, email, phone, custom, proofPath, transactionRef };
}
