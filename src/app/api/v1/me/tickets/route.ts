import { v1 } from "@/src/features/mobileApi/v1";
import { myTickets } from "@/src/features/mobileApi/mobile.service";

export const runtime = "nodejs";

/** The attendee's tickets with a signed QR token per ticket (rendered by the app). */
export const GET = v1(async ({ bearer }) => ({ tickets: await myTickets(bearer) }), {
  name: "me-tickets",
  limit: 60,
});
