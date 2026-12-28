import "server-only";

import { randomUUID } from "crypto";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { registrationBoundIso } from "@/src/lib/registrationState";
import {
  canBuyPass,
  creditablePass,
  passEndsAt,
  type PassBuyCheck,
  type PassRow,
} from "./eventPass.logic";

/** payments.reference_type values for the owner's approval queue. */
export const EVENT_PASS_REFERENCE = "event_pass";
export const EVENT_TOPUP_REFERENCE = "event_topup";

const PASS_COLS =
  "id, organizer_id, event_id, status, source, price_paid_pkr, payment_id, starts_at, ends_at";

type PaymentRow = {
  id: string;
  payer_id: string | null;
  reference_id: string | null;
  reference_type: string | null;
  total_amount: number | string | null;
};

export type TopupProduct = {
  kind: "registrations" | "storage";
  name: string;
  amount: number;
  price_pkr: number;
  period: "once" | "month";
};

/** When the event ends: end of its last day in its own timezone. */
async function eventEndIso(eventId: string): Promise<{
  endIso: string | null;
  organizerId: string;
  title: string;
} | null> {
  const { data } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("id, organizer_id, title, start_date, end_date, timezone")
    .eq("id", eventId)
    .maybeSingle();
  if (!data) return null;
  const day = String(data.end_date || data.start_date || "");
  return {
    endIso: day ? registrationBoundIso(day, "end", data.timezone as string | null) : null,
    organizerId: String(data.organizer_id || ""),
    title: String(data.title || "Event"),
  };
}

/** Price of the pass (the event_pass plan row, Admin → Plans). Null = not on sale. */
export async function eventPassPrice(): Promise<{ price: number; currency: string } | null> {
  const { data } = await supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .select("price_once, currency, is_active")
    .eq("key", "event_pass")
    .maybeSingle();
  const price = Number((data as { price_once?: number | null } | null)?.price_once ?? NaN);
  if (!data || data.is_active === false || !Number.isFinite(price)) return null;
  return { price, currency: String(data.currency || "PKR") };
}

export type EventPassState = {
  pass: PassRow | null;
  price: { price: number; currency: string } | null;
  buy: PassBuyCheck;
  /** Pass could not be bought because a live or pending one exists. */
  hasLiveOrPending: boolean;
};

export async function getEventPassState(eventId: string): Promise<EventPassState> {
  const [{ data: rows }, price, ev] = await Promise.all([
    supabaseAdmin
      .from(TABLES.EVENT_PASSES)
      .select(PASS_COLS)
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(1),
    eventPassPrice(),
    eventEndIso(eventId),
  ]);
  const pass = ((rows as PassRow[] | null) ?? [])[0] ?? null;
  const live = Boolean(pass && ["active", "pending_payment"].includes(pass.status));
  return {
    pass,
    price,
    buy: canBuyPass(ev?.endIso ?? null),
    hasLiveOrPending:
      live &&
      !(pass?.status === "active" && pass.ends_at && Date.parse(pass.ends_at) <= Date.now()),
  };
}

/** Organizer buys a pass: pass row (pending) + payment for the owner's approval queue. */
export async function requestEventPass(input: {
  organizerId: string;
  eventId: string;
  screenshotPath: string | null;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const ev = await eventEndIso(input.eventId);
  if (!ev || ev.organizerId !== input.organizerId) return { ok: false, error: "Event not found." };
  const state = await getEventPassState(input.eventId);
  if (!state.price) return { ok: false, error: "The Event Pass is not on sale right now." };
  if (!state.buy.ok) return { ok: false, error: state.buy.message };
  if (state.hasLiveOrPending)
    return {
      ok: false,
      error: "This event already has an Event Pass (active or awaiting approval).",
    };
  if (state.price.price > 0 && !input.screenshotPath)
    return { ok: false, error: "Upload the payment screenshot." };

  const passId = randomUUID();
  const paymentId = randomUUID();
  const now = new Date().toISOString();
  const { error: passErr } = await supabaseAdmin.from(TABLES.EVENT_PASSES).insert({
    id: passId,
    organizer_id: input.organizerId,
    event_id: input.eventId,
    status: "pending_payment",
    source: "purchase",
    price_paid_pkr: state.price.price,
  });
  if (passErr) {
    logger.warn("[eventPass] insert", { err: passErr.message });
    return { ok: false, error: "Could not start the Event Pass. Try again." };
  }
  const { error: payErr } = await supabaseAdmin.from(TABLES.PAYMENTS).insert({
    id: paymentId,
    payer_id: input.organizerId,
    purpose: "subscription",
    reference_type: EVENT_PASS_REFERENCE,
    reference_id: passId,
    total_amount: state.price.price,
    currency: state.price.currency,
    status: "pending",
    screenshot_url: input.screenshotPath,
    screenshot_uploaded_at: input.screenshotPath ? now : null,
    payment_method_details: { event_id: input.eventId, event_title: ev.title },
  });
  if (payErr) {
    await supabaseAdmin.from(TABLES.EVENT_PASSES).update({ status: "cancelled" }).eq("id", passId);
    logger.warn("[eventPass] payment", { err: payErr.message });
    return { ok: false, error: "Could not record the payment. Try again." };
  }
  await supabaseAdmin.from(TABLES.EVENT_PASSES).update({ payment_id: paymentId }).eq("id", passId);
  return { ok: true, message: "Payment sent for approval. The pass starts when it is approved." };
}

/** Start an approved pass: now → passEndsAt(now, event end). */
async function startPass(
  passId: string,
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const { data: pass } = await supabaseAdmin
    .from(TABLES.EVENT_PASSES)
    .select(PASS_COLS)
    .eq("id", passId)
    .maybeSingle();
  if (!pass) return { ok: false, error: "Event Pass not found." };
  const ev = await eventEndIso(String(pass.event_id));
  const startsAt = new Date().toISOString();
  const endsAt = passEndsAt(startsAt, ev?.endIso ?? null);
  const { error } = await supabaseAdmin
    .from(TABLES.EVENT_PASSES)
    .update({ status: "active", starts_at: startsAt, ends_at: endsAt, updated_at: startsAt })
    .eq("id", passId);
  if (error) return { ok: false, error: "Could not start the Event Pass." };
  return {
    ok: true,
    message: `Event Pass for ${ev?.title ?? "the event"} active until ${endsAt.slice(0, 10)}.`,
  };
}

export async function activateEventPassFromPayment(payment: PaymentRow) {
  if (!payment.reference_id) return { ok: false as const, error: "Payment has no Event Pass." };
  const r = await startPass(payment.reference_id);
  if (!r.ok) return r;
  await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .update({ status: "verified", screenshot_verified: true, updated_at: new Date().toISOString() })
    .eq("id", payment.id);
  return r;
}

export async function rejectEventPassPayment(payment: PaymentRow) {
  if (payment.reference_id) {
    await supabaseAdmin
      .from(TABLES.EVENT_PASSES)
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", payment.reference_id)
      .eq("status", "pending_payment");
  }
  await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .update({ status: "failed", updated_at: new Date().toISOString() })
    .eq("id", payment.id);
}

/** Owner grants a pass without payment (launch offer or support). */
export async function grantEventPass(input: {
  eventId: string;
  source: "admin" | "launch_offer";
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const ev = await eventEndIso(input.eventId);
  if (!ev) return { ok: false, error: "Event not found." };
  const state = await getEventPassState(input.eventId);
  if (state.hasLiveOrPending) return { ok: false, error: "This event already has an Event Pass." };
  const passId = randomUUID();
  const { error } = await supabaseAdmin.from(TABLES.EVENT_PASSES).insert({
    id: passId,
    organizer_id: ev.organizerId,
    event_id: input.eventId,
    status: "pending_payment",
    source: input.source,
    price_paid_pkr: 0,
  });
  if (error) return { ok: false, error: "Could not grant the Event Pass." };
  return startPass(passId);
}

/**
 * After an event's dates change: recalculate its active pass with the same rule, from
 * the original start (doc 30 §5). A pass never ends while its event is live.
 */
export async function recalcEventPass(eventId: string): Promise<void> {
  const { data: pass } = await supabaseAdmin
    .from(TABLES.EVENT_PASSES)
    .select(PASS_COLS)
    .eq("event_id", eventId)
    .eq("status", "active")
    .maybeSingle();
  if (!pass?.starts_at) return;
  const ev = await eventEndIso(eventId);
  const endsAt = passEndsAt(String(pass.starts_at), ev?.endIso ?? null);
  if (endsAt === pass.ends_at) return;
  await supabaseAdmin
    .from(TABLES.EVENT_PASSES)
    .update({ ends_at: endsAt, updated_at: new Date().toISOString() })
    .eq("id", pass.id);
}

/** A pass yearly Pro can credit (bought within 30 days), for the plan checkout. */
export async function creditablePassFor(organizerId: string): Promise<PassRow | null> {
  const { data } = await supabaseAdmin
    .from(TABLES.EVENT_PASSES)
    .select(PASS_COLS)
    .eq("organizer_id", organizerId)
    .eq("status", "active");
  return creditablePass((data as PassRow[] | null) ?? []);
}

/** Yearly Pro approved: the credited pass becomes "credited"; the event keeps access via Pro. */
export async function markPassCredited(passId: string): Promise<void> {
  await supabaseAdmin
    .from(TABLES.EVENT_PASSES)
    .update({ status: "credited", updated_at: new Date().toISOString() })
    .eq("id", passId)
    .eq("status", "active");
}

// ── Top-ups (doc 30 §3.3) ────────────────────────────────────────────────────

export async function listTopupProducts(): Promise<TopupProduct[]> {
  const { data, error } = await supabaseAdmin
    .from(TABLES.TOPUP_PRODUCTS)
    .select("kind, name, amount, price_pkr, period, is_active")
    .eq("is_active", true);
  if (error) return [];
  return ((data as (TopupProduct & { is_active: boolean })[] | null) ?? []).map((r) => ({
    kind: r.kind,
    name: r.name,
    amount: Number(r.amount),
    price_pkr: Number(r.price_pkr),
    period: r.period,
  }));
}

export async function requestTopup(input: {
  organizerId: string;
  kind: "registrations" | "storage";
  eventId?: string | null;
  screenshotPath: string | null;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const product = (await listTopupProducts()).find((p) => p.kind === input.kind);
  if (!product) return { ok: false, error: "That top-up is not on sale." };
  if (input.kind === "registrations") {
    const ev = input.eventId ? await eventEndIso(input.eventId) : null;
    if (!ev || ev.organizerId !== input.organizerId)
      return { ok: false, error: "Event not found." };
  }
  if (product.price_pkr > 0 && !input.screenshotPath)
    return { ok: false, error: "Upload the payment screenshot." };
  const topupId = randomUUID();
  const paymentId = randomUUID();
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin.from(TABLES.EVENT_TOPUPS).insert({
    id: topupId,
    organizer_id: input.organizerId,
    event_id: input.kind === "registrations" ? input.eventId : null,
    kind: input.kind,
    amount: product.amount,
    status: "pending_payment",
    period: product.period,
    price_paid_pkr: product.price_pkr,
  });
  if (error) return { ok: false, error: "Could not start the top-up. Try again." };
  const { error: payErr } = await supabaseAdmin.from(TABLES.PAYMENTS).insert({
    id: paymentId,
    payer_id: input.organizerId,
    purpose: "subscription",
    reference_type: EVENT_TOPUP_REFERENCE,
    reference_id: topupId,
    total_amount: product.price_pkr,
    currency: "PKR",
    status: "pending",
    screenshot_url: input.screenshotPath,
    screenshot_uploaded_at: input.screenshotPath ? now : null,
    payment_method_details: {
      kind: input.kind,
      name: product.name,
      event_id: input.eventId ?? null,
    },
  });
  if (payErr) {
    await supabaseAdmin.from(TABLES.EVENT_TOPUPS).update({ status: "cancelled" }).eq("id", topupId);
    return { ok: false, error: "Could not record the payment. Try again." };
  }
  await supabaseAdmin.from(TABLES.EVENT_TOPUPS).update({ payment_id: paymentId }).eq("id", topupId);
  return { ok: true, message: `${product.name}: payment sent for approval.` };
}

export async function activateTopupFromPayment(payment: PaymentRow) {
  if (!payment.reference_id) return { ok: false as const, error: "Payment has no top-up." };
  const { data: t } = await supabaseAdmin
    .from(TABLES.EVENT_TOPUPS)
    .select("id, period, kind, amount")
    .eq("id", payment.reference_id)
    .maybeSingle();
  if (!t) return { ok: false as const, error: "Top-up not found." };
  const start = new Date();
  const end = t.period === "month" ? new Date(start) : null;
  if (end) end.setUTCMonth(end.getUTCMonth() + 1);
  const { error } = await supabaseAdmin
    .from(TABLES.EVENT_TOPUPS)
    .update({
      status: "active",
      starts_at: start.toISOString(),
      ends_at: end ? end.toISOString() : null,
      updated_at: start.toISOString(),
    })
    .eq("id", t.id);
  if (error) return { ok: false as const, error: "Could not start the top-up." };
  await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .update({ status: "verified", screenshot_verified: true, updated_at: start.toISOString() })
    .eq("id", payment.id);
  return { ok: true as const, message: `Top-up active (${t.kind}, ${t.amount}).` };
}

export async function rejectTopupPayment(payment: PaymentRow) {
  if (payment.reference_id) {
    await supabaseAdmin
      .from(TABLES.EVENT_TOPUPS)
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", payment.reference_id)
      .eq("status", "pending_payment");
  }
  await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .update({ status: "failed", updated_at: new Date().toISOString() })
    .eq("id", payment.id);
}
