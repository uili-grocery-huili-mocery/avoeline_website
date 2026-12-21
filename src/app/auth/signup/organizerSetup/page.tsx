import { AuthService } from "@/src/features/auth/server";
import type { OrganizerSetupProfileData } from "@/src/features/auth";
import { redirect } from "next/navigation";
import OrganizerSetupClient from "./OrganizerSetupClient";
import { listPlansForAudience } from "@/src/features/onboarding/server";
import { getPlatformBillingSettings } from "@/src/features/billing/server";
import { selectFreePlanAction, submitPaidPlanAction } from "@/src/features/onboarding/actions";
import { getUserOnboarding } from "@/src/features/onboarding/server";
import { logger } from "@/src/lib/logger";
import { ConsentFlushClient } from "@/src/features/website/ui";
import { readSignupIntent } from "@/src/features/auth/server";
import {
  getModulesPageData,
  listEventTypeOptions,
  saveOrganizerEventTypes,
  userTenant,
} from "@/src/features/modules/server";
import { orderModulesAction } from "@/src/features/modules/actions";

export default async function SignUpOrganizerPage() {
  const user = await AuthService.getCurrentUser();
  if (!user) {
    redirect("/auth/signin?next=/auth/signup/organizerSetup");
  }
  const userType = String(user.userType).toLowerCase();
  if (userType !== "organizer") {
    if (userType === "vendor") redirect("/auth/signup/vendorSetup");
    const { UserService, landingPathFor } = await import("@/src/services/user.service");
    redirect(landingPathFor(await UserService.getUserById(user.userId)));
  }

  const onboarding = await getUserOnboarding(user.userId);
  if (onboarding?.onboarding_status === "awaiting_payment") {
    redirect("/auth/signup/awaiting-approval");
  }
  if (onboarding?.onboarding_status === "complete" && onboarding.setup_complete) {
    const { TABLES } = await import("@/data/collections");
    const { supabaseAdmin } = await import("@/data/supabase");
    const { data: org } = await supabaseAdmin
      .from(TABLES.ORGANIZER_PROFILES)
      .select("review_status")
      .eq("user_id", user.userId)
      .maybeSingle();
    if (String(org?.review_status || "approved").toLowerCase() !== "approved") {
      redirect("/auth/signup/awaiting-approval");
    }
    redirect(`/organizer/${user.userId}/dashboard`);
  }

  const { verified: initialVerified } = await AuthService.getEmailVerificationStatus();
  const tenant = userTenant(user.userId, "organizer");
  const [plans, billing, signupIntent, eventTypes, monthCards, yearCards] = await Promise.all([
    listPlansForAudience("organizer"),
    getPlatformBillingSettings(),
    readSignupIntent(),
    listEventTypeOptions(),
    getModulesPageData({ tenant, period: "month" }),
    getModulesPageData({ tenant, period: "year" }),
  ]);
  const initialPlanKey =
    signupIntent?.plan && plans.some((p) => p.key === signupIntent.plan)
      ? signupIntent.plan
      : undefined;
  const billingPeriod = signupIntent?.billing === "year" ? "year" : "month";

  const handleCheckVerification = async () => {
    "use server";
    try {
      return await AuthService.getEmailVerificationStatus();
    } catch (error) {
      logger.error("[organizerSetup] verification check failed", {
        err: error instanceof Error ? error.message : "unknown",
      });
      return { verified: false };
    }
  };

  const handleResendVerification = async () => {
    "use server";
    try {
      return await AuthService.resendVerificationEmail();
    } catch (error) {
      logger.error("[organizerSetup] resend verification failed", {
        err: error instanceof Error ? error.message : "unknown",
      });
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to send the email.",
      };
    }
  };

  const handleSaveProfile = async (data: OrganizerSetupProfileData) => {
    "use server";
    try {
      const status = await AuthService.getEmailVerificationStatus();
      if (!status.verified) {
        return { success: false, error: "Verify your email before saving your profile." };
      }
      await AuthService.completeOrganizerSetup(data);
      return { success: true };
    } catch (error) {
      logger.error("[organizerSetup] save profile failed", {
        err: error instanceof Error ? error.message : "unknown",
      });
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to save organizer profile.",
      };
    }
  };

  const handleSaveEventTypes = async (typeIds: string[]) => {
    "use server";
    const current = await AuthService.getCurrentUser();
    if (!current?.userId) return { success: false, error: "Please sign in again." };
    const ids = Array.isArray(typeIds) ? typeIds.map(String).slice(0, 20) : [];
    const saved = await saveOrganizerEventTypes(current.userId, ids);
    return saved ? { success: true } : { success: false, error: "Could not save. Try again." };
  };

  const handleSelectFree = async (planKey: string) => {
    "use server";
    return selectFreePlanAction("organizer", planKey);
  };

  const handleSubmitPaid = async (planKey: string, formData: FormData) => {
    "use server";
    return submitPaidPlanAction("organizer", planKey, formData);
  };

  const handleOrderModules = async (formData: FormData) => {
    "use server";
    const status = await AuthService.getEmailVerificationStatus();
    if (!status.verified) return { success: false, error: "Verify your email first." };
    formData.set("tenant", "user");
    return orderModulesAction(formData);
  };

  return (
    <>
      <ConsentFlushClient email={user.email || ""} userId={user.userId} role="organizer" />
      <OrganizerSetupClient
        email={user.email || ""}
        initialVerified={initialVerified}
        plans={plans}
        billing={billing}
        onCheckVerification={handleCheckVerification}
        onResendVerification={handleResendVerification}
        onSaveProfile={handleSaveProfile}
        onSelectFreePlan={handleSelectFree}
        onSubmitPaidPlan={handleSubmitPaid}
        initialPlanKey={initialPlanKey}
        billingPeriod={billingPeriod}
        moduleCards={{ month: monthCards.cards, year: yearCards.cards }}
        onOrderModules={handleOrderModules}
        eventTypes={eventTypes}
        onSaveEventTypes={handleSaveEventTypes}
      />
    </>
  );
}
