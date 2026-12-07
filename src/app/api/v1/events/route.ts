import { v1 } from "@/src/features/mobileApi/server";
import { listWorkEvents } from "@/src/features/mobileApi/server";

export const runtime = "nodejs";

/** Events this user runs or staffs (drafts, cancelled and archived left out). */
export const GET = v1(async ({ user }) => ({ events: await listWorkEvents(user.userId) }), {
  name: "events",
  limit: 60,
});
