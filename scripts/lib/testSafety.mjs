/**
 * Node scripts guard — refuse production / avoeline.aroxes.com.
 */
const BLOCKED = new Set(["avoeline.aroxes.com"]);

export function checkSafeTestTarget(env = process.env) {
  const appEnv = (env.APP_ENV || "local").trim().toLowerCase();
  if (appEnv === "production") {
    return { ok: false, reason: "Refusing: APP_ENV=production" };
  }
  const raw = env.BASE_URL || env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: `Refusing: invalid BASE_URL (${raw})` };
  }
  const host = url.hostname.toLowerCase();
  if (BLOCKED.has(host)) {
    return { ok: false, reason: `Refusing: host ${host} is blocked` };
  }
  const allow = (env.TEST_HOST_ALLOWLIST || "localhost,127.0.0.1")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const ok = allow.some((entry) => host === entry || host.endsWith(`.${entry}`));
  if (!ok) {
    return { ok: false, reason: `Refusing: host ${host} not on TEST_HOST_ALLOWLIST` };
  }
  // The data these scripts write or delete lives in Supabase, not at BASE_URL:
  // a local app pointed at the cloud project (.env.local) must not pass by default.
  const sb = String(env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  if (sb) {
    let sbHost = "";
    try {
      sbHost = new URL(sb).hostname.toLowerCase();
    } catch {
      return { ok: false, reason: `Refusing: invalid NEXT_PUBLIC_SUPABASE_URL (${sb})` };
    }
    const sbLocal = sbHost === "127.0.0.1" || sbHost === "localhost";
    if (!sbLocal && String(env.ALLOW_REMOTE_SUPABASE || "") !== "1") {
      return {
        ok: false,
        reason: `Refusing: Supabase is ${sbHost}, not local. Use the local stack (npm run db:local:start, then the :local script), or set ALLOW_REMOTE_SUPABASE=1 if you really mean that project.`,
      };
    }
    if (!sbLocal) console.warn(`⚠ ALLOW_REMOTE_SUPABASE=1 — writing to ${sbHost}`);
  }
  return { ok: true, baseUrl: url.origin, host, appEnv };
}

export function assertSafeTestTargetOrExit(env = process.env) {
  const result = checkSafeTestTarget(env);
  if (!result.ok) {
    console.error(result.reason);
    process.exit(1);
  }
  return result;
}
