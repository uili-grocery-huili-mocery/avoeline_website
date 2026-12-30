/**
 * F8: the read-only desk list saved on this device for when the internet fails.
 * Removed when the event ends (expiry) or the person signs out (clearDeskLists).
 */
export const DESK_PREFIX = "avoeline:desk:";

export type DeskRow = { n: string; c: string; t: string; in: boolean };
export type DeskList = { savedAt: string; expiresAt: string; title: string; rows: DeskRow[] };

export function deskKey(eventId: string): string {
  return `${DESK_PREFIX}${eventId}`;
}

/** Remove every saved desk list (sign-out), or only expired ones. Safe on the server. */
export function clearDeskLists(opts: { expiredOnly?: boolean; now?: number } = {}): void {
  if (typeof window === "undefined") return;
  try {
    const now = opts.now ?? Date.now();
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const key = window.localStorage.key(i);
      if (!key?.startsWith(DESK_PREFIX)) continue;
      if (!opts.expiredOnly) {
        window.localStorage.removeItem(key);
        continue;
      }
      const raw = window.localStorage.getItem(key);
      const exp = raw ? Date.parse((JSON.parse(raw) as DeskList).expiresAt) : 0;
      if (!exp || exp <= now) window.localStorage.removeItem(key);
    }
  } catch {
    /* storage unavailable or corrupt: nothing to keep */
  }
}
