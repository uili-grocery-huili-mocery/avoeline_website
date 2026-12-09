/**
 * P10 · Pure helpers for certificate verification records (plan §10.3).
 * No I/O — hashing/signing is deterministic so records can be re-checked any time.
 */
import { createHash, createHmac, timingSafeEqual } from "crypto";
import type { CertificateData, CertificateLayout } from "./layout.types";

export type VerificationFacts = {
  code: string;
  recipientName: string;
  eventTitle: string;
  role: string | null;
  issuerName: string | null;
  /** ISO timestamp. */
  issuedAt: string;
};

/** JSON with object keys sorted recursively (stable across runtimes). */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Normalizes the timestamp so a Postgres round-trip (…+00:00 vs …Z) hashes the same. */
function normalizeIso(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toISOString() : String(iso || "");
}

export function payloadHash(facts: VerificationFacts): string {
  return sha256Hex(
    canonicalJson({
      code: facts.code,
      recipient_name: facts.recipientName,
      event_title: facts.eventTitle,
      role: facts.role || null,
      issuer_name: facts.issuerName || null,
      issued_at: normalizeIso(facts.issuedAt),
    }),
  );
}

export function signPayloadHash(hash: string, secret: string): string {
  return createHmac("sha256", secret).update(hash, "utf8").digest("hex");
}

export type SignatureCheck = "valid" | "invalid" | "unsigned" | "unchecked";

/**
 * Re-computes the hash from the stored facts and checks the HMAC.
 * `unchecked` = row is signed but this server has no key configured.
 */
export function checkSignature(
  facts: VerificationFacts,
  stored: { payloadHash: string | null; signature: string | null },
  secret: string | undefined,
): SignatureCheck {
  if (!stored.signature || !stored.payloadHash) return "unsigned";
  const hash = payloadHash(facts);
  if (hash !== stored.payloadHash) return "invalid";
  if (!secret) return "unchecked";
  const expected = Buffer.from(signPayloadHash(hash, secret), "hex");
  const got = Buffer.from(stored.signature, "hex");
  if (expected.length !== got.length) return "invalid";
  return timingSafeEqual(expected, got) ? "valid" : "invalid";
}

/** Template hash recorded at issue (layout only; assets are URLs that may change). */
export function templateSnapshotHash(layout: CertificateLayout): string {
  return sha256Hex(canonicalJson(layout));
}

/**
 * Layout safe to keep forever: drops image elements and the background image so no
 * organizer files are referenced after deletion. Text, shapes, lines and QR stay.
 */
export function stripLayoutImages(layout: CertificateLayout): CertificateLayout {
  const { imageAsset: _drop, ...background } = layout.page?.background ?? { color: "#ffffff" };
  void _drop;
  return {
    ...layout,
    page: { ...layout.page, background: { color: background.color || "#ffffff" } },
    elements: (layout.elements ?? []).filter((e) => e.type !== "image"),
  };
}

export type RenderPayload = { layout: CertificateLayout; data: CertificateData };

export function buildRenderPayload(
  layout: CertificateLayout,
  data: CertificateData,
): RenderPayload {
  return { layout: stripLayoutImages(layout), data: { ...data } };
}

/** True for the human code form (AVO-XXXXXX / AVOXXXXXX), any case. */
export function looksLikeShortCode(raw: string): boolean {
  return /^avo-?[0-9a-z]{6}$/i.test(String(raw || "").trim());
}
