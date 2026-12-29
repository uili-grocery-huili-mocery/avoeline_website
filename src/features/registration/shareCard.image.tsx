import "server-only";

import { ImageResponse } from "next/og";
import tokens from "@/src/styles/theme.tokens.json";
import { SHARE_CARD_SIZES, type ShareCardFormat } from "@/src/lib/shareCard.logic";

/** Theme colours (src/styles/theme.tokens.json); the picture has no CSS variables. */
const C = {
  paper: tokens.product.light.paper,
  ink: tokens.product.light.ink,
  soft: tokens.product.light["ink-soft"],
  panel: tokens.product.light["panel-bg"],
  panelFg: tokens.product.light["panel-fg"],
  brand: tokens.palette.brand["600"],
};

const BANNER_MAX_BYTES = 3_000_000;

/** Hosts the server may fetch a banner from: this site and our own Supabase storage. */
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
 * Fetch the event banner as a data URL for the picture. Only PNG and JPEG (what the
 * renderer draws), at most 3 MB and 4 seconds; anything else is simply left out.
 * The URL is organizer data, so only our own hosts are fetched and redirects are
 * refused (no requests to other or internal addresses).
 */
export async function bannerDataUrl(
  url: string | null | undefined,
  origin: string,
): Promise<string | null> {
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
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > BANNER_MAX_BYTES) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export type ShareCardInput = {
  format: ShareCardFormat;
  headline: string;
  eventTitle: string;
  dateLabel: string;
  place: string;
  subline?: string;
  banner: string | null;
  showMark: boolean;
};

/** Draw the picture on request. Never stored: callers send it with no-store. */
export function renderShareCard(input: ShareCardInput): ImageResponse {
  const { width, height } = SHARE_CARD_SIZES[input.format];
  const story = input.format === "story";
  const bannerHeight = story ? 760 : 470;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        backgroundColor: C.paper,
        color: C.ink,
        fontFamily: "sans-serif",
      }}
    >
      {input.banner ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={input.banner}
          width={width}
          height={bannerHeight}
          style={{ width, height: bannerHeight, objectFit: "cover" }}
          alt=""
        />
      ) : (
        <div style={{ display: "flex", width, height: bannerHeight, backgroundColor: C.panel }} />
      )}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          padding: story ? "80px 80px" : "56px 72px",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{ display: "flex", fontSize: story ? 52 : 40, fontWeight: 700, color: C.brand }}
          >
            {input.headline}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 20,
              fontSize: story ? 84 : 64,
              fontWeight: 800,
              lineHeight: 1.1,
            }}
          >
            {input.eventTitle}
          </div>
          {input.subline ? (
            <div
              style={{ display: "flex", marginTop: 16, fontSize: story ? 40 : 32, color: C.soft }}
            >
              {input.subline}
            </div>
          ) : null}
          <div style={{ display: "flex", marginTop: 28, fontSize: story ? 44 : 34, color: C.soft }}>
            {[input.dateLabel, input.place].filter(Boolean).join(" · ")}
          </div>
        </div>
        {input.showMark ? (
          <div style={{ display: "flex", fontSize: 26, color: C.soft }}>Made with Avoeline</div>
        ) : (
          <div style={{ display: "flex" }} />
        )}
      </div>
    </div>,
    { width, height, headers: { "cache-control": "no-store" } },
  );
}
