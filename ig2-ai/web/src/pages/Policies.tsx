import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { PolicySummary } from "../api/types";
import Modal from "../components/Modal";
import { ClaimForm, PaymentForm } from "../components/PolicyForms";
import { errorMessage, formatDate, formatMoney, titleCase } from "../lib/format";
import { notClaimableNotice, paymentRecordedNotice } from "../lib/notices";
import { getPolicyGuidance } from "../lib/policy";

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
  const navigate = useNavigate();
  const [action, setAction] = useState<"pay" | "claim" | null>(null);
  const guidance = getPolicyGuidance(policy);
  const { canPay, claimable } = guidance;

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
        <div className="policy-head-side">
          <span className={`badge badge-${policy.status.toLowerCase()}`}>
            {titleCase(policy.status)}
          </span>
          <Link className="btn btn-small" to={`/policies/${policy.id}`}>
            View details
          </Link>
        </div>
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
        <span className="policy-guidance-label">{guidance.label}</span>
        <p>{guidance.text}</p>
        <p className="policy-guidance-why">
          <strong>Why:</strong> {guidance.why}
        </p>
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
                  onNotify(notClaimableNotice());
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
            onNotify(paymentRecordedNotice(policy, payment));
          }}
        />
      )}
      {action === "claim" && (
        <ClaimForm
          policy={policy}
          onDone={() => {
            setAction(null);
            onChanged();
            navigate(`/claims/success/${policy.id}`);
          }}
        />
      )}
    </article>
  );
}
