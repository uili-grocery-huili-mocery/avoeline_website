import "server-only";

import { createElement } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { GenericNotificationEmail } from "@/emails/generic-notification";
import { sendPlatformEmail } from "@/src/lib/email/resend";
import { logger } from "@/src/lib/logger";
import { formatCurrency } from "@/src/lib/money";
import { hasModuleAccessMany, hasVendorModuleAccess } from "@/src/features/permissions/server";
import { isModuleKey, type ModuleKey } from "@/src/features/permissions";
import { activeInstalledKeys } from "./tenantModules.logic";
import {
  buildModuleCards,
  canRequestInstall,
  currencyForCountry,
  moduleCheckout,
  nextPeriodEnd,
  type CatalogModule,
  type InstallRow,
  type ModuleBillingPeriod,
  type ModuleCard,
  type ModuleCurrency,
} from "./modulesCatalog.logic";

export type ModuleAudience = "organizer" | "vendor";

/**
 * Who a module is installed for (S4): a user account (organizer/vendor) or an
 * organization (club or department). Org installs are made by their president /
 * admin (`actorId`) and reach every organizer the resolver ties to that org;
 * department installs also reach the department's clubs.
 */
export type ModuleTenant =
  | { kind: "user"; userId: string; audience: ModuleAudience }
  | { kind: "org"; orgId: string; orgType: "club" | "department"; actorId: string };

export function userTenant(userId: string, audience: ModuleAudience): ModuleTenant {
  return { kind: "user", userId, audience };
}

function tenantAudience(t: ModuleTenant): ModuleAudience {
  return t.kind === "user" ? t.audience : "organizer";
}

/** The person acting (and paying / receiving billing mail). */
function tenantActor(t: ModuleTenant): string {
  return t.kind === "user" ? t.userId : t.actorId;
}

function tenantColumn(t: ModuleTenant): { user_id: string } | { org_id: string } {
  return t.kind === "user" ? { user_id: t.userId } : { org_id: t.orgId };
}

const CATALOG_COLS =
  "key, name, description, audience, depends_on, price_monthly_pkr, price_yearly_pkr, price_monthly_usd, price_yearly_usd, is_active, coming_soon, sort_order, category, tagline, highlights, show_on_site";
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

async function listInstalls(t: ModuleTenant): Promise<InstallRow[]> {
  let q = supabaseAdmin.from(TABLES.TENANT_MODULES).select(INSTALL_COLS);
  q = t.kind === "user" ? q.eq("user_id", t.userId) : q.eq("org_id", t.orgId);
  const { data } = await q;
  return (data ?? []) as InstallRow[];
}

async function includedKeysFor(t: ModuleTenant, keys: ModuleKey[]): Promise<Set<string>> {
  if (t.kind === "org") {
    // Already on for this org: admin-granted club access, or (for a club) an
    // active install on its parent department.
    const [{ data: granted }, { data: org }] = await Promise.all([
      supabaseAdmin
        .from(TABLES.ORG_MODULE_ACCESS)
        .select("module_key, enabled")
        .eq("org_id", t.orgId)
        .in("module_key", keys),
      supabaseAdmin
        .from(TABLES.ORGANIZATIONS)
        .select("parent_org_id")
        .eq("id", t.orgId)
        .maybeSingle(),
    ]);
    const out = new Set(
      (granted ?? []).filter((r) => r.enabled !== false).map((r) => String(r.module_key)),
    );
    if (org?.parent_org_id) {
      const { data: parentRows } = await supabaseAdmin
        .from(TABLES.TENANT_MODULES)
        .select("module_key, status, grace_until, current_period_end")
        .eq("org_id", String(org.parent_org_id))
        .in("status", ["active", "grace"]);
      for (const k of activeInstalledKeys(parentRows ?? [], new Date().toISOString())) out.add(k);
    }
    return out;
  }
  if (t.audience === "organizer") {
    const map = await hasModuleAccessMany(t.userId, keys);
    return new Set(
      Object.entries(map)
        .filter(([, v]) => v)
        .map(([k]) => k),
    );
  }
  const results = await Promise.all(keys.map((k) => hasVendorModuleAccess(t.userId, k)));
  return new Set(keys.filter((_, i) => results[i]));
}

export type ModulesPageData = {
  cards: ModuleCard[];
  currency: ModuleCurrency;
  period: ModuleBillingPeriod;
};

export async function getModulesPageData(opts: {
  tenant: ModuleTenant;
  period?: ModuleBillingPeriod;
}): Promise<ModulesPageData> {
  const period: ModuleBillingPeriod = opts.period === "year" ? "year" : "month";
  const audience = tenantAudience(opts.tenant);
  const [catalog, installs, { data: user }] = await Promise.all([
    listModuleCatalog(),
    listInstalls(opts.tenant),
    supabaseAdmin
      .from(TABLES.USERS)
      .select("country")
      .eq("id", tenantActor(opts.tenant))
      .maybeSingle(),
  ]);
  const keys = catalog
    .filter((m) => m.audience === audience || m.audience === "both")
    .map((m) => m.key)
    .filter(isModuleKey);
  const includedKeys = await includedKeysFor(opts.tenant, keys);
  const currency = currencyForCountry(user?.country);
  const cards = buildModuleCards({
    catalog,
    audience,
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
  tenant: ModuleTenant;
  moduleKey: string;
  period: ModuleBillingPeriod;
  screenshotPath?: string | null;
}): Promise<Result> {
  const actorId = tenantActor(opts.tenant);
  const { cards } = await getModulesPageData({ tenant: opts.tenant, period: opts.period });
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
          installed_by: actorId,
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
        ...tenantColumn(opts.tenant),
        module_key: c.module.key,
        status: "pending_payment",
        source: "purchase",
        billing_period: opts.period,
        currency: c.currency,
        installed_by: actorId,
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
    payer_id: actorId,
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
      ...(opts.tenant.kind === "org"
        ? { org_id: opts.tenant.orgId, org_type: opts.tenant.orgType }
        : {}),
    },
  });
  if (payErr) {
    logger.error("[modules] payment insert failed", { err: payErr.message });
    return { ok: false, error: "Could not record the payment. Please try again." };
  }

  const amount = formatCurrency(c.price, c.currency);
  await Promise.all([
    emailUser(
      actorId,
      `Payment received — ${c.module.name} pending approval`,
      "Payment screenshot received",
      `We received your payment of ${amount} for the ${c.module.name} module (${opts.period === "year" ? "yearly" : "monthly"}). It will switch on once approved, usually within 1–2 business days.`,
    ),
    notifyOwners(
      `Module payment pending — ${c.module.name}`,
      `${opts.tenant.kind === "org" ? `A ${opts.tenant.orgType}` : "A tenant"} paid ${amount} for ${c.module.name} (${opts.period}). Review it under Admin → Billing pending.`,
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
export async function removeModule(opts: {
  tenant: ModuleTenant;
  moduleKey: string;
}): Promise<Result> {
  let q = supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .select("id, status, current_period_end, module_key")
    .eq("module_key", opts.moduleKey);
  q =
    opts.tenant.kind === "user"
      ? q.eq("user_id", opts.tenant.userId)
      : q.eq("org_id", opts.tenant.orgId);
  const { data: row } = await q.maybeSingle();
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

/**
 * Order several modules at once (sign-up "Pick modules" and the Modules page).
 * Required dependencies are added. Free ones switch on now; the priced ones wait
 * on ONE payment for the total, and the owner's approval activates them all.
 */
export async function requestModuleBundle(opts: {
  tenant: ModuleTenant;
  moduleKeys: string[];
  period: ModuleBillingPeriod;
  screenshotPath?: string | null;
}): Promise<Result> {
  const actorId = tenantActor(opts.tenant);
  const { cards } = await getModulesPageData({ tenant: opts.tenant, period: opts.period });
  const order = moduleCheckout(cards, opts.moduleKeys);
  if (!order.ok) return order;
  if (order.total > 0 && !opts.screenshotPath) {
    return { ok: false, error: "Upload your payment screenshot." };
  }
  const now = new Date().toISOString();

  const paidIds: string[] = [];
  const paidKeys: string[] = [];
  const freeNames: string[] = [];
  for (const card of order.items) {
    const free = !card.price;
    const existingId = card.install?.id ?? null;
    const values = {
      status: free ? "active" : "pending_payment",
      billing_period: opts.period,
      currency: card.currency,
      source: "purchase",
      installed_by: actorId,
      removed_at: null,
      grace_until: null,
      ...(free ? { activated_at: now, current_period_end: null } : {}),
      updated_at: now,
    };
    let rowId = existingId;
    if (rowId) {
      await supabaseAdmin.from(TABLES.TENANT_MODULES).update(values).eq("id", rowId);
    } else {
      const { data: inserted, error } = await supabaseAdmin
        .from(TABLES.TENANT_MODULES)
        .insert({ ...tenantColumn(opts.tenant), module_key: card.module.key, ...values })
        .select("id")
        .single();
      if (error || !inserted?.id) {
        logger.error("[modules] bundle insert failed", { err: error?.message });
        return { ok: false, error: "Could not start the order. Please try again." };
      }
      rowId = String(inserted.id);
    }
    if (free) freeNames.push(card.module.name);
    else {
      paidIds.push(rowId);
      paidKeys.push(card.module.key);
    }
  }

  if (!paidIds.length) {
    return { ok: true, message: `Installed: ${freeNames.join(", ")}.` };
  }

  const { error: payErr } = await supabaseAdmin.from(TABLES.PAYMENTS).insert({
    payer_id: actorId,
    purpose: "subscription",
    reference_type: MODULE_BUNDLE_REFERENCE,
    reference_id: paidIds[0],
    total_amount: order.total,
    currency: order.currency,
    status: "pending",
    screenshot_url: opts.screenshotPath,
    screenshot_uploaded_at: now,
    payment_method_details: {
      install_ids: paidIds,
      module_keys: paidKeys,
      billing_period: opts.period,
      ...(opts.tenant.kind === "org"
        ? { org_id: opts.tenant.orgId, org_type: opts.tenant.orgType }
        : {}),
    },
  });
  if (payErr) {
    logger.error("[modules] bundle payment insert failed", { err: payErr.message });
    return { ok: false, error: "Could not record the payment. Please try again." };
  }

  const names = order.items
    .filter((c) => c.price)
    .map((c) => c.module.name)
    .join(", ");
  const amount = formatCurrency(order.total, order.currency);
  const periodLabel = opts.period === "year" ? "yearly" : "monthly";
  await Promise.all([
    emailUser(
      actorId,
      "Payment received — modules pending approval",
      "Payment screenshot received",
      `We received your payment of ${amount} (${periodLabel}) for: ${names}. They switch on once approved, usually within 1–2 business days.`,
    ),
    notifyOwners(
      "Module order pending",
      `${opts.tenant.kind === "org" ? `A ${opts.tenant.orgType}` : "A tenant"} paid ${amount} (${periodLabel}) for: ${names}. Review it under Admin → Billing pending.`,
    ),
  ]);
  return {
    ok: true,
    message: `${names} will switch on once your payment of ${amount} is approved.`,
  };
}

/** Labels for bundle payments in the admin pending list. */
export async function moduleNamesByKey(keys: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(keys.filter(Boolean))];
  if (!unique.length) return new Map();
  const { data } = await supabaseAdmin.from(TABLES.MODULES).select("key, name").in("key", unique);
  return new Map((data ?? []).map((m) => [String(m.key), String(m.name)]));
}

// ---------------------------------------------------------------------------
// Admin approval (called from onboarding.service approve/reject for module payments)
// ---------------------------------------------------------------------------

type ModulePayment = {
  id: string;
  payer_id: string | null;
  reference_id: string | null;
  reference_type?: string | null;
  payment_method_details?: {
    module_key?: string;
    billing_period?: string;
    /** module_bundle payments: every install row the one transfer pays for. */
    install_ids?: string[];
    module_keys?: string[];
  } | null;
};

/** Payment reference type for one transfer covering several modules. */
export const MODULE_BUNDLE_REFERENCE = "module_bundle";

export async function activateModuleFromPayment(payment: ModulePayment): Promise<Result> {
  const rowId = String(payment.reference_id || "");
  const activated = await activateInstall(rowId, payment.payment_method_details?.billing_period);
  if (!activated.ok) return activated;
  const now = new Date().toISOString();
  await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .update({ status: "verified", screenshot_verified: true, updated_at: now })
    .eq("id", payment.id);
  if (activated.notifyId) {
    await emailUser(
      activated.notifyId,
      `${activated.name} is active`,
      `${activated.name} is active`,
      `Your payment was approved. ${activated.name} is switched on until ${new Date(activated.end).toDateString()}.`,
    );
  }
  return { ok: true, message: `${activated.name} activated.` };
}

/** Approve one transfer that pays for several modules: activate every install in it. */
export async function activateModuleBundleFromPayment(payment: ModulePayment): Promise<Result> {
  const ids = (payment.payment_method_details?.install_ids ?? []).map(String).filter(Boolean);
  if (!ids.length) return { ok: false, error: "This payment lists no modules." };
  const results = [];
  for (const id of ids) {
    results.push(await activateInstall(id, payment.payment_method_details?.billing_period));
  }
  const failed = results.filter((r) => !r.ok);
  if (failed.length === results.length) {
    return { ok: false, error: "None of the modules in this payment could be activated." };
  }
  const now = new Date().toISOString();
  await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .update({ status: "verified", screenshot_verified: true, updated_at: now })
    .eq("id", payment.id);
  const done = results.filter((r): r is Extract<typeof r, { ok: true }> => r.ok);
  const names = done.map((r) => r.name).join(", ");
  const notifyId = done.find((r) => r.notifyId)?.notifyId;
  if (notifyId) {
    await emailUser(
      notifyId,
      "Your modules are active",
      "Your modules are active",
      `Your payment was approved. These modules are switched on until ${new Date(done[0]!.end).toDateString()}: ${names}.`,
    );
  }
  return {
    ok: true,
    message: failed.length
      ? `Activated ${names}; ${failed.length} could not be activated.`
      : `Activated ${names}.`,
  };
}

async function activateInstall(
  rowId: string,
  paidPeriod: string | undefined,
): Promise<
  { ok: true; name: string; end: string; notifyId: string | null } | { ok: false; error: string }
> {
  const { data: row } = await supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .select("id, user_id, installed_by, module_key, status, current_period_end, billing_period")
    .eq("id", rowId)
    .maybeSingle();
  if (!row) return { ok: false, error: "Install record not found." };

  const period: ModuleBillingPeriod =
    (paidPeriod ?? row.billing_period) === "year" ? "year" : "month";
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

  const { data: mod } = await supabaseAdmin
    .from(TABLES.MODULES)
    .select("name")
    .eq("key", row.module_key)
    .maybeSingle();
  const notifyId = row.user_id || row.installed_by;
  return {
    ok: true,
    name: String(mod?.name || row.module_key),
    end,
    notifyId: notifyId ? String(notifyId) : null,
  };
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
    const name =
      payment.reference_type === MODULE_BUNDLE_REFERENCE
        ? (payment.payment_method_details?.module_keys ?? []).join(", ") || "modules"
        : payment.payment_method_details?.module_key || "module";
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
