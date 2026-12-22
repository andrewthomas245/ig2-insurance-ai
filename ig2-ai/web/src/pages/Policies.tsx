import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { ClaimDto, PaymentDto, PaymentMethod, PolicySummary } from "../api/types";
import Modal from "../components/Modal";
import { errorMessage, formatDate, formatMoney, titleCase } from "../lib/format";

interface ModalContent {
  title: string;
  body: ReactNode;
}

export default function Policies() {
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<ModalContent | null>(null);
  const policies = useQuery({ queryKey: ["policies"], queryFn: api.policies });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["policies"] });
    void queryClient.invalidateQueries({ queryKey: ["quotes"] });
  }

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>Policies</h1>
          <p className="muted">
            A policy starts Pending. Pay the yearly premium in full and it becomes Active
            automatically; an annual first installment activates it immediately. Once Active and
            the yearly premium is paid in full, you can submit a claim.
          </p>
        </div>
        <Link className="btn btn-ghost" to="/quotes">
          View quotes
        </Link>
      </div>

      {policies.error && <div className="alert alert-error">{errorMessage(policies.error)}</div>}
      {policies.isLoading && <p className="muted">Loading policies…</p>}

      {policies.data && policies.data.length === 0 && (
        <div className="card empty">
          <h3>No policies yet</h3>
          <p className="muted">Confirm a draft quote to issue your first policy.</p>
          <Link className="btn btn-primary" to="/quotes">
            Go to quotes
          </Link>
        </div>
      )}

      <div className="policy-list">
        {policies.data?.map((policy) => (
          <PolicyCard
            key={policy.id}
            policy={policy}
            onChanged={refresh}
            onNotify={setModal}
          />
        ))}
      </div>

      {modal && (
        <Modal open title={modal.title} onClose={() => setModal(null)}>
          {modal.body}
        </Modal>
      )}
    </div>
  );
}

function PolicyCard({
  policy,
  onChanged,
  onNotify
}: {
  policy: PolicySummary;
  onChanged: () => void;
  onNotify: (content: ModalContent) => void;
}) {
  const [action, setAction] = useState<"pay" | "claim" | null>(null);
  const fullyPaid = policy.totalPaid >= policy.totalPremium;
  const canPay = policy.status !== "CLAIMED" && !fullyPaid;
  const claimable = policy.status === "ACTIVE" && policy.totalPaid >= policy.annualPremium;
  const remainingToYear = Math.max(policy.annualPremium - policy.totalPaid, 0);
  const remainingTotal = Math.max(policy.totalPremium - policy.totalPaid, 0);

  let guidanceLabel = "Next step";
  let guidanceText: string;
  if (policy.status === "PENDING") {
    guidanceText =
      remainingToYear > 0
        ? `Pay ${formatMoney(remainingToYear)} more toward the yearly premium to activate this policy.`
        : "Waiting for the policy to be activated.";
  } else if (policy.status === "ACTIVE" && !claimable) {
    guidanceText = `The policy is Active. Pay ${formatMoney(remainingToYear)} more toward the yearly premium before submitting a claim.`;
  } else if (policy.status === "ACTIVE" && claimable && !fullyPaid) {
    guidanceLabel = "Claim status";
    guidanceText = `This policy is claimable now for Permanently Disabled and Death claims. Pay ${formatMoney(remainingTotal)} more to reach the total premium and unlock Maturity claims.`;
  } else if (policy.status === "ACTIVE") {
    guidanceLabel = "Claim status";
    guidanceText =
      "Total premium paid in full. This policy is claimable now for Maturity, Permanently Disabled and Death claims.";
  } else {
    guidanceLabel = "Policy closed";
    guidanceText =
      "A claim has been submitted. The policy is closed to further payments and claims.";
  }

  return (
    <article className="card policy-card">
      <header className="policy-head">
        <div>
          <span className="card-kicker">Policy number</span>
          <h3>{policy.policyNumber}</h3>
          <p className="muted small">
            {policy.insuredName} · {policy.productCode}
          </p>
        </div>
        <span className={`badge badge-${policy.status.toLowerCase()}`}>{titleCase(policy.status)}</span>
      </header>

      <div className="policy-stats">
        <div>
          <span className="muted small">Annual premium</span>
          <strong>{formatMoney(policy.annualPremium)}</strong>
          <span className="muted small">
            {titleCase(policy.paymentFrequency)} · {formatMoney(policy.installmentPremium)} installment
          </span>
        </div>
        <div>
          <span className="muted small">Total paid</span>
          <strong>{formatMoney(policy.totalPaid)}</strong>
          <span className="muted small">of {formatMoney(policy.totalPremium)}</span>
        </div>
        <div>
          <span className="muted small">Cover period</span>
          <strong>
            {formatDate(policy.effectiveDate)} – {formatDate(policy.endDate)}
          </strong>
        </div>
      </div>

      <div className="policy-guidance">
        <span className="policy-guidance-label">{guidanceLabel}</span>
        <p>{guidanceText}</p>
      </div>

      {(canPay || policy.status === "ACTIVE") && (
        <div className="actions">
          {canPay && (
            <button
              className={`btn btn-small${policy.status === "PENDING" ? " btn-primary" : ""}`}
              type="button"
              onClick={() => setAction(action === "pay" ? null : "pay")}
            >
              {action === "pay" ? "Close payment form" : "Record payment"}
            </button>
          )}
          {policy.status === "ACTIVE" && (
            <button
              className={`btn btn-small ${claimable ? "btn-primary" : "btn-ghost"}`}
              type="button"
              onClick={() => {
                if (!claimable) {
                  onNotify({
                    title: "Policy not claimable yet",
                    body: (
                      <>
                        <p>
                          This policy is Active, but the yearly premium is not yet paid in full.
                        </p>
                        <p>
                          The policy becomes claimable once the yearly premium is paid in full.
                        </p>
                      </>
                    )
                  });
                  return;
                }
                setAction(action === "claim" ? null : "claim");
              }}
            >
              {action === "claim" ? "Close claim form" : "Submit claim"}
            </button>
          )}
        </div>
      )}

      {action === "pay" && (
        <PaymentForm
          policy={policy}
          onDone={(payment) => {
            setAction(null);
            onChanged();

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

            onNotify({
              title,
              body: (
                <>
                  <p>
                    {formatMoney(payment.amount)} was recorded by {payment.method} (reference{" "}
                    {payment.reference}).
                  </p>
                  <p>
                    Total paid: {formatMoney(paidAfter)} of {formatMoney(policy.totalPremium)}.
                    Remaining: {formatMoney(remainingAfter)}.
                  </p>
                  {activated && (
                    <p>
                      The yearly premium is paid in full. The policy is now Active and cover dates
                      have been set.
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
            });
          }}
        />
      )}
      {action === "claim" && (
        <ClaimForm
          policy={policy}
          onDone={(claim) => {
            setAction(null);
            onChanged();
            onNotify({
              title: "Claim submitted",
              body: (
                <>
                  <p>
                    Claim type: {claim.reason}. Claim status: {titleCase(claim.status)}.
                  </p>
                  <p>
                    Policy {policy.policyNumber} is now Claimed. The policy is closed to further
                    payments and claims.
                  </p>
                </>
              )
            });
          }}
        />
      )}
    </article>
  );
}

function PaymentForm({
  policy,
  onDone
}: {
  policy: PolicySummary;
  onDone: (payment: PaymentDto) => void;
}) {
  const remaining = Math.max(policy.totalPremium - policy.totalPaid, 0);
  const minAmount = Math.min(10_000, remaining);
  const defaultAmount = Math.min(Math.max(policy.installmentPremium, minAmount), remaining);
  const [amount, setAmount] = useState(defaultAmount);
  const [method, setMethod] = useState<PaymentMethod>("KBZ");
  const [reference, setReference] = useState(() => `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
  const amountValid = Number.isFinite(amount) && amount >= minAmount && amount <= remaining;

  const pay = useMutation({
    mutationFn: () => api.pay(policy.id, { amount: Number(amount), method, reference: reference.trim() }),
    onSuccess: onDone
  });

  return (
    <form
      className="inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        pay.mutate();
      }}
    >
      <div className="inline-form-title">
        <strong>Record a payment</strong>
        <span className="muted small">
          Enter the amount paid and the bank transaction reference.
        </span>
      </div>
      <label className="field">
        <span>Payment amount (MMK)</span>
        <input
          type="number"
          min={minAmount}
          max={remaining}
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(Number(event.target.value))}
          required
        />
        <span className="muted small">
          Amount left: {formatMoney(remaining)}
          {minAmount > 0 ? ` · min ${formatMoney(minAmount)}` : ""}
        </span>
      </label>
      <label className="field">
        <span>Bank / method</span>
        <select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
          <option value="KBZ">KBZ</option>
          <option value="AYA">AYA</option>
          <option value="CB">CB</option>
          <option value="AGD">AGD</option>
        </select>
      </label>
      <label className="field">
        <span>Reference</span>
        <input
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          pattern=".*\S.*"
          title="Reference cannot be blank"
          required
        />
      </label>
      <button
        className="btn btn-primary"
        type="submit"
        disabled={pay.isPending || !amountValid || !reference.trim()}
      >
        {pay.isPending ? "Recording…" : "Record payment"}
      </button>
      {pay.error && <div className="alert alert-error">{errorMessage(pay.error)}</div>}
    </form>
  );
}

function ClaimForm({
  policy,
  onDone
}: {
  policy: PolicySummary;
  onDone: (claim: ClaimDto) => void;
}) {
  const yearlyPaid = policy.totalPaid >= policy.annualPremium;
  const fullyPaid = policy.totalPaid >= policy.totalPremium;
  const claimTypes = fullyPaid
    ? ["Maturity", "Permanently Disabled", "Death"]
    : ["Permanently Disabled", "Death"];
  const [claimType, setClaimType] = useState("");

  const claim = useMutation({
    mutationFn: () => api.claim(policy.id, { reason: claimType }),
    onSuccess: onDone
  });

  return (
    <form
      className="inline-form claim-form"
      onSubmit={(event) => {
        event.preventDefault();
        claim.mutate();
      }}
    >
      <div className="inline-form-title">
        <strong>Submit a claim</strong>
        <span className="muted small">
          Choose the claim type. Submitting a claim closes the policy to further changes.
        </span>
      </div>
      <label className="field grow">
        <span>Claim type</span>
        <select required value={claimType} onChange={(event) => setClaimType(event.target.value)}>
          <option value="" disabled>
            Select claim type
          </option>
          {claimTypes.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
        <span className="muted small">
          {!yearlyPaid
            ? "The yearly premium must be paid in full before a claim can be submitted."
            : fullyPaid
              ? "Total premium paid in full: Maturity, Permanently Disabled or Death."
              : "A claim closes the policy. Maturity requires the total premium paid in full."}
        </span>
      </label>
      <button className="btn btn-primary" type="submit" disabled={claim.isPending || !claimType}>
        {claim.isPending ? "Submitting…" : "Submit claim"}
      </button>
      {claim.error && <div className="alert alert-error">{errorMessage(claim.error)}</div>}
    </form>
  );
}
