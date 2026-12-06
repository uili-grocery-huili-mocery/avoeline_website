/** P6 storage helpers (client-safe). */

const MB = 1024 * 1024;

/** plan_limits.storage_mb → bytes (null = unlimited). */
export function storageLimitBytes(storageMb: number | null | undefined): number | null {
  if (storageMb == null) return null;
  const n = Number(storageMb);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n * MB) : null;
}

/** Human size: 0 B, 512 KB, 1.2 MB, 5 GB. */
export function formatBytes(bytes: number): string {
  const b = Math.max(0, Number(bytes) || 0);
  if (b < 1024) return `${b} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = b / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  const rounded = v >= 10 || Number.isInteger(v) ? Math.round(v) : Math.round(v * 10) / 10;
  return `${rounded} ${units[i]}`;
}

/** 0–100 for a usage bar; null when unlimited. */
export function usagePercent(usedBytes: number, limitBytes: number | null): number | null {
  if (limitBytes == null) return null;
  if (limitBytes <= 0) return 100;
  return Math.min(100, Math.round((Math.max(0, usedBytes) / limitBytes) * 100));
}
