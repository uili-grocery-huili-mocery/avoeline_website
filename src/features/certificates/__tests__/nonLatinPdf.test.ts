import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { defaultLayout } from "../layout.types";
import { renderCertificatePdf } from "../renderCertificate";
import { rasterizeCertificateText } from "../textRaster.server";

const data = {
  recipient_name: "محمد علی خان",
  role: "Attendee",
  event_title: "Łódź Summit · Đorđe",
  event_dates: "12 Oct 2026",
  issuer_name: "Avoeline",
  issuer_title: "Organizer",
  certificate_number: "CERT-TEST01",
  verify_url: "https://example.com/verify/test",
};

function isPdf(bytes: Uint8Array): boolean {
  return String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!) === "%PDF";
}

describe("S3: non-Latin certificate text", () => {
  it("renders Urdu and Latin-extended names through the server rasterizer", async () => {
    const bytes = await renderCertificatePdf(
      defaultLayout(),
      data,
      {},
      {
        rasterText: rasterizeCertificateText,
      },
    );
    assert.ok(isPdf(bytes));
    // The unencodable text lands as embedded images.
    assert.match(Buffer.from(bytes).toString("latin1"), /\/Subtype\s*\/Image/);
  });

  it("never throws without a rasterizer (folds to safe characters)", async () => {
    const bytes = await renderCertificatePdf(defaultLayout(), data);
    assert.ok(isPdf(bytes));
  });

  it("rasterizer returns a sized PNG for an Urdu name", async () => {
    const out = await rasterizeCertificateText({
      text: "محمد علی خان",
      fontSize: 32,
      bold: true,
      color: "#111111",
      align: "center",
    });
    assert.ok(out);
    assert.ok(out!.width > 20 && out!.height > 10);
    assert.equal(out!.png[1], 0x50); // "P" of the PNG signature
  });
});
