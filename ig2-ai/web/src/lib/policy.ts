import type { ClaimDto, PolicySummary } from "../api/types";
import { formatDate, formatMoney } from "./format";

export interface PolicyGuidance {
  fullyPaid: boolean;
  canPay: boolean;
  claimable: boolean;
  remainingToYear: number;
  remainingTotal: number;
  label: string;
  text: string;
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

  let label = "Next step";
  let text: string;
  if (policy.status === "PENDING") {
    text =
      remainingToYear > 0
        ? `Pay ${formatMoney(remainingToYear)} more toward the yearly premium to activate this policy.`
        : "Waiting for the policy to be activated.";
  } else if (policy.status === "ACTIVE" && !claimable) {
    text = `The policy is Active. Pay ${formatMoney(remainingToYear)} more toward the yearly premium before submitting a claim.`;
  } else if (policy.status === "ACTIVE" && claimable && !fullyPaid) {
    label = "Claim status";
    text = `This policy is claimable now for Permanently Disabled and Death claims. Pay ${formatMoney(remainingTotal)} more to reach the total premium and unlock Maturity claims.`;
  } else if (policy.status === "ACTIVE") {
    label = "Claim status";
    text =
      "Total premium paid in full. This policy is claimable now for Maturity, Permanently Disabled and Death claims.";
  } else {
    label = "Policy closed";
    if (claim) {
      const requirement =
        claim.reason === "Maturity"
          ? `the total premium was paid in full (${formatMoney(policy.totalPaid)} of ${formatMoney(policy.totalPremium)})`
          : `the yearly premium was paid in full (${formatMoney(policy.totalPaid)} paid of ${formatMoney(policy.totalPremium)} total)`;
      text = `A ${claim.reason} claim was submitted on ${formatDate(claim.submittedAt)} because ${requirement}. The policy is closed to further payments and claims.`;
    } else if (fullyPaid) {
      text = `A claim was submitted after the payment requirements were met: the yearly and total premiums were paid in full (${formatMoney(policy.totalPaid)} of ${formatMoney(policy.totalPremium)}). The policy is closed to further payments and claims.`;
    } else if (yearlyPaid) {
      text = `A claim was submitted after the yearly premium was paid in full (${formatMoney(policy.totalPaid)} paid of ${formatMoney(policy.totalPremium)} total). The policy is closed to further payments and claims.`;
    } else {
      text = "A claim has been submitted. The policy is closed to further payments and claims.";
    }
  }

  return {
    fullyPaid,
    canPay,
    claimable,
    remainingToYear,
    remainingTotal,
    label,
    text
  };
}
