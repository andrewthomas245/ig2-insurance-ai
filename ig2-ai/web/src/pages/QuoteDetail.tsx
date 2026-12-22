import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import type { PaymentMethod } from "../api/types";
import Modal from "../components/Modal";
import {
  AddressInformation,
  BeneficiaryInformation,
  PaymentInformation,
  PersonalInformation
} from "../components/DetailPanel";
import { errorMessage, formatDate, titleCase } from "../lib/format";
import { policyIssuedNotice, type NoticeContent } from "../lib/notices";

const PAYMENT_METHODS: PaymentMethod[] = ["KBZ", "AYA", "CB", "AGD"];

export default function QuoteDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<PaymentMethod>("KBZ");
  const [modal, setModal] = useState<NoticeContent | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  const quote = useQuery({
    queryKey: ["quote", id],
    queryFn: () => api.quote(id as string),
    enabled: Boolean(id)
  });

  const confirm = useMutation({
    mutationFn: (paymentMethod: PaymentMethod) =>
      api.confirmQuote(id as string, paymentMethod),
    onSuccess: (policy) => {
      setError(null);
      setModal(policyIssuedNotice(policy));
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
      void queryClient.invalidateQueries({ queryKey: ["quote", id] });
      void queryClient.invalidateQueries({ queryKey: ["policies"] });
    },
    onError: (err) => setError(errorMessage(err))
  });

  const remove = useMutation({
    mutationFn: () => api.deleteQuote(id as string),
    onSuccess: () => {
      setError(null);
      setDeleteOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
      navigate("/quotes", {
        state: {
          quoteNotice: {
            title: "Draft quote deleted",
            message: "The draft quote has been removed. It no longer appears in your quotes."
          }
        }
      });
    },
    onError: (err) => {
      setDeleteOpen(false);
      setError(errorMessage(err));
    }
  });

  if (!id) {
    return <Navigate to="/quotes" replace />;
  }

  if (quote.isLoading) {
    return (
      <div className="container page detail-container">
        <p className="muted">Loading quote…</p>
      </div>
    );
  }

  if (quote.error || !quote.data) {
    return (
      <div className="container page detail-container">
        <div className="card empty">
          <h3>Quote not found</h3>
          <p className="muted">
            {quote.error ? errorMessage(quote.error) : "This quote is not available."}
          </p>
          <Link className="btn btn-primary" to="/quotes">
            Back to quotes
          </Link>
        </div>
      </div>
    );
  }

  const data = quote.data;
  const draft = data.status === "DRAFT";

  return (
    <div className="container page detail-container">
      <div className="page-head">
        <div>
          <span className="card-kicker">
            {data.productCode === "ENDOWMENT" ? "Short-Term Endowment Life" : data.productCode}
          </span>
          <div className="detail-title-line">
            <h1>Quote detail</h1>
            <span className={`badge badge-${data.status.toLowerCase()}`}>
              {titleCase(data.status)}
            </span>
          </div>
          <p className="muted">
            {data.insuredName} · Created {formatDate(data.createdAt)}
          </p>
        </div>
        <div className="page-head-actions">
          <Link className="btn btn-ghost" to="/quotes">
            Back to quotes
          </Link>
        </div>
      </div>

      <div className="info-note">
        <strong>{draft ? "Draft quote" : "Policy issued"}</strong>
        <p>
          {draft
            ? "Review the details below. Confirm with a first payment method to issue a policy and record the first installment."
            : `This quote was issued as ${
                data.policy ? `policy ${data.policy.policyNumber}` : "a policy"
              }. Payments and claims are managed from the policy page.`}
        </p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="detail-stack">
        <PersonalInformation quote={data} />
        <AddressInformation quote={data} />
        <BeneficiaryInformation quote={data} />
        <PaymentInformation quote={data} />
      </div>

      {draft ? (
        <>
          <div className="card detail-action-card">
            <div className="detail-action-copy">
              <h2>Confirm and issue policy</h2>
              <p>
                Choose the first payment method. This records the first installment and marks
                this quote as issued.
              </p>
            </div>
            <div className="detail-confirm-controls">
              <label className="field">
                <span>First payment method</span>
                <select
                  value={method}
                  disabled={confirm.isPending}
                  onChange={(event) => setMethod(event.target.value as PaymentMethod)}
                >
                  {PAYMENT_METHODS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="btn btn-primary"
                type="button"
                disabled={confirm.isPending}
                onClick={() => confirm.mutate(method)}
              >
                {confirm.isPending ? "Issuing…" : "Confirm & issue"}
              </button>
            </div>
          </div>
          <div className="actions detail-button-row">
            <Link className="btn" to={`/quotes/${data.id}/edit`}>
              Edit quote
            </Link>
            <button
              className="btn btn-danger"
              type="button"
              disabled={remove.isPending}
              onClick={() => setDeleteOpen(true)}
            >
              Delete quote
            </button>
          </div>
        </>
      ) : (
        <div className="card detail-action-card">
          <div className="detail-action-copy">
            <h2>Policy issued</h2>
            <p>
              {data.policy
                ? `Policy ${data.policy.policyNumber} is ${titleCase(data.policy.status)}.`
                : "This quote has been issued as a policy."}{" "}
              Record payments and submit claims from the policy page.
            </p>
          </div>
          <div className="actions">
            {data.policy && (
              <Link className="btn btn-primary" to={`/policies/${data.policy.id}`}>
                View policy
              </Link>
            )}
            <Link className="btn btn-ghost" to="/policies">
              Go to policies
            </Link>
          </div>
        </div>
      )}

      {modal && (
        <Modal open title={modal.title} onClose={() => setModal(null)}>
          {modal.body}
        </Modal>
      )}

      {deleteOpen && (
        <Modal
          open
          title="Delete draft quote?"
          onClose={() => setDeleteOpen(false)}
          actions={
            <>
              <button
                className="btn btn-ghost"
                type="button"
                disabled={remove.isPending}
                onClick={() => setDeleteOpen(false)}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
              >
                {remove.isPending ? "Deleting…" : "Delete"}
              </button>
            </>
          }
        >
          <p>
            This removes the draft quote for {data.insuredName}. This action cannot be undone.
          </p>
        </Modal>
      )}
    </div>
  );
}
