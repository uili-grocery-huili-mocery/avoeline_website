import type { NextConfig } from "next";
import withBundleAnalyzer from "@next/bundle-analyzer";

/**
 * Content-Security-Policy (ENGINEERING_RULES S14) — enforced (Phase 10).
 * Keep unsafe-inline/eval until Next script nonces are wired; still blocks
 * object embeds and foreign frames.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com https://challenges.cloudflare.com https://apis.google.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co https://*.googleusercontent.com https://ssl.gstatic.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://vitals.vercel-insights.com https://challenges.cloudflare.com https://www.googleapis.com https://accounts.google.com",
  "frame-src 'self' https://www.google.com https://maps.google.com https://www.openstreetmap.org https://challenges.cloudflare.com https://docs.google.com https://drive.google.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

/**
 * Supabase Storage host for next/image, from the project URL baked in at build time
 * (Docker build arg / .env). It used to be a hard-coded project ref, so moving the
 * project (Seoul → Sydney, Dec 2026) silently broke optimized images.
 */
function supabaseImagePattern(): {
  protocol: "http" | "https";
  hostname: string;
  port?: string;
  pathname: string;
} {
  const pathname = "/storage/v1/object/public/**";
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
    if (url.hostname) {
      return {
        protocol: url.protocol === "http:" ? "http" : "https",
        hostname: url.hostname,
        ...(url.port ? { port: url.port } : {}),
        pathname,
      };
    }
  } catch {
    // not set or not a URL — fall through
  }
  return { protocol: "https", hostname: "yeeamedashfyurzoguqs.supabase.co", pathname };
}

const nextConfig: NextConfig = {
  // Noto fonts for certificate text the PDF standard fonts cannot draw (Urdu etc.),
  // read by path in textRaster.server.ts — not traced automatically.
  outputFileTracingIncludes: {
    "/**": ["./assets/fonts/**/*"],
  },
  // Strip console.* from the production bundle (keep errors/warnings for observability).
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },
  // Tree-shake large barrel-style icon/chart packages so only what's actually
  // used gets bundled instead of the whole library.
  experimental: {
    optimizePackageImports: ["recharts", "react-icons", "lucide-react"],
    // Server actions receive uploaded files; default body limit is 1MB, too small
    // for images and short video clips uploaded via uploadMedia.
    serverActions: {
      bodySizeLimit: "50mb",
    },
    // Requests pass through proxy.ts (Next 16 middleware), whose client body buffer
    // defaults to 10MB — SEPARATE from serverActions.bodySizeLimit above. Without this,
    // uploads >10MB get truncated and the server-action multipart parser throws
    // "Unexpected end of form" (500) before uploadMedia() ever runs. Keep in step with
    // bodySizeLimit. (Formerly experimental.middlewareClientMaxBodySize, renamed in Next 16.)
    proxyClientMaxBodySize: "50mb",
  },
  images: {
    remotePatterns: [
      supabaseImagePattern(),
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
  },
  async redirects() {
    // /pricing was a 404 (doc 30 §9.4); the price page lives at /plans.
    return [{ source: "/pricing", destination: "/plans", statusCode: 301 }];
  },
  async headers() {
    const securityHeaders = [
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
    ];

    const appNoIndexPrefixes = [
      "/organizer/:path*",
      "/vendor/:path*",
      "/attendee/:path*",
      "/admin/:path*",
      "/department/:path*",
      "/clubs/:path*",
      "/auth/:path*",
    ];

    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      ...appNoIndexPrefixes.map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
    ];
  },
};

export default withBundleAnalyzer({ enabled: process.env.ANALYZE === "true" })(nextConfig);
