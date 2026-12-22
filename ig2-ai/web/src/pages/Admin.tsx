import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { AdminPolicySummary, PolicyStatus } from "../api/types";
import { errorMessage, formatDate, formatMoney, titleCase } from "../lib/format";

type Filter = "ALL" | PolicyStatus;

const STATUS_OPTIONS: PolicyStatus[] = ["PENDING", "ACTIVE", "CLAIMED"];

export default function Admin() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("PENDING");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const policies = useQuery({ queryKey: ["adminPolicies"], queryFn: api.adminPolicies });

  const approve = useMutation({
    mutationFn: (id: string) => api.approvePolicy(id),
    onSuccess: (policy) => {
      setError(null);
      setNotice(`Policy ${policy.policyNumber} approved — status is now ${titleCase(policy.status)}.`);
      void queryClient.invalidateQueries({ queryKey: ["adminPolicies"] });
    },
    onError: (err) => {
      setNotice(null);
      setError(errorMessage(err));
    }
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: PolicyStatus }) => api.updatePolicyStatus(id, status),
    onSuccess: (policy) => {
      setError(null);
      setNotice(`Policy ${policy.policyNumber} status changed to ${titleCase(policy.status)}.`);
      void queryClient.invalidateQueries({ queryKey: ["adminPolicies"] });
    },
    onError: (err) => {
      setNotice(null);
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
            Review pending policies, approve them, or change any policy status manually.
          </p>
        </div>
      </div>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}
      {policies.error && <div className="alert alert-error">{errorMessage(policies.error)}</div>}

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
          <p className="muted">
            {filter === "PENDING"
              ? "Pending policies waiting for approval will appear here."
              : "Nothing to show for this filter."}
          </p>
        </div>
      )}

      <div className="policy-list">
        {visible.map((policy) => (
          <AdminPolicyCard
            key={policy.id}
            policy={policy}
            approving={approve.isPending && approve.variables === policy.id}
            updating={updateStatus.isPending && updateStatus.variables?.id === policy.id}
            onApprove={() => approve.mutate(policy.id)}
            onChangeStatus={(status) => updateStatus.mutate({ id: policy.id, status })}
          />
        ))}
      </div>
    </div>
  );
}

function AdminPolicyCard({
  policy,
  approving,
  updating,
  onApprove,
  onChangeStatus
}: {
  policy: AdminPolicySummary;
  approving: boolean;
  updating: boolean;
  onApprove: () => void;
  onChangeStatus: (status: PolicyStatus) => void;
}) {
  const [selectedStatus, setSelectedStatus] = useState<PolicyStatus>(policy.status);

  useEffect(() => {
    setSelectedStatus(policy.status);
  }, [policy.status]);

  const busy = approving || updating;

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

      <div className="actions">
        {policy.status === "PENDING" && (
          <button
            className="btn btn-primary btn-small"
            type="button"
            disabled={busy}
            onClick={onApprove}
          >
            {approving ? "Approving…" : "Approve policy"}
          </button>
        )}
        <div className="status-editor">
          <label className="muted small" htmlFor={`status-${policy.id}`}>
            Change status
          </label>
          <select
            id={`status-${policy.id}`}
            value={selectedStatus}
            disabled={busy}
            onChange={(event) => setSelectedStatus(event.target.value as PolicyStatus)}
          >
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {titleCase(status)}
              </option>
            ))}
          </select>
          <button
            className="btn btn-small btn-ghost"
            type="button"
            disabled={busy || selectedStatus === policy.status}
            onClick={() => onChangeStatus(selectedStatus)}
          >
            {updating ? "Updating…" : "Update status"}
          </button>
        </div>
        {policy.status !== "PENDING" && (
          <span className="muted small">
            {policy.status === "ACTIVE"
              ? "Approved — cover active."
              : "Claimed — closed to further payments and claims."}
          </span>
        )}
      </div>
    </article>
  );
}
