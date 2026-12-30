/**
 * F4 (doc 30 §7): "Add to LinkedIn profile" from the certificate page.
 *
 * LinkedIn's help page "Create LinkedIn Add to Profile button for certification or
 * degree providers" (answer a528030, checked 29 Dec 2026) says the button is now a
 * static link and no longer fills in the certificate: people type the details on
 * LinkedIn's form. The fields are still sent, in case LinkedIn fills them, and the
 * page shows each one with a copy button so nobody has to retype it.
 */

export type LinkedInCert = {
  name: string;
  organizationName: string;
  issuedAt: string | null | undefined;
  certUrl: string;
  certId: string;
};

export const LINKEDIN_ADD_CERT_BASE = "https://www.linkedin.com/profile/add";

export function linkedInAddCertUrl(cert: LinkedInCert): string {
  const params = new URLSearchParams({ startTask: "CERTIFICATION_NAME" });
  if (cert.name.trim()) params.set("name", cert.name.trim());
  if (cert.organizationName.trim()) params.set("organizationName", cert.organizationName.trim());
  const d = cert.issuedAt ? new Date(cert.issuedAt) : null;
  if (d && !Number.isNaN(d.getTime())) {
    params.set("issueYear", String(d.getUTCFullYear()));
    params.set("issueMonth", String(d.getUTCMonth() + 1));
  }
  if (cert.certUrl) params.set("certUrl", cert.certUrl);
  if (cert.certId) params.set("certId", cert.certId);
  return `${LINKEDIN_ADD_CERT_BASE}?${params.toString()}`;
}

/** The rows to show (and copy) beside the button, in LinkedIn's form order. */
export function linkedInFields(cert: LinkedInCert, issuedLabel: string) {
  return [
    { label: "Name", value: cert.name },
    { label: "Issuing organization", value: cert.organizationName },
    { label: "Issue date", value: issuedLabel },
    { label: "Credential ID", value: cert.certId },
    { label: "Credential URL", value: cert.certUrl },
  ].filter((f) => f.value.trim());
}
