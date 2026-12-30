import { NextResponse, type NextRequest } from "next/server";
import { PDFDocument, StandardFonts } from "pdf-lib";
import tokens from "@/src/styles/theme.tokens.json";
import { sponsorReportByToken } from "@/src/features/organizations/server";
import { drawFitText, hexColor } from "@/src/features/certificates/server";
import { deliveredBenefits, sponsorReportRows } from "@/src/lib/sponsorReport.logic";
import { fetchOwnImage } from "@/src/lib/ownImage.server";
import { rateLimit } from "@/src/lib/rateLimit";

export const runtime = "nodejs";
const L = tokens.product.light;

/** F5: the one-page sponsor report PDF. Made on request; counts only, no attendee details. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!rateLimit(`sponsor-pdf:${token.slice(0, 12)}`, 10, 60).ok) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  const report = await sponsorReportByToken(token);
  if (!report) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const doc = await PDFDocument.create();
  doc.setTitle(`Sponsor report · ${report.eventTitle}`);
  const page = doc.addPage([595.28, 841.89]);
  const [bold, regular] = await Promise.all([
    doc.embedFont(StandardFonts.HelveticaBold),
    doc.embedFont(StandardFonts.Helvetica),
  ]);
  const W = 595.28 - 96;
  let y = 790;
  page.drawRectangle({ x: 0, y: 812, width: 595.28, height: 30, color: hexColor(L.primary) });
  await drawFitText(doc, page, regular, {
    text: `Sponsor report for ${report.sponsorName}${report.sponsorTier ? ` · ${report.sponsorTier}` : ""}`,
    x: 48,
    y,
    maxWidth: W,
    size: 11,
    color: L["ink-soft"],
  });
  y -= 30;
  await drawFitText(doc, page, bold, {
    text: report.eventTitle,
    x: 48,
    y,
    maxWidth: W,
    size: 24,
    color: L.ink,
    bold: true,
  });
  y -= 20;
  await drawFitText(doc, page, regular, {
    text: [report.eventDates, report.venue].filter(Boolean).join(" · "),
    x: 48,
    y,
    maxWidth: W,
    size: 11,
    color: L["ink-soft"],
  });
  y -= 44;
  const rows = sponsorReportRows(report);
  const colW = W / Math.max(1, Math.min(4, rows.length));
  rows.slice(0, 4).forEach((r, i) => {
    const x = 48 + i * colW;
    page.drawRectangle({
      x,
      y: y - 46,
      width: colW - 10,
      height: 60,
      borderColor: hexColor(L.line),
      borderWidth: 1,
    });
    page.drawText(r.label, {
      x: x + 10,
      y: y - 2,
      size: 9,
      font: regular,
      color: hexColor(L["ink-soft"]),
    });
    page.drawText(r.value, { x: x + 10, y: y - 32, size: 22, font: bold, color: hexColor(L.ink) });
  });
  y -= 90;
  const benefits = deliveredBenefits(report);
  if (benefits.length) {
    page.drawText("Benefits delivered", { x: 48, y, size: 13, font: bold, color: hexColor(L.ink) });
    y -= 20;
    for (const b of benefits.slice(0, 10)) {
      await drawFitText(doc, page, regular, {
        text: `•  ${b}`,
        x: 56,
        y,
        maxWidth: W - 8,
        size: 11,
        color: L.ink,
      });
      y -= 17;
    }
    y -= 12;
  }
  // Up to 4 photos the organizer chose (own storage only).
  const origin = new URL(req.url).origin;
  const imgs = (
    await Promise.all(report.photos.slice(0, 4).map((p) => fetchOwnImage(p, origin)))
  ).filter(Boolean);
  const pw = (W - 12) / 2;
  const ph = pw * 0.66;
  for (let i = 0; i < imgs.length && y - ph > 70; i += 1) {
    const img = imgs[i]!;
    const emb =
      img.type === "image/png" ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);
    const x = 48 + (i % 2) * (pw + 12);
    if (i % 2 === 0 && i > 0) y -= ph + 12;
    page.drawImage(emb, { x, y: y - ph, width: pw, height: ph });
  }
  page.drawText(
    "Only recorded numbers are shown. No attendee names or contact details are included. Made with Avoeline.",
    {
      x: 48,
      y: 40,
      size: 8,
      font: regular,
      color: hexColor(L["ink-faint"]),
    },
  );
  const bytes = await doc.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="sponsor-report.pdf"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
