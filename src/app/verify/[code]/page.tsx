import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { BadgeCheck, ShieldX } from "lucide-react";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { BrandMark } from "@/src/shared_components/ui/BrandMark";
import { StatusBadge } from "@/src/shared_components/ui/StatusBadge";
import { buttonClass } from "@/src/lib/ui";
import { formatDateMedium } from "@/src/lib/datetime";
import {
  bumpVerificationCount,
  getCertificateByCode,
  getCertificateById,
  renderCertSvg,
  renderFromRecord,
} from "@/src/features/certificates/certificates.service";
import {
  ensureVerificationForCert,
  getVerification,
  signatureStatus,
  syncStatus,
  type VerificationRecord,
} from "@/src/features/certificates/verification.service";
import { looksLikeShortCode } from "@/src/features/certificates/verification.logic";
import type { SignatureCheck } from "@/src/features/certificates/verification.logic";
import { rateLimit } from "@/src/lib/rateLimit";
import { Heading } from "@/src/shared_components/ui/Text";

export const metadata = {
  title: "Verify a certificate — Avoeline",
  description: "Confirm an Avoeline certificate is genuine.",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function VerifyCertificatePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code: raw } = await params;
  const code = String(raw ?? "").trim();

  // Legacy UUID links → redirect to verification_code URL.
  if (UUID_RE.test(code)) {
    const byId = await getCertificateById(code);
    if (byId?.verificationCode) {
      redirect(`/verify/${byId.verificationCode}`);
    }
  }

  // P10: AVO- short codes and sealed records (survive event deletion).
  let certificate = code && !looksLikeShortCode(code) ? await getCertificateByCode(code) : null;
  let record: VerificationRecord | null = null;
  if (!certificate && code) {
    record = await getVerification(code).catch(() => null);
    if (record?.certificateId) certificate = await getCertificateById(record.certificateId);
  }

  let svgPreview: string | null = null;
  if (certificate && certificate.status === "issued") {
    const limited = rateLimit(`cert:verify:${certificate.id}`, 40, 60);
    if (limited.ok) {
      void bumpVerificationCount(certificate.id);
    }
    try {
      const rendered = await renderCertSvg(certificate);
      svgPreview = rendered.svg;
      record = (await ensureVerificationForCert(certificate, rendered.layout)) ?? record;
    } catch (err) {
      console.error("[verify] SVG render failed", err);
    }
  } else if (certificate) {
    // Revoked: make sure the sealed record says so too (it outlives the certificate).
    record = record ?? (await getVerification(certificate.verificationCode).catch(() => null));
    if (record) record = await syncStatus(record, certificate).catch(() => record);
  } else if (record && record.status === "issued") {
    svgPreview = (await renderFromRecord(record, "svg").catch(() => null))?.svg ?? null;
  }

  const integrity: SignatureCheck | null = record ? signatureStatus(record) : null;
  const tampered = integrity === "invalid";
  const archived = !certificate && !!record;
  const status = certificate?.status ?? record?.status ?? null;
  const revoked = status === "revoked";
  const found = !!certificate || !!record;
  const genuine = found && !revoked && !tampered;
  const details = certificate
    ? {
        name: certificate.data.recipient_name,
        event: certificate.data.event_title,
        role: certificate.data.role,
        issuer: record?.issuerName || certificate.data.issuer_name || "",
        issuedAt: certificate.issuedAt || certificate.createdAt,
        code: certificate.verificationCode,
        number: certificate.certificateNumber,
      }
    : record
      ? {
          name: record.recipientName,
          event: record.eventTitle,
          role: record.role,
          issuer: record.issuerName || "",
          issuedAt: record.issuedAt,
          code: record.code,
          number: record.renderPayload?.data.certificate_number || "",
        }
      : null;
  const downloadCode = certificate?.verificationCode || record?.code || "";
  const canDownload = genuine && (!!certificate || !!record?.renderPayload);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-2 rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <BrandMark className="h-7 w-auto" />
        <span className="text-2xs font-medium uppercase tracking-wider text-ink-soft">
          Avoeline
        </span>
      </Link>

      <Card tone="raised">
        <CardBody>
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full ${
                genuine ? "bg-ink text-ink-invert" : "bg-muted text-ink"
              }`}
            >
              {genuine ? <BadgeCheck className="h-5 w-5" /> : <ShieldX className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <Heading level={1} size="lg">
                {genuine
                  ? "This certificate is genuine"
                  : tampered
                    ? "This record failed its integrity check"
                    : revoked
                      ? "This certificate was revoked"
                      : "No such certificate"}
              </Heading>
              <p className="mt-1 text-sm text-ink-soft">
                {genuine
                  ? archived
                    ? "Issued through Avoeline. The event has since been removed; these details were sealed when the certificate was issued."
                    : "Issued through Avoeline. The details below are what was recorded when it was issued."
                  : tampered
                    ? "The stored details do not match their seal. Contact the organizer or Avoeline support."
                    : revoked
                      ? "It was issued through Avoeline and has since been withdrawn by the organizer."
                      : "No certificate on Avoeline carries that identifier. Check the code for a typo."}
              </p>
            </div>
          </div>

          {details && status ? (
            <dl className="mt-6 divide-y divide-line border-t border-line">
              <Row label="Awarded to" value={details.name || "—"} />
              <Row label="Event" value={details.event || "—"} />
              <Row label="Role" value={details.role || "Attendee"} />
              {details.issuer ? <Row label="Issued by" value={details.issuer} /> : null}
              <Row label="Issued" value={formatDateMedium(details.issuedAt)} />
              <Row label="Status" value={<StatusBadge status={status} size="sm" />} />
              {record?.shortCode ? (
                <Row
                  label="Verification code"
                  value={<span className="font-mono text-xs">{record.shortCode}</span>}
                />
              ) : null}
              {details.number ? (
                <Row
                  label="Certificate number"
                  value={<span className="break-all font-mono text-xs">{details.number}</span>}
                />
              ) : null}
              {integrity === "valid" ? (
                <Row label="Seal" value="Signed by Avoeline and unchanged" />
              ) : null}
              <Row
                label="Link code"
                value={<span className="break-all font-mono text-xs">{details.code}</span>}
              />
            </dl>
          ) : null}

          {svgPreview ? (
            <div
              className="mt-6 overflow-auto rounded-lg border border-line bg-white p-2"
              dangerouslySetInnerHTML={{ __html: svgPreview }}
            />
          ) : null}

          {canDownload ? (
            <div className="mt-6">
              <a
                href={`/certificate/${downloadCode}/download`}
                className={buttonClass("primary", "md")}
              >
                Download the PDF
              </a>
            </div>
          ) : null}

          <p className="mt-6 text-xs text-ink-soft">
            Verified against Avoeline&apos;s records at the moment this page loaded.
          </p>
        </CardBody>
      </Card>

      <p className="mt-6 text-center">
        <Link href="/events" className={buttonClass("secondary", "sm")}>
          Browse events
        </Link>
      </p>
    </main>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 py-3">
      <dt className="text-2xs font-medium uppercase text-ink-soft">{label}</dt>
      <dd className="text-sm text-ink">{value}</dd>
    </div>
  );
}
