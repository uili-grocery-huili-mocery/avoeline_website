/**
 * Decide whether `npm audit --json` output passes the nightly gate. Pure.
 *
 * Fails on any high/critical advisory unless it is in the allowlist, still within its
 * review-by date, and no normal (in-range) fix has appeared for its package.
 */

const GATED = new Set(["high", "critical"]);

/** GHSA id from an advisory URL (https://github.com/advisories/GHSA-…). */
export function advisoryId(url) {
  const last =
    String(url || "")
      .split("/")
      .pop() || "";
  return /^GHSA-[a-z0-9-]+$/i.test(last) ? last : String(url || "");
}

/** Every high/critical advisory in the report, once each. */
export function gatedAdvisories(report) {
  const out = new Map();
  for (const pkg of Object.values(report?.vulnerabilities || {})) {
    for (const via of pkg.via || []) {
      if (typeof via !== "object" || !GATED.has(via.severity)) continue;
      const id = advisoryId(via.url);
      if (!out.has(id)) {
        out.set(id, {
          id,
          package: via.dependency || via.name || pkg.name,
          severity: via.severity,
          title: via.title || "",
        });
      }
    }
  }
  return [...out.values()];
}

/**
 * @returns {{ ok: boolean, problems: string[], accepted: string[] }}
 */
export function auditGate(report, allowlist, today = new Date().toISOString().slice(0, 10)) {
  const listed = new Map((allowlist?.accepted || []).map((a) => [a.id, a]));
  const problems = [];
  const accepted = [];
  for (const adv of gatedAdvisories(report)) {
    const entry = listed.get(adv.id);
    if (!entry) {
      problems.push(`${adv.severity} ${adv.id} in ${adv.package}: ${adv.title} (not accepted)`);
      continue;
    }
    if (!entry.reviewBy || entry.reviewBy < today) {
      problems.push(
        `${adv.id} in ${adv.package}: accepted until ${entry.reviewBy || "?"}, review it again`,
      );
      continue;
    }
    if (report?.vulnerabilities?.[adv.package]?.fixAvailable === true) {
      problems.push(`${adv.id} in ${adv.package}: a fix is now available, run npm audit fix`);
      continue;
    }
    accepted.push(`${adv.id} (${adv.package}, until ${entry.reviewBy})`);
  }
  return { ok: problems.length === 0, problems, accepted };
}
