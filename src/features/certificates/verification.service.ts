import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { getCertificateSigningSecret } from "@/src/env";
import { generateShortCode, normalizeShortCode } from "@/src/features/registration/shortCode";
import { logger } from "@/src/lib/logger";
import type { CertificateData, CertificateLayout } from "./layout.types";
import type { CertificateRow } from "./types";
import {
  buildRenderPayload,
  checkSignature,
  looksLikeShortCode,
  payloadHash,
  signPayloadHash,
  templateSnapshotHash,
  type RenderPayload,
  type SignatureCheck,
  type VerificationFacts,
} from "./verification.logic";

/**
 * P10 · Immutable verification records (plan §10.3). One row per issued certificate,
 * no FK to events/certificates, so /verify keeps working after an event is deleted.
 */

export type VerificationRecord = {
  code: string;
  shortCode: string | null;
  certificateId: string | null;
  organizerId: string | null;
  eventId: string | null;
  recipientName: string;
  eventTitle: string;
  role: string | null;
  issuerName: string | null;
  issuedAt: string;
  status: "issued" | "revoked";
  revokedAt: string | null;
  payloadHash: string | null;
  signature: string | null;
  renderPayload: RenderPayload | null;
};

const SELECT =
  "code, short_code, certificate_id, organizer_id, event_id, recipient_name, event_title, role, issuer_name, issued_at, status, revoked_at, payload_hash, signature, render_payload";

function mapRow(row: Record<string, unknown>): VerificationRecord {
  const rp = row.render_payload as RenderPayload | null;
  return {
    code: String(row.code),
    shortCode: row.short_code ? String(row.short_code) : null,
    certificateId: row.certificate_id ? String(row.certificate_id) : null,
    organizerId: row.organizer_id ? String(row.organizer_id) : null,
    eventId: row.event_id ? String(row.event_id) : null,
    recipientName: String(row.recipient_name || ""),
    eventTitle: String(row.event_title || ""),
    role: row.role ? String(row.role) : null,
    issuerName: row.issuer_name ? String(row.issuer_name) : null,
    issuedAt: String(row.issued_at || ""),
    status: row.status === "revoked" ? "revoked" : "issued",
    revokedAt: row.revoked_at ? String(row.revoked_at) : null,
    payloadHash: row.payload_hash ? String(row.payload_hash) : null,
    signature: row.signature ? String(row.signature) : null,
    renderPayload: rp && typeof rp === "object" && rp.layout && rp.data ? rp : null,
  };
}

export function factsOf(r: VerificationRecord): VerificationFacts {
  return {
    code: r.code,
    recipientName: r.recipientName,
    eventTitle: r.eventTitle,
    role: r.role,
    issuerName: r.issuerName,
    issuedAt: r.issuedAt,
  };
}

export function signatureStatus(r: VerificationRecord): SignatureCheck {
  return checkSignature(factsOf(r), r, getCertificateSigningSecret());
}

function sealed(facts: VerificationFacts): { payload_hash: string; signature: string | null } {
  const hash = payloadHash(facts);
  const secret = getCertificateSigningSecret();
  return { payload_hash: hash, signature: secret ? signPayloadHash(hash, secret) : null };
}

/** Organizer display name used as the issuer when the certificate has none. */
export async function issuerNameFor(organizerId: string): Promise<string | null> {
  if (!organizerId) return null;
  const { data } = await supabaseAdmin
    .from(TABLES.ORGANIZER_PROFILES)
    .select("org_name")
    .eq("user_id", organizerId)
    .maybeSingle();
  const name = String((data as { org_name?: string } | null)?.org_name || "").trim();
  return name || null;
}

export type NewVerification = {
  code: string;
  shortCode: string;
  certificateId: string;
  organizerId: string;
  eventId: string;
  data: CertificateData;
  issuedAt: string;
  layout: CertificateLayout;
  issuerName: string | null;
};

function rowFor(v: NewVerification): Record<string, unknown> {
  const facts: VerificationFacts = {
    code: v.code,
    recipientName: v.data.recipient_name || "",
    eventTitle: v.data.event_title || "",
    role: v.data.role || null,
    issuerName: v.data.issuer_name || v.issuerName || null,
    issuedAt: v.issuedAt,
  };
  return {
    code: v.code,
    short_code: v.shortCode,
    certificate_id: v.certificateId,
    organizer_id: v.organizerId,
    event_id: v.eventId,
    recipient_name: facts.recipientName,
    event_title: facts.eventTitle,
    role: facts.role,
    issuer_name: facts.issuerName,
    issued_at: v.issuedAt,
    status: "issued",
    template_snapshot_hash: templateSnapshotHash(v.layout),
    render_payload: buildRenderPayload(v.layout, { ...v.data, verify_code: v.shortCode }),
    ...sealed(facts),
  };
}

/** Fresh short codes not yet used (one round-trip check; 32^6 space keeps collisions rare). */
export async function allocateShortCodes(n: number): Promise<string[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const codes = new Set<string>();
    while (codes.size < n) codes.add(generateShortCode());
    const list = [...codes];
    const { data, error } = await supabaseAdmin
      .from(TABLES.CERTIFICATE_VERIFICATIONS)
      .select("short_code")
      .in("short_code", list);
    if (error) throw error;
    if (!data?.length) return list;
  }
  throw new Error("Could not allocate certificate codes. Try again.");
}

/** Writes verification rows at issue time. Failures are logged, never block issuing. */
export async function recordVerifications(rows: NewVerification[]): Promise<number> {
  if (!rows.length) return 0;
  const { error } = await supabaseAdmin
    .from(TABLES.CERTIFICATE_VERIFICATIONS)
    .upsert(rows.map(rowFor), { onConflict: "code", ignoreDuplicates: true });
  if (error) {
    logger.error("[certificates] verification rows not written", { code: error.message });
    return 0;
  }
  return rows.length;
}

export async function getVerification(codeOrShort: string): Promise<VerificationRecord | null> {
  const raw = String(codeOrShort || "").trim();
  if (!raw) return null;
  let query = supabaseAdmin.from(TABLES.CERTIFICATE_VERIFICATIONS).select(SELECT);
  if (looksLikeShortCode(raw)) {
    const n = normalizeShortCode(raw); // AVOXXXXXX
    query = query.eq("short_code", `AVO-${n.slice(3)}`);
  } else {
    query = query.eq("code", raw);
  }
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ? mapRow(data as Record<string, unknown>) : null;
}

/**
 * Makes sure a live certificate has a complete record (backfilled rows get a short code,
 * issuer, render payload and signature the first time they are viewed). Never throws.
 */
export async function ensureVerificationForCert(
  cert: CertificateRow,
  layout: CertificateLayout,
): Promise<VerificationRecord | null> {
  try {
    const existing = await getVerification(cert.verificationCode);
    const complete =
      existing &&
      existing.shortCode &&
      existing.renderPayload &&
      existing.payloadHash &&
      (existing.signature || !getCertificateSigningSecret());
    if (existing && complete) return syncStatus(existing, cert);
    const issuedAt = cert.issuedAt || cert.createdAt || new Date().toISOString();
    const issuer =
      existing?.issuerName ?? (cert.data.issuer_name || (await issuerNameFor(cert.organizerId)));
    const shortCode =
      existing?.shortCode || cert.data.verify_code || (await allocateShortCodes(1))[0]!;
    if (!existing) {
      await recordVerifications([
        {
          code: cert.verificationCode,
          shortCode,
          certificateId: cert.id,
          organizerId: cert.organizerId,
          eventId: cert.eventId,
          data: cert.data,
          issuedAt,
          layout,
          issuerName: issuer,
        },
      ]);
    } else {
      const facts: VerificationFacts = { ...factsOf(existing), issuerName: issuer };
      const patch: Record<string, unknown> = {};
      if (!existing.shortCode) patch.short_code = shortCode;
      if (!existing.issuerName && issuer) patch.issuer_name = issuer;
      if (!existing.renderPayload) {
        patch.render_payload = buildRenderPayload(layout, { ...cert.data, verify_code: shortCode });
        patch.template_snapshot_hash = templateSnapshotHash(layout);
      }
      // Hash once (facts are final after the issuer fill); sign when a key exists.
      if (!existing.payloadHash) Object.assign(patch, sealed(facts));
      else if (!existing.signature) {
        const s = sealed(facts);
        if (s.signature && s.payload_hash === existing.payloadHash) patch.signature = s.signature;
      }
      if (Object.keys(patch).length) {
        const { error } = await supabaseAdmin
          .from(TABLES.CERTIFICATE_VERIFICATIONS)
          .update(patch)
          .eq("code", existing.code);
        if (error) throw error;
      }
    }
    const fresh = await getVerification(cert.verificationCode);
    return fresh ? syncStatus(fresh, cert) : null;
  } catch (err) {
    logger.error("[certificates] ensureVerification failed", {
      err: err instanceof Error ? err.message : "unknown",
    });
    return null;
  }
}

/** Keeps the record's status in line with the live certificate (revocation). */
export async function syncStatus(
  rec: VerificationRecord,
  cert: Pick<CertificateRow, "status">,
): Promise<VerificationRecord> {
  if (rec.status === cert.status) return rec;
  const revokedAt = cert.status === "revoked" ? new Date().toISOString() : null;
  await supabaseAdmin
    .from(TABLES.CERTIFICATE_VERIFICATIONS)
    .update({ status: cert.status, revoked_at: revokedAt })
    .eq("code", rec.code);
  return { ...rec, status: cert.status, revokedAt };
}
