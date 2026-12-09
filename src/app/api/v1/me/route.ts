import { v1 } from "@/src/features/mobileApi/server";

export const runtime = "nodejs";

/** Who is signed in, and which parts of the app they get (organizer tools vs tickets). */
export const GET = v1(
  async ({ user }) => ({
    userId: user.userId,
    name: user.name,
    email: user.email,
    userType: String(user.userType || "").toLowerCase(),
    role: user.role ?? null,
  }),
  { name: "me" },
);
