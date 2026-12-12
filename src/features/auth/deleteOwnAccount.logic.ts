/** Pure confirmation helpers for self-serve account deletion (unit-tested). */

export type DeleteOwnKind = "organizer" | "vendor" | "department" | "club";

export function confirmsEmail(expectedEmail: string, typed: string): boolean {
  const want = String(expectedEmail || "")
    .trim()
    .toLowerCase();
  const got = String(typed || "")
    .trim()
    .toLowerCase();
  return Boolean(want) && want === got;
}

/** Org/club name confirmation — exact trim match (same as admin deleteOrg). */
export function confirmsExactName(expectedName: string, typed: string): boolean {
  const want = String(expectedName || "").trim();
  const got = String(typed || "").trim();
  return Boolean(want) && want === got;
}

export function isBlockedOwner(user: {
  isOwner?: boolean | null;
  userType?: string | null;
  role?: string | null;
}): boolean {
  if (user.isOwner) return true;
  const t = String(user.userType || "").toLowerCase();
  const r = String(user.role || "").toLowerCase();
  return t === "platform_admin" || t === "admin" || r === "platform_admin";
}
