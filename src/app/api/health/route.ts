import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness for the container health check (deploy/docker-compose.prod.yml) and uptime
 * monitors. Deliberately touches nothing external: a Supabase hiccup must not make Docker
 * restart a healthy app. Returns no version, env or host details.
 */
export function GET() {
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
