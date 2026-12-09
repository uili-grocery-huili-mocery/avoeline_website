import { NextResponse } from "next/server";
import { AuthService } from "@/src/features/auth/server";
import { landingPathFor } from "@/src/services/user.service";

/**
 * Who is signed in, for chrome on static/cached public pages (the marketing header).
 * Returns only a display name and the user's own landing path; never cached.
 */
export async function GET() {
  const user = await AuthService.getCurrentUser();
  const body = user
    ? {
        signedIn: true as const,
        name: user.name || user.email.split("@")[0] || "Account",
        href: landingPathFor(user),
      }
    : { signedIn: false as const };
  return NextResponse.json(body, { headers: { "cache-control": "private, no-store" } });
}
