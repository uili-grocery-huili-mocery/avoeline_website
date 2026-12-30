import "server-only";

import QRCode from "qrcode";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { regStatusFromDb } from "@/data/statusMaps";
import tokens from "@/src/styles/theme.tokens.json";
import { signCheckInToken } from "@/src/features/registration";
import { drawFitText, hexColor } from "@/src/features/certificates/server";
import { holdsPlace } from "@/src/lib/attendance.logic";
import {
  badgeGrid,
  badgeOrganization,
  badgeRole,
  sortGuests,
  tierColor,
  type BadgeLayout,
  type GuestRow,
} from "@/src/lib/guestBadges.logic";

const L = tokens.product.light;
export const GUEST_COLORS = { ink: L.ink, soft: L["ink-soft"], line: L.line, paper: L.paper };
const TIER_PALETTE = [L["series-1"], L["series-2"], L["series-3"], L.success, L.warning, L.accent];

/** People holding a place at an event, A to Z (caller checks access). */
export async function guestRowsFor(eventId: string): Promise<{ title: string; rows: GuestRow[] }> {
  const [{ data: ev }, { data, error }] = await Promise.all([
    supabaseAdmin.from(TABLES.EVENTS).select("title").eq("id", eventId).maybeSingle(),
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select(
        "id, attendee_name, short_code, pricing_tier, tier, payment_status, status, custom_responses, extra",
      )
      .eq("event_id", eventId)
      .limit(20000),
  ]);
  if (error) throw new Error(error.message);
  const rows: GuestRow[] = (data ?? [])
    .map((r) => ({
      id: String(r.id),
      name: String(r.attendee_name || "—"),
      shortCode: String(r.short_code || ""),
      tier: String(r.pricing_tier || r.tier || "General"),
      payment: String(r.payment_status || "free"),
      status: regStatusFromDb(String(r.status)),
      answers: (r.custom_responses as Record<string, unknown>) ?? {},
      hackathonRole:
        ((r.extra as Record<string, unknown> | null)?.hackathonRole as string | null) ?? null,
    }))
    .filter((r) => holdsPlace(r.status));
  return { title: String(ev?.title || "Event"), rows: sortGuests(rows) };
}

/**
 * F8: badge PDF — name, role, organization, tier colour and the check-in QR, A6 or 8 on
 * A4. Made on request, never stored. Non-Latin names go through the certificate rasterizer.
 */
export async function buildBadgesPdf(eventId: string, layout: BadgeLayout): Promise<Uint8Array> {
  const { title, rows } = await guestRowsFor(eventId);
  const doc = await PDFDocument.create();
  doc.setTitle(`Badges · ${title}`);
  const [bold, regular] = await Promise.all([
    doc.embedFont(StandardFonts.HelveticaBold),
    doc.embedFont(StandardFonts.Helvetica),
  ]);
  const tiers = [...new Set(rows.map((r) => r.tier))];
  const grid = badgeGrid(layout);
  let page = null as ReturnType<PDFDocument["addPage"]> | null;
  for (let i = 0; i < rows.length; i += 1) {
    const slot = i % grid.boxes.length;
    if (slot === 0) page = doc.addPage([grid.page.width, grid.page.height]);
    const box = grid.boxes[slot];
    const r = rows[i];
    const pad = layout === "a6" ? 22 : 14;
    const band = layout === "a6" ? 34 : 18;
    const color = tierColor(r.tier, tiers, TIER_PALETTE);
    // Cut line (8 on A4) and the tier colour band.
    if (layout === "a4x8")
      page!.drawRectangle({ ...box, borderColor: hexColor(L.line), borderWidth: 0.5 });
    page!.drawRectangle({
      x: box.x,
      y: box.y + box.height - band,
      width: box.width,
      height: band,
      color: hexColor(color),
    });
    await drawFitText(doc, page!, bold, {
      text: r.tier,
      x: box.x + pad,
      y: box.y + box.height - band + band * 0.33,
      maxWidth: box.width - pad * 2,
      size: layout === "a6" ? 13 : 9,
      color: L["primary-foreground"],
      bold: true,
    });
    const qrSize = layout === "a6" ? 120 : 62;
    const qrPng = await QRCode.toBuffer(signCheckInToken({ registrationId: r.id, eventId }), {
      type: "png",
      errorCorrectionLevel: "M",
      margin: 1,
      width: 300,
    });
    const qr = await doc.embedPng(qrPng);
    const textW = layout === "a6" ? box.width - pad * 2 : box.width - pad * 3 - qrSize;
    const nameY = layout === "a6" ? box.y + box.height - band - 52 : box.y + box.height - band - 30;
    await drawFitText(doc, page!, bold, {
      text: r.name,
      x: box.x + pad,
      y: nameY,
      maxWidth: textW,
      size: layout === "a6" ? 26 : 15,
      color: L.ink,
      bold: true,
    });
    await drawFitText(doc, page!, regular, {
      text: badgeRole(r),
      x: box.x + pad,
      y: nameY - (layout === "a6" ? 26 : 17),
      maxWidth: textW,
      size: layout === "a6" ? 14 : 9,
      color: L["ink-soft"],
    });
    const org = badgeOrganization(r.answers);
    if (org)
      await drawFitText(doc, page!, regular, {
        text: org,
        x: box.x + pad,
        y: nameY - (layout === "a6" ? 46 : 30),
        maxWidth: textW,
        size: layout === "a6" ? 13 : 8.5,
        color: L["ink-soft"],
      });
    if (layout === "a6") {
      page!.drawImage(qr, {
        x: box.x + (box.width - qrSize) / 2,
        y: box.y + 48,
        width: qrSize,
        height: qrSize,
      });
      await drawFitText(doc, page!, regular, {
        text: r.shortCode,
        x: box.x + pad,
        y: box.y + 30,
        maxWidth: box.width - pad * 2,
        size: 11,
        color: L["ink-soft"],
        align: "center",
      });
      await drawFitText(doc, page!, regular, {
        text: title,
        x: box.x + pad,
        y: box.y + 14,
        maxWidth: box.width - pad * 2,
        size: 9,
        color: L["ink-faint"],
        align: "center",
      });
    } else {
      page!.drawImage(qr, {
        x: box.x + box.width - pad - qrSize,
        y: box.y + pad,
        width: qrSize,
        height: qrSize,
      });
      await drawFitText(doc, page!, regular, {
        text: r.shortCode,
        x: box.x + pad,
        y: box.y + pad + 4,
        maxWidth: textW,
        size: 8,
        color: L["ink-soft"],
      });
    }
  }
  if (!rows.length) doc.addPage([grid.page.width, grid.page.height]);
  return doc.save();
}
