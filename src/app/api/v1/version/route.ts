import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Public. The app calls this on start: below `minAppVersion` it asks the user to
 * update instead of failing on a changed endpoint.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    data: {
      api: "v1",
      minAppVersion: process.env.MOBILE_MIN_APP_VERSION?.trim() || "1.0.0",
    },
  });
}
