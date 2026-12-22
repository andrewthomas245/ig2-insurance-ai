import type { PolicySummary } from "../api/types";
import { formatMoney } from "./format";

export interface PolicyGuidance {
  fullyPaid: boolean;
  canPay: boolean;
  claimable: boolean;
  remainingToYear: number;
  remainingTotal: number;
  label: string;
  text: string;
}

export function getPolicyGuidance(policy: PolicySummary): PolicyGuidance {
  const fullyPaid = policy.totalPaid >= policy.totalPremium;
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
    text =
      "A claim has been submitted. The policy is closed to further payments and claims.";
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
