import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api/client";
import type { ClaimDto, PaymentDto, PaymentMethod, PolicySummary } from "../api/types";
import { errorMessage, formatMoney } from "../lib/format";

export function PaymentForm({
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

export function ClaimForm({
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
