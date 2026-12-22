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
            View all policies and activate a pending policy manually. Payments and claims
            continue the legacy flow.
          </p>
        </div>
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
  return (
    <article className="card policy-card">
      <header className="policy-head">
        <div>
          <h3>{policy.policyNumber}</h3>
          <p className="muted small">
            {policy.insuredName} · {policy.productCode} · Customer: {policy.ownerUsername} (
            {policy.ownerEmail})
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

      <div className="actions admin-actions">
        {policy.status === "PENDING" && (
          <button
            className="btn btn-small btn-primary"
            type="button"
            disabled={updating}
            onClick={onActivate}
          >
            {updating ? "Activating…" : "Activate policy"}
          </button>
        )}
        <span className="muted small">
          {policy.status === "PENDING"
            ? "Pending — activate manually or wait for the yearly premium payment."
            : policy.status === "ACTIVE"
              ? "Active — cover dates set."
              : "Claimed — closed to further payments and claims."}
        </span>
      </div>
    </article>
  );
}
