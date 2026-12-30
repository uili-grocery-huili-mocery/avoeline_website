"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { buttonClass, fieldClass } from "@/src/lib/ui";
import { clearDeskLists, deskKey, type DeskList, type DeskRow } from "@/src/lib/deskOffline";

const listeners = new Set<() => void>();
function subscribeStorage(cb: () => void): () => void {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
function notifyStorage(): void {
  for (const cb of listeners) cb();
}
function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * F8: save a read-only copy of the guest list on this device for the check-in desk, in
 * case the internet fails. Only name, short code, tier and whether they were checked in.
 * It is removed when the event ends or when you sign out.
 */
export function DeskOfflineList({
  eventId,
  title,
  rows,
  expiresAt,
}: {
  eventId: string;
  title: string;
  rows: DeskRow[];
  expiresAt: string;
}) {
  const key = deskKey(eventId);
  // Device storage is an external store: read it with useSyncExternalStore (no setState in
  // an effect, no hydration mismatch — the server sees nothing saved).
  const raw = useSyncExternalStore(
    subscribeStorage,
    () => readStorage(key),
    () => null,
  );
  const saved = useMemo<DeskList | null>(() => {
    try {
      return raw ? (JSON.parse(raw) as DeskList) : null;
    } catch {
      return null;
    }
  }, [raw]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    clearDeskLists({ expiredOnly: true });
    notifyStorage();
  }, []);

  const save = () => {
    const list: DeskList = { savedAt: new Date().toISOString(), expiresAt, title, rows };
    try {
      window.localStorage.setItem(key, JSON.stringify(list));
    } catch {
      /* storage full or blocked */
    }
    notifyStorage();
  };
  const remove = () => {
    window.localStorage.removeItem(key);
    setOpen(false);
    notifyStorage();
  };

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = saved?.rows ?? [];
    return needle
      ? list.filter((r) => r.n.toLowerCase().includes(needle) || r.c.toLowerCase().includes(needle))
      : list;
  }, [saved, q]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={buttonClass("secondary", "sm")} onClick={save}>
          {saved ? "Update list on this device" : "Save list on this device"}
        </button>
        {saved ? (
          <>
            <button
              type="button"
              className={buttonClass("ghost", "sm")}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? "Hide saved list" : "Show saved list"}
            </button>
            <button type="button" className={buttonClass("ghost", "sm")} onClick={remove}>
              Remove from this device
            </button>
          </>
        ) : null}
      </div>
      <p className="text-xs text-ink-soft">
        {saved
          ? `Saved ${new Date(saved.savedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} · ${saved.rows.length} people. Read-only; removed when the event ends or you sign out.`
          : "For the check-in desk if the internet fails: names, short codes and tiers only, kept until the event ends or you sign out."}
      </p>
      {open && saved ? (
        <div className="rounded-lg border border-line">
          <div className="border-b border-line p-3">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or AVO- code"
              aria-label="Search saved list"
              className={fieldClass}
            />
          </div>
          <ul className="max-h-80 divide-y divide-line overflow-y-auto text-sm">
            {shown.map((r) => (
              <li key={r.c || r.n} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0 truncate text-ink">{r.n}</span>
                <span className="flex shrink-0 items-center gap-3 text-xs text-ink-soft">
                  <span>{r.t}</span>
                  <span className="font-mono">{r.c}</span>
                  {r.in ? <span className="font-medium text-success">In</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
