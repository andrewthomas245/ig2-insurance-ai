import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { PaymentMethod, PolicySummary } from "../api/types";
import { errorMessage, formatDate, formatMoney, titleCase } from "../lib/format";

export default function Policies() {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const policies = useQuery({ queryKey: ["policies"], queryFn: api.policies });

  function refresh(message: string) {
    setNotice(message);
    void queryClient.invalidateQueries({ queryKey: ["policies"] });
    void queryClient.invalidateQueries({ queryKey: ["quotes"] });
  }

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>Policies</h1>
          <p className="muted">Pending policies activate once a full annual premium is paid.</p>
        </div>
        <Link className="btn btn-ghost" to="/quotes">
          View quotes
        </Link>
      </div>

      {notice && <div className="alert alert-success">{notice}</div>}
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
          <PolicyCard key={policy.id} policy={policy} onChanged={refresh} />
        ))}
      </div>
    </div>
  );
}

function PolicyCard({ policy, onChanged }: { policy: PolicySummary; onChanged: (message: string) => void }) {
  const [action, setAction] = useState<"pay" | "claim" | null>(null);

  return (
    <article className="card policy-card">
      <header className="policy-head">
        <div>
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
        </div>
        <div>
          <span className="muted small">Total paid</span>
          <strong>{formatMoney(policy.totalPaid)}</strong>
        </div>
        <div>
          <span className="muted small">Cover period</span>
          <strong>
            {formatDate(policy.effectiveDate)} – {formatDate(policy.endDate)}
          </strong>
        </div>
      </div>

      <div className="actions">
        {(policy.status === "PENDING" || policy.status === "ACTIVE") && (
          <button
            className="btn btn-small"
            type="button"
            onClick={() => setAction(action === "pay" ? null : "pay")}
          >
            Record payment
          </button>
        )}
        {policy.status === "ACTIVE" && (
          <button
            className="btn btn-small btn-ghost"
            type="button"
            onClick={() => setAction(action === "claim" ? null : "claim")}
          >
            Submit claim
          </button>
        )}
      </div>

      {action === "pay" && (
        <PaymentForm
          policy={policy}
          onDone={() => {
            setAction(null);
            onChanged("Payment recorded.");
          }}
        />
      )}
      {action === "claim" && (
        <ClaimForm
          policy={policy}
          onDone={() => {
            setAction(null);
            onChanged("Claim submitted for review.");
          }}
        />
      )}
    </article>
  );
}

function PaymentForm({ policy, onDone }: { policy: PolicySummary; onDone: () => void }) {
  const remaining = Math.max(policy.annualPremium - policy.totalPaid, 1);
  const [amount, setAmount] = useState(remaining);
  const [method, setMethod] = useState<PaymentMethod>("CARD");
  const [reference, setReference] = useState(() => `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);

  const pay = useMutation({
    mutationFn: () => api.pay(policy.id, { amount: Number(amount), method, reference }),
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
      <label className="field">
        <span>Amount (MMK)</span>
        <input
          type="number"
          min={1}
          step={1000}
          value={amount}
          onChange={(event) => setAmount(Number(event.target.value))}
          required
        />
      </label>
      <label className="field">
        <span>Method</span>
        <select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
          <option value="CARD">Card</option>
          <option value="BANK_TRANSFER">Bank transfer</option>
          <option value="MOBILE_WALLET">Mobile wallet</option>
          <option value="CASH">Cash</option>
        </select>
      </label>
      <label className="field">
        <span>Reference</span>
        <input value={reference} onChange={(event) => setReference(event.target.value)} required />
      </label>
      <button className="btn btn-primary" type="submit" disabled={pay.isPending}>
        {pay.isPending ? "Recording…" : "Record payment"}
      </button>
      {pay.error && <div className="alert alert-error">{errorMessage(pay.error)}</div>}
    </form>
  );
}

function ClaimForm({ policy, onDone }: { policy: PolicySummary; onDone: () => void }) {
  const [reason, setReason] = useState("");

  const claim = useMutation({
    mutationFn: () => api.claim(policy.id, { reason }),
    onSuccess: onDone
  });

  return (
    <form
      className="inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        claim.mutate();
      }}
    >
      <label className="field grow">
        <span>Claim reason (min 10 characters)</span>
        <textarea
          rows={3}
          minLength={10}
          maxLength={1000}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          required
        />
      </label>
      <button className="btn btn-primary" type="submit" disabled={claim.isPending}>
        {claim.isPending ? "Submitting…" : "Submit claim"}
      </button>
      {claim.error && <div className="alert alert-error">{errorMessage(claim.error)}</div>}
    </form>
  );
}
