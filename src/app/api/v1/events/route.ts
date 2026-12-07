import { v1 } from "@/src/features/mobileApi/v1";
import { listWorkEvents } from "@/src/features/mobileApi/mobile.service";

export const runtime = "nodejs";

/** Events this user runs or staffs (drafts, cancelled and archived left out). */
export const GET = v1(async ({ user }) => ({ events: await listWorkEvents(user.userId) }), {
  name: "events",
  limit: 60,
});
