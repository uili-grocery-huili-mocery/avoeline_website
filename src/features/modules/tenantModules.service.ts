import "server-only";

import { createElement } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { GenericNotificationEmail } from "@/emails/generic-notification";
import { sendPlatformEmail } from "@/src/lib/email/resend";
import { logger } from "@/src/lib/logger";
import { formatCurrency } from "@/src/lib/money";
import {
  hasModuleAccessMany,
  hasVendorModuleAccess,
} from "@/src/features/permissions/permissions.service";
import { isModuleKey, type ModuleKey } from "@/src/features/permissions/moduleKeys";
import {
  buildModuleCards,
  canRequestInstall,
  currencyForCountry,
  nextPeriodEnd,
  type CatalogModule,
  type InstallRow,
  type ModuleBillingPeriod,
  type ModuleCard,
  type ModuleCurrency,
} from "./modulesCatalog.logic";

export type ModuleAudience = "organizer" | "vendor";

const CATALOG_COLS =
  "key, name, description, audience, depends_on, price_monthly_pkr, price_yearly_pkr, price_monthly_usd, price_yearly_usd, is_active, coming_soon, sort_order";
const INSTALL_COLS =
  "id, module_key, status, grace_until, current_period_end, billing_period, installed_at, activated_at";

export async function listModuleCatalog(opts: { includeInactive?: boolean } = {}) {
  let q = supabaseAdmin.from(TABLES.MODULES).select(CATALOG_COLS).order("sort_order");
  if (!opts.includeInactive) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) {
    logger.warn("[modules] catalog read failed", { err: error.message });
    return [] as CatalogModule[];
  }
  return (data ?? []) as CatalogModule[];
}

async function listInstalls(userId: string): Promise<InstallRow[]> {
  const { data } = await supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .select(INSTALL_COLS)
    .eq("user_id", userId);
  return (data ?? []) as InstallRow[];
}

async function includedKeysFor(
  userId: string,
  audience: ModuleAudience,
  keys: ModuleKey[],
): Promise<Set<string>> {
  if (audience === "organizer") {
    const map = await hasModuleAccessMany(userId, keys);
    return new Set(
      Object.entries(map)
        .filter(([, v]) => v)
        .map(([k]) => k),
    );
  }
  const results = await Promise.all(keys.map((k) => hasVendorModuleAccess(userId, k)));
  return new Set(keys.filter((_, i) => results[i]));
}

export type ModulesPageData = {
  cards: ModuleCard[];
  currency: ModuleCurrency;
  period: ModuleBillingPeriod;
};

export async function getModulesPageData(opts: {
  userId: string;
  audience: ModuleAudience;
  period?: ModuleBillingPeriod;
}): Promise<ModulesPageData> {
  const period: ModuleBillingPeriod = opts.period === "year" ? "year" : "month";
  const [catalog, installs, { data: user }] = await Promise.all([
    listModuleCatalog(),
    listInstalls(opts.userId),
    supabaseAdmin.from(TABLES.USERS).select("country").eq("id", opts.userId).maybeSingle(),
  ]);
  const keys = catalog
    .filter((m) => m.audience === opts.audience || m.audience === "both")
    .map((m) => m.key)
    .filter(isModuleKey);
  const includedKeys = await includedKeysFor(opts.userId, opts.audience, keys);
  const currency = currencyForCountry(user?.country);
  const cards = buildModuleCards({
    catalog,
    audience: opts.audience,
    includedKeys,
    installs,
    currency,
    period,
    nowIso: new Date().toISOString(),
  });
  return { cards, currency, period };
}

async function notifyOwners(subject: string, body: string) {
  const owners = String(process.env.SAAS_OWNER_EMAILS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  if (!owners.length) return;
  await sendPlatformEmail({
    lane: "billing",
    to: owners,
    subject,
    react: createElement(GenericNotificationEmail, { heading: subject, body }),
  }).catch(() => undefined);
}

async function emailUser(userId: string, subject: string, heading: string, body: string) {
  const { data: user } = await supabaseAdmin
    .from(TABLES.USERS)
    .select("email")
    .eq("id", userId)
    .maybeSingle();
  if (!user?.email) return;
  await sendPlatformEmail({
    lane: "billing",
    to: user.email,
    subject,
    react: createElement(GenericNotificationEmail, { heading, body }),
  }).catch((err) => logger.warn("[modules] user email", { err: String(err) }));
}

type Result = { ok: true; message: string } | { ok: false; error: string };

/**
 * Install (or renew) a module. Free (price 0) activates at once; paid needs a
 * payment screenshot and owner approval. A removed-but-still-paid module (grace)
 * is restored without a new payment.
 */
export async function requestModuleInstall(opts: {
  userId: string;
  audience: ModuleAudience;
  moduleKey: string;
  period: ModuleBillingPeriod;
  screenshotPath?: string | null;
}): Promise<Result> {
  const { cards } = await getModulesPageData({
    userId: opts.userId,
    audience: opts.audience,
    period: opts.period,
  });
  const card = cards.find((c) => c.module.key === opts.moduleKey);
  const allowed = canRequestInstall(card);
  if (!allowed.ok) return allowed;
  const c = card!;
  const now = new Date().toISOString();

  // Restore within a paid term after "Remove".
  if (c.status === "grace" && c.install?.id) {
    await supabaseAdmin
      .from(TABLES.TENANT_MODULES)
      .update({ status: "active", grace_until: null, removed_at: null, updated_at: now })
      .eq("id", c.install.id);
    return { ok: true, message: `${c.module.name} restored.` };
  }

  // Upsert the install row (keep an active row active while a renewal is pending).
  let rowId = c.install?.id ?? null;
  const keepActive = c.status === "active";
  if (rowId) {
    if (!keepActive) {
      await supabaseAdmin
        .from(TABLES.TENANT_MODULES)
        .update({
          status: "pending_payment",
          billing_period: opts.period,
          currency: c.currency,
          source: "purchase",
          installed_by: opts.userId,
          removed_at: null,
          grace_until: null,
          updated_at: now,
        })
        .eq("id", rowId);
    }
  } else {
    const { data: inserted, error } = await supabaseAdmin
      .from(TABLES.TENANT_MODULES)
      .insert({
        user_id: opts.userId,
        module_key: c.module.key,
        status: "pending_payment",
        source: "purchase",
        billing_period: opts.period,
        currency: c.currency,
        installed_by: opts.userId,
      })
      .select("id")
      .single();
    if (error || !inserted?.id) {
      logger.error("[modules] install insert failed", { err: error?.message });
      return { ok: false, error: "Could not start the install. Please try again." };
    }
    rowId = inserted.id as string;
  }

  // Free module → activate now.
  if (!c.price) {
    await supabaseAdmin
      .from(TABLES.TENANT_MODULES)
      .update({
        status: "active",
        activated_at: now,
        current_period_end: null,
        updated_at: now,
      })
      .eq("id", rowId);
    return { ok: true, message: `${c.module.name} installed.` };
  }

  if (!opts.screenshotPath) return { ok: false, error: "Upload your payment screenshot." };

  // One pending payment per install row.
  const { count: pendingCount } = await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .select("id", { count: "exact", head: true })
    .eq("reference_type", "module")
    .eq("reference_id", rowId)
    .eq("status", "pending");
  if ((pendingCount ?? 0) > 0) {
    return { ok: false, error: "A payment for this module is already waiting for approval." };
  }

  const { error: payErr } = await supabaseAdmin.from(TABLES.PAYMENTS).insert({
    payer_id: opts.userId,
    purpose: "subscription",
    reference_type: "module",
    reference_id: rowId,
    total_amount: c.price,
    currency: c.currency,
    status: "pending",
    screenshot_url: opts.screenshotPath,
    screenshot_uploaded_at: now,
    payment_method_details: {
      module_key: c.module.key,
      billing_period: opts.period,
      renewal: keepActive,
    },
  });
  if (payErr) {
    logger.error("[modules] payment insert failed", { err: payErr.message });
    return { ok: false, error: "Could not record the payment. Please try again." };
  }

  const amount = formatCurrency(c.price, c.currency);
  await Promise.all([
    emailUser(
      opts.userId,
      `Payment received — ${c.module.name} pending approval`,
      "Payment screenshot received",
      `We received your payment of ${amount} for the ${c.module.name} module (${opts.period === "year" ? "yearly" : "monthly"}). It will switch on once approved, usually within 1–2 business days.`,
    ),
    notifyOwners(
      `Module payment pending — ${c.module.name}`,
      `A tenant paid ${amount} for ${c.module.name} (${opts.period}). Review it under Admin → Billing pending.`,
    ),
  ]);

  return {
    ok: true,
    message: keepActive
      ? `Renewal for ${c.module.name} sent for approval.`
      : `${c.module.name} will switch on once your payment is approved.`,
  };
}

/** Remove: keeps working until the paid term ends (grace), then switches off. Data is kept. */
export async function removeModule(opts: { userId: string; moduleKey: string }): Promise<Result> {
  const { data: row } = await supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .select("id, status, current_period_end, module_key")
    .eq("user_id", opts.userId)
    .eq("module_key", opts.moduleKey)
    .maybeSingle();
  if (!row) return { ok: false, error: "That module is not installed." };
  const now = new Date();

  if (row.status === "pending_payment") {
    await supabaseAdmin
      .from(TABLES.TENANT_MODULES)
      .update({ status: "removed", removed_at: now.toISOString(), updated_at: now.toISOString() })
      .eq("id", row.id);
    return { ok: true, message: "Install request cancelled." };
  }
  if (row.status !== "active") return { ok: false, error: "That module is not active." };

  const end = row.current_period_end ? Date.parse(row.current_period_end) : NaN;
  const graceUntil =
    Number.isFinite(end) && end > now.getTime() ? row.current_period_end : now.toISOString();
  await supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .update({
      status: "grace",
      grace_until: graceUntil,
      removed_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq("id", row.id);
  return {
    ok: true,
    message:
      graceUntil === now.toISOString()
        ? "Module removed. Your data is kept if you install it again."
        : `Module removed. It keeps working until ${new Date(graceUntil!).toDateString()}; your data is kept.`,
  };
}

// ---------------------------------------------------------------------------
// Admin approval (called from onboarding.service approve/reject for module payments)
// ---------------------------------------------------------------------------

type ModulePayment = {
  id: string;
  payer_id: string | null;
  reference_id: string | null;
  payment_method_details?: { module_key?: string; billing_period?: string } | null;
};

export async function activateModuleFromPayment(payment: ModulePayment): Promise<Result> {
  const rowId = String(payment.reference_id || "");
  const { data: row } = await supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .select("id, user_id, module_key, status, current_period_end, billing_period")
    .eq("id", rowId)
    .maybeSingle();
  if (!row) return { ok: false, error: "Install record not found." };

  const period: ModuleBillingPeriod =
    (payment.payment_method_details?.billing_period ?? row.billing_period) === "year"
      ? "year"
      : "month";
  const now = new Date().toISOString();
  const end = nextPeriodEnd(
    now,
    period,
    row.status === "active" || row.status === "grace" ? row.current_period_end : null,
  );

  const { error } = await supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .update({
      status: "active",
      activated_at: now,
      current_period_end: end,
      billing_period: period,
      grace_until: null,
      removed_at: null,
      updated_at: now,
    })
    .eq("id", row.id);
  if (error) return { ok: false, error: "Could not activate the module." };

  await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .update({ status: "verified", screenshot_verified: true, updated_at: now })
    .eq("id", payment.id);

  const { data: mod } = await supabaseAdmin
    .from(TABLES.MODULES)
    .select("name")
    .eq("key", row.module_key)
    .maybeSingle();
  const name = mod?.name || row.module_key;
  if (row.user_id) {
    await emailUser(
      String(row.user_id),
      `${name} is active`,
      `${name} is active`,
      `Your payment was approved. ${name} is switched on until ${new Date(end).toDateString()}.`,
    );
  }
  return { ok: true, message: `${name} activated.` };
}

export async function rejectModulePayment(
  payment: ModulePayment,
  reason?: string,
): Promise<Result> {
  const now = new Date().toISOString();
  await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .update({ status: "failed", updated_at: now })
    .eq("id", payment.id);
  // Install row stays as it was (pending_payment, or active for a renewal) so the
  // tenant can upload a new screenshot. Onboarding status is never touched.
  if (payment.payer_id) {
    const name = payment.payment_method_details?.module_key || "module";
    await emailUser(
      String(payment.payer_id),
      "Module payment needs attention",
      "Payment not approved",
      `${reason || "Your payment screenshot could not be verified."} You can upload a new screenshot for the ${name} module from the Modules page.`,
    );
  }
  return { ok: true, message: "Payment rejected." };
}

/** Labels for the admin pending list. */
export async function moduleNamesByInstallId(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { data } = await supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .select("id, module_key")
    .in("id", ids);
  const keys = [...new Set((data ?? []).map((r) => String(r.module_key)))];
  const { data: mods } = keys.length
    ? await supabaseAdmin.from(TABLES.MODULES).select("key, name").in("key", keys)
    : { data: [] as { key: string; name: string }[] };
  const nameByKey = new Map((mods ?? []).map((m) => [String(m.key), String(m.name)]));
  return new Map(
    (data ?? []).map((r) => [
      String(r.id),
      nameByKey.get(String(r.module_key)) || String(r.module_key),
    ]),
  );
}
