import "server-only";

const MAX_BYTES = 3_000_000;

/** Hosts the server may fetch images from: this site and our own Supabase storage. */
function allowedHosts(origin: string): Set<string> {
  const hosts = new Set<string>();
  for (const u of [origin, process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_URL]) {
    try {
      if (u) hosts.add(new URL(u).host);
    } catch {
      /* ignore */
    }
  }
  return hosts;
}

/**
 * Fetch an image whose URL came from organizer data (banner, gallery photo). Only our own
 * hosts, no redirects, PNG or JPEG, at most 3 MB and 4 seconds — so it cannot be used to
 * reach other or internal addresses. Anything else returns null and is left out.
 */
export async function fetchOwnImage(
  url: string | null | undefined,
  origin: string,
): Promise<{ bytes: Buffer; type: "image/png" | "image/jpeg" } | null> {
  const raw = String(url ?? "").trim();
  if (!raw) return null;
  let abs: URL;
  try {
    abs = new URL(raw, origin);
  } catch {
    return null;
  }
  if (abs.protocol !== "https:" && abs.protocol !== "http:") return null;
  if (!allowedHosts(origin).has(abs.host)) return null;
  try {
    const res = await fetch(abs, { signal: AbortSignal.timeout(4000), redirect: "error" });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") || "").split(";")[0].trim();
    if (type !== "image/png" && type !== "image/jpeg") return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.length > MAX_BYTES ? null : { bytes, type };
  } catch {
    return null;
  }
}
