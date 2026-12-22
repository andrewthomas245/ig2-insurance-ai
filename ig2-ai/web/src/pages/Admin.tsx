import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { AdminPolicySummary, PolicyStatus } from "../api/types";
import Modal from "../components/Modal";
import { errorMessage, formatDate, formatMoney, titleCase } from "../lib/format";

type Filter = "ALL" | PolicyStatus;

interface ModalContent {
  title: string;
  body: ReactNode;
}

export default function Admin() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("PENDING");
  const [modal, setModal] = useState<ModalContent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const policies = useQuery({ queryKey: ["adminPolicies"], queryFn: api.adminPolicies });

  const activate = useMutation({
    mutationFn: (id: string) => api.activatePolicy(id),
    onSuccess: (policy) => {
      setError(null);
      setModal({
        title: "Policy activated",
        body: (
          <>
            <p>
              Policy {policy.policyNumber} is now {titleCase(policy.status)}. Cover dates are{" "}
              {formatDate(policy.effectiveDate)} to {formatDate(policy.endDate)}.
            </p>
            <p className="modal-note">
              The customer can record payments and submit a claim when the yearly premium is paid
              in full.
            </p>
          </>
        )
      });
      void queryClient.invalidateQueries({ queryKey: ["adminPolicies"] });
    },
    onError: (err) => {
      setError(errorMessage(err));
    }
  });

  const all = policies.data ?? [];
  const counts: Record<Filter, number> = {
    ALL: all.length,
    PENDING: all.filter((policy) => policy.status === "PENDING").length,
    ACTIVE: all.filter((policy) => policy.status === "ACTIVE").length,
    CLAIMED: all.filter((policy) => policy.status === "CLAIMED").length
  };
  const visible = filter === "ALL" ? all : all.filter((policy) => policy.status === filter);
  const tabs: Filter[] = ["PENDING", "ALL", "ACTIVE", "CLAIMED"];

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>Admin portal</h1>
          <p className="muted">
            Review all customer policies and activate a pending policy when needed. Payments and
            claims are managed by customers from their portal.
          </p>
        </div>
      </div>

      <div className="info-note">
        <strong>How activation works</strong>
        <p>
          Activating a policy sets its cover period and makes it Active. It does not record a
          payment; the customer still needs the yearly premium paid in full before submitting a
          claim.
        </p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {policies.error && <div className="alert alert-error">{errorMessage(policies.error)}</div>}

      {modal && (
        <Modal open title={modal.title} onClose={() => setModal(null)}>
          {modal.body}
        </Modal>
      )}

      <div className="filter-tabs" role="tablist" aria-label="Policy status">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={filter === tab}
            className={`btn btn-small ${filter === tab ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setFilter(tab)}
          >
            {tab === "ALL" ? "All" : titleCase(tab)} ({counts[tab]})
          </button>
        ))}
      </div>

      {policies.isLoading && <p className="muted">Loading policies…</p>}

      {policies.data && visible.length === 0 && (
        <div className="card empty">
          <h3>No {filter === "ALL" ? "" : `${titleCase(filter).toLowerCase()} `}policies</h3>
          <p className="muted">Nothing to show for this filter.</p>
        </div>
      )}

      <div className="policy-list">
        {visible.map((policy) => (
          <AdminPolicyCard
            key={policy.id}
            policy={policy}
            updating={activate.isPending && activate.variables === policy.id}
            onActivate={() => activate.mutate(policy.id)}
          />
        ))}
      </div>
    </div>
  );
}

function AdminPolicyCard({
  policy,
  updating,
  onActivate
}: {
  policy: AdminPolicySummary;
  updating: boolean;
  onActivate: () => void;
}) {
  const guidance =
    policy.status === "PENDING"
      ? {
          label: "Next step",
          text: "Review the policy and activate it, or wait for the customer to pay the yearly premium in full."
        }
      : policy.status === "ACTIVE"
        ? {
            label: "Policy status",
            text: "Active — cover dates are set. The customer can record payments and submit a claim once the yearly premium is paid in full."
          }
        : {
            label: "Policy status",
            text: "Claimed — the policy is closed to further payments and claims."
          };

  return (
    <article className="card policy-card">
      <header className="policy-head">
        <div>
          <span className="card-kicker">Policy number</span>
          <h3>{policy.policyNumber}</h3>
          <p className="muted small">
            {policy.insuredName} · {policy.productCode}
          </p>
          <p className="muted small">
            Customer: {policy.ownerUsername} · {policy.ownerEmail}
          </p>
        </div>
        <span className={`badge badge-${policy.status.toLowerCase()}`}>
          {titleCase(policy.status)}
        </span>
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
          <span className="muted small">
            {policy.termYears} years · requested {formatDate(policy.createdAt)}
          </span>
        </div>
      </div>

      <div className="policy-guidance">
        <span className="policy-guidance-label">{guidance.label}</span>
        <p>{guidance.text}</p>
      </div>

      {policy.status === "PENDING" && (
        <div className="actions admin-actions">
          <button
            className="btn btn-small btn-primary"
            type="button"
            disabled={updating}
            onClick={onActivate}
          >
            {updating ? "Activating…" : "Activate policy"}
          </button>
        </div>
      )}
    </article>
  );
}
