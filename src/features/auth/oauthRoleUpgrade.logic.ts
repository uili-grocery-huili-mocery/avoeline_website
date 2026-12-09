/**
 * Decide whether an OAuth callback should turn an existing attendee account into
 * an organizer/vendor. Self-serve signup is organizer/vendor only; attendee rows
 * appear either from the auth trigger default or from registering for an event.
 *
 * - Incomplete attendee (trigger default): upgrade on any signup signal
 *   (`?role=` on this round trip, or the signup intent cookie).
 * - Completed attendee (registered for events earlier): upgrade only when this
 *   OAuth round trip carries an explicit `?role=` from the signup page. Sign-in
 *   never sends a role, so plain sign-in keeps the attendee account as is.
 */
export function oauthRoleUpgrade(input: {
  currentType: string | null | undefined;
  setupComplete: boolean | null | undefined;
  onboardingStatus: string | null | undefined;
  queryRole: string | null | undefined;
  preferredRole: string | null | undefined;
}): "organizer" | "vendor" | null {
  const current = String(input.currentType || "").toLowerCase();
  if (current !== "attendee") return null;

  const asUpgrade = (r: string | null | undefined) => {
    const v = String(r || "").toLowerCase();
    return v === "organizer" || v === "vendor" ? v : null;
  };

  const complete =
    Boolean(input.setupComplete) ||
    String(input.onboardingStatus || "").toLowerCase() === "complete";

  if (!complete) return asUpgrade(input.preferredRole);
  return asUpgrade(input.queryRole);
}
