import { TAB_PERMISSION } from "@/src/lib/permissions";

/** What the viewer may do on one event's console (owner, staff with pages, or neither). */
export type StaffEventGrant = {
  isOwner: boolean;
  isStaff: boolean;
  pages: Set<string>;
  /** null = every track */
  trackIds: string[] | null;
};

/**
 * Tab visibility for a grant. Owners see everything; staff see the tabs their pages
 * cover. A non-staff viewer is never let into the console (proxy + page guards), so the
 * "true" for non-staff only matters for owners' own views.
 */
export function tabAllowedByGrant(grant: StaffEventGrant, tabValue: string): boolean {
  if (grant.isOwner) return true;
  if (!grant.isStaff) return true;
  const required = TAB_PERMISSION[tabValue];
  if (!required) return true;
  return grant.pages.has(required);
}

/** Check-in desk: the `check_in` permission or full Attendees access. Non-staff: no. */
export function grantAllowsCheckIn(grant: StaffEventGrant): boolean {
  if (grant.isOwner) return true;
  if (!grant.isStaff) return false;
  return grant.pages.has("check_in") || tabAllowedByGrant(grant, "attendees");
}
