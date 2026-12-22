import type { ReactNode } from "react";
import type { PaymentDto, PolicySummary } from "../api/types";
import { formatMoney, titleCase } from "./format";

export interface NoticeContent {
  title: string;
  body: ReactNode;
}

export function policyIssuedNotice(policy: PolicySummary): NoticeContent {
  const claimable = policy.status === "ACTIVE" && policy.totalPaid >= policy.annualPremium;

  return {
    title: "Policy issued",
    body: (
      <>
        <p>
          Policy {policy.policyNumber} has been issued with status {titleCase(policy.status)}. The
          first installment has been recorded.
        </p>
        {claimable ? (
          <p>This policy is claimable now.</p>
        ) : policy.status === "ACTIVE" ? (
          <p>
            The yearly premium has not yet been paid in full. The policy becomes claimable once
            the yearly premium is paid in full.
          </p>
        ) : (
          <p>
            The policy becomes Active when the yearly premium is paid in full. It is claimable
            once it is Active and the yearly premium is paid in full.
          </p>
        )}
      </>
    )
  };
}

export function notClaimableNotice(): NoticeContent {
  return {
    title: "Policy not claimable yet",
    body: (
      <>
        <p>This policy is Active, but the yearly premium is not yet paid in full.</p>
        <p>The policy becomes claimable once the yearly premium is paid in full.</p>
      </>
    )
  };
}

export function paymentRecordedNotice(
  policy: PolicySummary,
  payment: PaymentDto
): NoticeContent {
  const paidAfter = policy.totalPaid + payment.amount;
  const remainingAfter = Math.max(policy.totalPremium - paidAfter, 0);
  const yearlyPaid = paidAfter >= policy.annualPremium;
  const fullyPaidAfter = paidAfter >= policy.totalPremium;
  const activated = policy.status === "PENDING" && yearlyPaid;
  const title = activated
    ? "Policy active"
    : fullyPaidAfter
      ? "Premium paid in full"
      : "Payment recorded";

  return {
    title,
    body: (
      <>
        <p>
          {formatMoney(payment.amount)} was recorded by {payment.method} (reference{" "}
          {payment.reference}).
        </p>
        <p>
          Total paid: {formatMoney(paidAfter)} of {formatMoney(policy.totalPremium)}. Remaining:{" "}
          {formatMoney(remainingAfter)}.
        </p>
        {activated && (
          <p>
            The yearly premium is paid in full. The policy is now Active and cover dates have
            been set.
          </p>
        )}
        {yearlyPaid ? (
          <>
            <p>This policy is claimable now.</p>
            {fullyPaidAfter ? (
              <p className="modal-note">
                Maturity, Permanently Disabled and Death claims are available.
              </p>
            ) : (
              <p className="modal-note">
                Maturity claims require the total premium to be paid in full. Permanently
                Disabled and Death claims are available now.
              </p>
            )}
          </>
        ) : (
          <p>
            The yearly premium is not yet paid in full. The policy is not claimable yet.
          </p>
        )}
      </>
    )
  };
}
