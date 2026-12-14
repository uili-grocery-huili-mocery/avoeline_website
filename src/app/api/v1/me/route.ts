import { v1, ApiError, readJson } from "@/src/features/mobileApi/server";
import { deleteAttendeeAccount } from "@/src/features/auth/server";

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

/**
 * Delete this attendee account. Body: `{ "confirm": "<account email>" }`.
 * Past registrations, certificates and payments stay with the organizers' events
 * (detached from the account); the profile and login are deleted. Organizer/vendor
 * accounts → 403 WEB_ONLY (delete on the website). After 200, sign out locally.
 */
export const DELETE = v1(
  async ({ req, bearer }) => {
    const body = await readJson<{ confirm?: unknown }>(req);
    const result = await deleteAttendeeAccount({
      userId: bearer.userId,
      email: bearer.email,
      confirm: String(body.confirm ?? ""),
    });
    if (!result.ok) throw new ApiError(result.status, result.code, result.message);
    return { deleted: true };
  },
  { name: "me-delete", limit: 5 },
);
