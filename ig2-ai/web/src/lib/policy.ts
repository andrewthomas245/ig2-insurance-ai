import type { ClaimDto, PolicySummary } from "../api/types";
import { formatDate, formatMoney, titleCase } from "./format";

export interface PolicyGuidance {
  fullyPaid: boolean;
  canPay: boolean;
  claimable: boolean;
  remainingToYear: number;
  remainingTotal: number;
  label: string;
  text: string;
  why: string;
}

export function getPolicyGuidance(
  policy: PolicySummary,
  claim?: ClaimDto
): PolicyGuidance {
  const fullyPaid = policy.totalPaid >= policy.totalPremium;
  const yearlyPaid = policy.totalPaid >= policy.annualPremium;
  const canPay = policy.status !== "CLAIMED" && !fullyPaid;
  const claimable = policy.status === "ACTIVE" && policy.totalPaid >= policy.annualPremium;
  const remainingToYear = Math.max(policy.annualPremium - policy.totalPaid, 0);
  const remainingTotal = Math.max(policy.totalPremium - policy.totalPaid, 0);
  const frequency = titleCase(policy.paymentFrequency);
  const isAnnual = policy.paymentFrequency === "ANNUAL";

  let label = "Next step";
  let text: string;
  let why: string;

  if (policy.status === "PENDING") {
    if (remainingToYear > 0) {
      text = `Pay ${formatMoney(remainingToYear)} more toward the yearly premium to activate this policy.`;
      why = isAnnual
        ? `This is an Annual plan: its single installment equals the full yearly premium of ${formatMoney(policy.annualPremium)}, so recording that installment makes the policy Active immediately.`
        : `This is a ${frequency} plan, so the first installment (${formatMoney(policy.installmentPremium)}) only covers part of the yearly premium (${formatMoney(policy.annualPremium)}). A policy starts Pending and becomes Active automatically once recorded payments reach the yearly premium. An admin can also activate it manually, which sets cover dates without recording a payment.`;
    } else {
      text = "Waiting for the policy to be activated.";
      why =
        "The yearly premium is paid in full, but the policy is still Pending; an admin can activate it manually, which sets cover dates without recording a payment.";
    }
  } else if (policy.status === "ACTIVE" && !claimable) {
    text = `The policy is Active. Pay ${formatMoney(remainingToYear)} more toward the yearly premium before submitting a claim.`;
    why = `Cover is Active, but recorded payments total ${formatMoney(policy.totalPaid)} against the ${formatMoney(policy.annualPremium)} yearly premium. This can happen when an admin activates a Pending policy manually: activation sets cover dates and makes the policy Active, but it does not record a payment. Claims unlock once the yearly premium is paid in full.`;
  } else if (policy.status === "ACTIVE" && claimable && !fullyPaid) {
    label = "Claim status";
    text = `This policy is claimable now for Permanently Disabled and Death claims. Pay ${formatMoney(remainingTotal)} more to reach the total premium and unlock Maturity claims.`;
    why = isAnnual
      ? `This is an Annual plan: the first installment is the full yearly premium of ${formatMoney(policy.annualPremium)}, so the policy became Active immediately when that payment was recorded. The remaining ${formatMoney(remainingTotal)} is future premium, not unpaid premium required for cover. Death and Permanently Disabled claims are available now; Maturity requires the total premium to be paid in full.`
      : `The policy became Active because recorded payments reached the yearly premium of ${formatMoney(policy.annualPremium)}. The remaining ${formatMoney(remainingTotal)} is future premium, not unpaid premium required for cover. Death and Permanently Disabled claims are available now; Maturity requires the total premium to be paid in full.`;
  } else if (policy.status === "ACTIVE") {
    label = "Claim status";
    text =
      "Total premium paid in full. This policy is claimable now for Maturity, Permanently Disabled and Death claims.";
    why = isAnnual
      ? `This is an Annual plan: the first installment is the full yearly premium, so the policy became Active immediately. Recorded payments have also reached the total premium of ${formatMoney(policy.totalPremium)}, so Maturity, Permanently Disabled and Death claims are available.`
      : `Recorded payments reached the full yearly premium and the total premium of ${formatMoney(policy.totalPremium)}, so the policy is Active and Maturity, Permanently Disabled and Death claims are all available.`;
  } else {
    label = "Policy closed";
    text = "This policy is Claimed. It is closed to further payments and claims.";
    if (claim) {
      const requirement =
        claim.reason === "Maturity"
          ? `the total premium was paid in full (${formatMoney(policy.totalPaid)} of ${formatMoney(policy.totalPremium)})`
          : `the yearly premium was paid in full (${formatMoney(policy.totalPaid)} paid of ${formatMoney(policy.totalPremium)} total)`;
      why = `A ${claim.reason} claim was submitted on ${formatDate(claim.submittedAt)} because the policy was Active and ${requirement}. Submitting a claim closes the policy to further payments and claims.`;
    } else if (fullyPaid) {
      why = `A claim was submitted because the policy was Active and the yearly and total premiums were paid in full (${formatMoney(policy.totalPaid)} of ${formatMoney(policy.totalPremium)}). Submitting a claim closes the policy to further payments and claims.`;
    } else if (yearlyPaid) {
      why = `A claim was submitted because the policy was Active and the yearly premium was paid in full (${formatMoney(policy.totalPaid)} paid of ${formatMoney(policy.totalPremium)} total). Submitting a claim closes the policy to further payments and claims.`;
    } else {
      why = "A claim was submitted, and submitting a claim closes the policy to further payments and claims.";
    }
  }

  return {
    fullyPaid,
    canPay,
    claimable,
    remainingToYear,
    remainingTotal,
    label,
    text,
    why
  };
}
