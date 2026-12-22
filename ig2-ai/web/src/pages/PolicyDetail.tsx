import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import Modal from "../components/Modal";
import DetailPanel, {
  AddressInformation,
  BeneficiaryInformation,
  DetailRow,
  PersonalInformation
} from "../components/DetailPanel";
import { ClaimForm, PaymentForm } from "../components/PolicyForms";
import { errorMessage, formatDate, formatMoney, titleCase } from "../lib/format";
import { notClaimableNotice, paymentRecordedNotice, type NoticeContent } from "../lib/notices";
import { getPolicyGuidance } from "../lib/policy";

export default function PolicyDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [action, setAction] = useState<"pay" | "claim" | null>(null);
  const [modal, setModal] = useState<NoticeContent | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  const policy = useQuery({
    queryKey: ["policy", id],
    queryFn: () => api.policy(id as string),
    enabled: Boolean(id)
  });

  const quote = useQuery({
    queryKey: ["quote", policy.data?.quoteId],
    queryFn: () => api.quote(policy.data?.quoteId as string),
    enabled: Boolean(policy.data?.quoteId)
  });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["policy", id] });
    void queryClient.invalidateQueries({ queryKey: ["policies"] });
    void queryClient.invalidateQueries({ queryKey: ["quotes"] });
  }

  if (!id) {
    return <Navigate to="/policies" replace />;
  }

  if (policy.isLoading) {
    return (
      <div className="container page detail-container">
        <p className="muted">Loading policy…</p>
      </div>
    );
  }

  if (policy.error || !policy.data) {
    return (
      <div className="container page detail-container">
        <div className="card empty">
          <h3>Policy not found</h3>
          <p className="muted">
            {policy.error ? errorMessage(policy.error) : "This policy is not available."}
          </p>
          <Link className="btn btn-primary" to="/policies">
            Back to policies
          </Link>
        </div>
      </div>
    );
  }

  const data = policy.data;
  const guidance = getPolicyGuidance(data);
  const { canPay, claimable } = guidance;
  const remaining = Math.max(data.totalPremium - data.totalPaid, 0);

  return (
    <div className="container page detail-container">
      <div className="page-head">
        <div>
          <span className="card-kicker">Policy</span>
          <div className="detail-title-line">
            <h1>{data.policyNumber}</h1>
            <span className={`badge badge-${data.status.toLowerCase()}`}>
              {titleCase(data.status)}
            </span>
          </div>
          <p className="muted">
            {data.insuredName} ·{" "}
            {data.productCode === "ENDOWMENT" ? "Short-Term Endowment Life" : data.productCode}
          </p>
        </div>
        <div className="page-head-actions">
          <Link className="btn btn-ghost" to="/policies">
            Back to policies
          </Link>
          <Link className="btn btn-ghost" to={`/quotes/${data.quoteId}`}>
            View quote
          </Link>
        </div>
      </div>

      <div className="policy-guidance detail-guidance">
        <span className="policy-guidance-label">{guidance.label}</span>
        <p>{guidance.text}</p>
      </div>

      {(canPay || data.status === "ACTIVE") && (
        <div className="actions detail-actions">
          {canPay && (
            <button
              className={`btn${data.status === "PENDING" ? " btn-primary" : ""}`}
              type="button"
              onClick={() => setAction(action === "pay" ? null : "pay")}
            >
              {action === "pay" ? "Close payment form" : "Record payment"}
            </button>
          )}
          {data.status === "ACTIVE" && (
            <button
              className={`btn ${claimable ? "btn-primary" : "btn-ghost"}`}
              type="button"
              onClick={() => {
                if (!claimable) {
                  setModal(notClaimableNotice());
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
        <div className="card detail-form-card">
          <PaymentForm
            policy={data}
            onDone={(payment) => {
              setAction(null);
              refresh();
              setModal(paymentRecordedNotice(data, payment));
            }}
          />
        </div>
      )}

      {action === "claim" && (
        <div className="card detail-form-card">
          <ClaimForm
            policy={data}
            onDone={() => {
              setAction(null);
              refresh();
              navigate(`/claims/success/${data.id}`);
            }}
          />
        </div>
      )}

      <div className="detail-stack">
        <DetailPanel title="Policy Information">
          <dl className="detail-list">
            <DetailRow label="Policy number">{data.policyNumber}</DetailRow>
            <DetailRow label="Status">
              <span className={`badge badge-${data.status.toLowerCase()}`}>
                {titleCase(data.status)}
              </span>
            </DetailRow>
            <DetailRow label="Effective date">{formatDate(data.effectiveDate)}</DetailRow>
            <DetailRow label="End date">{formatDate(data.endDate)}</DetailRow>
            <DetailRow label="Policy term">{data.termYears} years</DetailRow>
            <DetailRow label="Payment frequency">{titleCase(data.paymentFrequency)}</DetailRow>
            {quote.data && (
              <DetailRow label="Sum insured">{formatMoney(quote.data.sumInsured)}</DetailRow>
            )}
            <DetailRow label="Annual premium">{formatMoney(data.annualPremium)}</DetailRow>
            <DetailRow label="Installment premium">
              {formatMoney(data.installmentPremium)}
            </DetailRow>
            <DetailRow label="Total premium">{formatMoney(data.totalPremium)}</DetailRow>
            <DetailRow label="Total paid">{formatMoney(data.totalPaid)}</DetailRow>
            <DetailRow label="Remaining to pay">{formatMoney(remaining)}</DetailRow>
            <DetailRow label="Requested date">{formatDate(data.createdAt)}</DetailRow>
          </dl>
        </DetailPanel>

        {quote.isLoading && <p className="muted">Loading insured and plan details…</p>}
        {quote.error && (
          <div className="alert alert-error">
            Insured and plan details could not be loaded: {errorMessage(quote.error)}
          </div>
        )}
        {quote.data && (
          <>
            <PersonalInformation quote={quote.data} />
            <AddressInformation quote={quote.data} />
            <BeneficiaryInformation quote={quote.data} />
          </>
        )}

        <DetailPanel title="Payment History">
          {data.payments.length === 0 ? (
            <p className="muted">No payments recorded yet.</p>
          ) : (
            <div className="table-wrap detail-table-wrap">
              <table className="detail-table">
                <thead>
                  <tr>
                    <th>Date paid</th>
                    <th>Reference</th>
                    <th>Method</th>
                    <th>Status</th>
                    <th className="numeric">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {data.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{formatDate(payment.paidAt)}</td>
                      <td>{payment.reference}</td>
                      <td>{payment.method}</td>
                      <td>
                        <span className={`badge badge-${payment.status.toLowerCase()}`}>
                          {titleCase(payment.status)}
                        </span>
                      </td>
                      <td className="numeric">{formatMoney(payment.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <dl className="detail-list detail-totals">
            <DetailRow label="Total paid">{formatMoney(data.totalPaid)}</DetailRow>
            <DetailRow label="Amount left to pay">{formatMoney(remaining)}</DetailRow>
          </dl>
        </DetailPanel>

        {data.claims.length > 0 && (
          <DetailPanel title="Claim Information">
            {data.claims.map((claim) => (
              <dl className="detail-list" key={claim.id}>
                <DetailRow label="Claim status">
                  <span className={`badge badge-${claim.status.toLowerCase()}`}>
                    {titleCase(claim.status)}
                  </span>
                </DetailRow>
                <DetailRow label="Claim type">{claim.reason}</DetailRow>
                <DetailRow label="Submitted date">{formatDate(claim.submittedAt)}</DetailRow>
                <DetailRow label="Reviewed date">{formatDate(claim.reviewedAt)}</DetailRow>
                <DetailRow label="Approved amount">{formatMoney(claim.approvedAmount)}</DetailRow>
                <DetailRow label="Decision note">{claim.decisionNote ?? "—"}</DetailRow>
              </dl>
            ))}
          </DetailPanel>
        )}
      </div>

      {modal && (
        <Modal open title={modal.title} onClose={() => setModal(null)}>
          {modal.body}
        </Modal>
      )}
    </div>
  );
}
