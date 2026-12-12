import { AuthService } from "@/src/features/auth/server";
import { mapSignInAuthError } from "@/src/features/auth";
import SignInClient from "./signinClient";
import { redirect } from "next/navigation";
import { CurrentUserData } from "@/src/services/models/user.type";
import { UserService } from "@/src/services/user.service";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { rateLimit } from "@/src/lib/rateLimit";
import { safeNextPath } from "@/src/lib/appUrl";
import { resolvePostAuthDestination } from "@/src/features/auth/server";

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Set by the middleware / setup pages when they bounce a signed-out visitor,
  // so signing in returns them to where they were going.
  const sp = await searchParams;
  const nextPath = safeNextPath(sp?.next);
  const okRaw = sp?.ok;
  const okFlag = Array.isArray(okRaw) ? okRaw[0] : okRaw;
  const successMessage =
    okFlag === "account_deleted"
      ? "Your account was deleted. You can create a new one anytime."
      : null;

  const handleEmailLogin = async (email: string, password: string, next?: string) => {
    "use server";

    // The client sends whatever ?next= is on the URL at submit time; it is
    // untrusted input, so re-validate it here. Falls back to the value bound
    // when this page rendered.
    const target = safeNextPath(next) ?? nextPath;
    const emailKey = String(email || "")
      .trim()
      .toLowerCase();
    const limited = rateLimit(`login:public:${emailKey || "unknown"}`, 8, 60);
    if (!limited.ok) {
      return {
        success: false,
        error: `Too many sign-in attempts. Try again in ${limited.retryAfterSec}s.`,
      };
    }

    try {
      await AuthService.loginWithEmail(email, password);
      const user: CurrentUserData | null = await AuthService.getCurrentUser();

      if (user === null) {
        return {
          success: false,
          error: "Signed in, but the session could not be read. Try again.",
        };
      }
      const full = await UserService.getUserById(user.userId);
      if (full.mustResetPassword) {
        redirect("/auth/change-password");
      }
      redirect(
        await resolvePostAuthDestination({
          userId: full.userId,
          userType: full.userType,
          role: full.role,
          presidentOfOrgIds: full.presidentOfOrgIds,
          next: target,
        }),
      );
    } catch (error) {
      if (isRedirectError(error)) {
        throw error;
      }

      return {
        success: false,
        error: mapSignInAuthError(error),
      };
    }
  };

  return (
    <SignInClient
      handleEmailLogin={handleEmailLogin}
      nextPath={nextPath ?? undefined}
      successMessage={successMessage}
    />
  );
}
