import { v1 } from "@/src/features/mobileApi/server";
import { myCertificates } from "@/src/features/mobileApi/server";
import { requestOrigin } from "@/src/lib/appUrl";

export const runtime = "nodejs";

/** Certificates issued to this account, with share (verify) and PDF download links. */
export const GET = v1(
  async ({ req, bearer }) => ({ certificates: await myCertificates(bearer, requestOrigin(req)) }),
  { name: "me-certificates", limit: 60 },
);
