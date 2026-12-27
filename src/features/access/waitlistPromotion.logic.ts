/**
 * What a waitlisted registration becomes when a seat opens (doc 30 §6 item 2).
 * Someone who still owes money must never jump straight to confirmed: they go to
 * awaiting payment, and approval (if the event uses it) follows the payment.
 */
export type WaitlistPromotionInput = {
  finalPrice: number | string | null | undefined;
  /** registrations.payment_status (DB values: free | pending | paid | failed). */
  paymentStatus: string | null | undefined;
  approvalRequired: boolean;
};

export type WaitlistPromotionStatus = "awaiting_payment" | "pending" | "confirmed";

export function owesPayment(input: Pick<WaitlistPromotionInput, "finalPrice" | "paymentStatus">) {
  const price = Number(input.finalPrice);
  if (!Number.isFinite(price) || price <= 0) return false;
  const status = String(input.paymentStatus ?? "")
    .trim()
    .toLowerCase();
  return status !== "paid" && status !== "completed" && status !== "free";
}

export function waitlistPromotionStatus(input: WaitlistPromotionInput): WaitlistPromotionStatus {
  if (owesPayment(input)) return "awaiting_payment";
  return input.approvalRequired ? "pending" : "confirmed";
}
