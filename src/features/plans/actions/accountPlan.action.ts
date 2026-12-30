"use server";

import { revalidatePath } from "next/cache";
import { AuthService } from "@/src/features/auth/server";
import { fail, ok } from "@/src/lib/action";
import { finishForm } from "@/src/lib/formRedirect";
import { rateLimit } from "@/src/lib/rateLimit";
import { requestPlanRenewal } from "../accountPlan.service";
import { storePaymentScreenshot } from "../paymentScreenshot.server";

/** Renew or change the signed-in account's own plan (bank transfer + screenshot). */
export async function renewAccountPlanAction(formData: FormData): Promise<void> {
  const user = await AuthService.getCurrentUser();
  const audience =
    user?.userType === "organizer" ? "organizer" : user?.userType === "vendor" ? "vendor" : null;
  if (!user || !audience) {
    return finishForm(formData, "/auth/login", fail("Please sign in to your account."));
  }
  // The page this form lives on, decided here from the account (never taken from the form).
  const back = `/${audience}/${user.userId}/plan`;
  formData.set("returnTo", back);
  const limited = rateLimit(`plan-renewal:${user.userId}`, 5, 600);
  if (!limited.ok) return finishForm(formData, back, fail("Too many attempts. Try again shortly."));
  const planKey = String(formData.get("planKey") ?? "").trim();
  const period = String(formData.get("period") ?? "") === "year" ? "year" : "month";
  const stored = await storePaymentScreenshot(
    formData.get("screenshot"),
    user.userId,
    "subscription",
  );
  if ("error" in stored) return finishForm(formData, back, fail(stored.error));
  if (!stored.path) return finishForm(formData, back, fail("Upload the payment screenshot."));
  const r = await requestPlanRenewal({
    userId: user.userId,
    audience,
    planKey,
    period,
    screenshotPath: stored.path,
  });
  revalidatePath(back);
  return finishForm(formData, back, r.ok ? ok() : fail(r.error), r.ok ? r.message : undefined);
}
