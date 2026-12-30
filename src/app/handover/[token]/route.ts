import { NextResponse, type NextRequest } from "next/server";
import { AuthService } from "@/src/features/auth/server";
import {
  buildHandoverZip,
  findHandoverPack,
  logHandoverDownload,
} from "@/src/features/events/server";
import { rateLimit } from "@/src/lib/rateLimit";

export const runtime = "nodejs";

/**
 * F10: download a handover pack. The link lasts 24 hours, works only for the owner of the
 * workspace while signed in, and every download is logged. The ZIP is built on request.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!rateLimit(`handover:dl:${token.slice(0, 12)}`, 10, 60).ok) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  const pack = await findHandoverPack(token);
  if (!pack)
    return NextResponse.json(
      { error: "This link has expired or does not exist." },
      { status: 404 },
    );
  const user = await AuthService.getCurrentUser();
  if (!user || user.userId !== pack.organizerId) {
    return NextResponse.json(
      { error: "Only the owner of this workspace can download it." },
      { status: 403 },
    );
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  await logHandoverDownload(pack.id, user.userId, ip);
  const { zip, filename } = await buildHandoverZip(pack);
  return new Response(Buffer.from(zip), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
