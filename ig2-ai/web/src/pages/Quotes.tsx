import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { PaymentMethod, QuoteSummary } from "../api/types";
import Modal from "../components/Modal";
import { errorMessage, formatDate, formatMoney, titleCase } from "../lib/format";

const PAYMENT_METHODS: PaymentMethod[] = ["KBZ", "AYA", "CB", "AGD"];

interface ModalContent {
  title: string;
  body: ReactNode;
}

export default function Quotes() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [modal, setModal] = useState<ModalContent | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuoteSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const quotes = useQuery({ queryKey: ["quotes"], queryFn: api.quotes });

  useEffect(() => {
    const state = location.state as
      | { quoteNotice?: { title: string; message: string } }
      | null;
    if (state?.quoteNotice) {
      setModal({
        title: state.quoteNotice.title,
        body: <p>{state.quoteNotice.message}</p>
      });
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const confirm = useMutation({
    mutationFn: ({ id, paymentMethod }: { id: string; paymentMethod: PaymentMethod }) =>
      api.confirmQuote(id, paymentMethod),
    onSuccess: (policy) => {
      setError(null);
      const claimable = policy.status === "ACTIVE" && policy.totalPaid >= policy.annualPremium;
      setModal({
        title: "Policy issued",
        body: (
          <>
            <p>
              Policy {policy.policyNumber} has been issued with status{" "}
              {titleCase(policy.status)}. The first installment has been recorded.
            </p>
            {claimable ? (
              <p>This policy is claimable now.</p>
            ) : policy.status === "ACTIVE" ? (
              <p>
                The yearly premium has not yet been paid in full. The policy becomes claimable
                once the yearly premium is paid in full.
              </p>
            ) : (
              <p>
                The policy becomes Active when the yearly premium is paid in full. It is
                claimable once it is Active and the yearly premium is paid in full.
              </p>
            )}
          </>
        )
      });
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
      void queryClient.invalidateQueries({ queryKey: ["policies"] });
    },
    onError: (err) => setError(errorMessage(err))
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteQuote(id),
    onSuccess: () => {
      setError(null);
      setDeleteTarget(null);
      setModal({
        title: "Draft quote deleted",
        body: <p>The draft quote has been removed. It no longer appears in your quotes.</p>
      });
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
    },
    onError: (err) => {
      setDeleteTarget(null);
      setError(errorMessage(err));
    }
  });

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>Quotes</h1>
          <p className="muted">
            A draft quote has no cover yet. Confirm it with a first payment method to issue a
            policy and record the first installment.
          </p>
        </div>
        <Link className="btn btn-primary" to="/quotes/new">
          New quote
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {quotes.error && <div className="alert alert-error">{errorMessage(quotes.error)}</div>}

      {modal && (
        <Modal open title={modal.title} onClose={() => setModal(null)}>
          {modal.body}
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          open
          title="Delete draft quote?"
          onClose={() => setDeleteTarget(null)}
          actions={
            <>
              <button
                className="btn btn-ghost"
                type="button"
                disabled={remove.isPending}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(deleteTarget.id)}
              >
                {remove.isPending ? "Deleting…" : "Delete"}
              </button>
            </>
          }
        >
          <p>
            This removes the draft quote for {deleteTarget.insuredName}. This action cannot be
            undone.
          </p>
        </Modal>
      )}

      {quotes.isLoading && <p className="muted">Loading quotes…</p>}

      {quotes.data && quotes.data.length === 0 && (
        <div className="card empty">
          <h3>No quotes yet</h3>
          <p className="muted">Create your first quote to see the rate-table premium breakdown.</p>
          <Link className="btn btn-primary" to="/quotes/new">
            Create a quote
          </Link>
        </div>
      )}

      {quotes.data && quotes.data.length > 0 && (
        <div className="table-wrap card">
          <table>
            <thead>
              <tr>
                <th>Insured</th>
                <th>Beneficiaries</th>
                <th>Sum insured</th>
                <th>Term</th>
                <th>Plan</th>
                <th>Annual premium</th>
                <th>Status</th>
                <th>Created</th>
                <th>Next step</th>
              </tr>
            </thead>
            <tbody>
              {quotes.data.map((quote) => (
                <tr key={quote.id}>
                  <td>
                    <strong>{quote.insuredName}</strong>
                  </td>
                  <td>
                    {quote.beneficiaries.map((beneficiary, index) => (
                      <div key={index} className="small">
                        {beneficiary.name} <span className="muted">({beneficiary.relationship})</span>
                      </div>
                    ))}
                  </td>
                  <td>{formatMoney(quote.sumInsured)}</td>
                  <td>{quote.termYears} yrs</td>
                  <td>{titleCase(quote.paymentFrequency)}</td>
                  <td>{formatMoney(quote.annualPremium)}</td>
                  <td>
                    <span className={`badge badge-${quote.status.toLowerCase()}`}>
                      {titleCase(quote.status)}
                    </span>
                  </td>
                  <td>{formatDate(quote.createdAt)}</td>
                  <td>
                    {quote.status === "DRAFT" ? (
                      <DraftQuoteActions
                        quote={quote}
                        confirming={confirm.isPending && confirm.variables?.id === quote.id}
                        removing={remove.isPending && remove.variables === quote.id}
                        onConfirm={(paymentMethod) => confirm.mutate({ id: quote.id, paymentMethod })}
                        onRemove={() => setDeleteTarget(quote)}
                      />
                    ) : (
                      <Link className="btn btn-small" to="/policies">
                        Go to policies
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function DraftQuoteActions({
  quote,
  confirming,
  removing,
  onConfirm,
  onRemove
}: {
  quote: QuoteSummary;
  confirming: boolean;
  removing: boolean;
  onConfirm: (paymentMethod: PaymentMethod) => void;
  onRemove: () => void;
}) {
  const [method, setMethod] = useState<PaymentMethod>("KBZ");

  return (
    <div className="row-actions quote-actions">
      <label className="inline-select-field">
        <span>First payment</span>
        <select
          value={method}
          disabled={confirming}
          onChange={(event) => setMethod(event.target.value as PaymentMethod)}
        >
          {PAYMENT_METHODS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <Link className="btn btn-small" to={`/quotes/${quote.id}/edit`}>
        Edit draft
      </Link>
      <button
        className="btn btn-small btn-primary"
        type="button"
        disabled={confirming}
        onClick={() => onConfirm(method)}
      >
        {confirming ? "Issuing…" : "Confirm & issue"}
      </button>
      <button
        className="btn btn-small btn-danger"
        type="button"
        disabled={removing}
        onClick={onRemove}
      >
        Delete
      </button>
    </div>
  );
}
