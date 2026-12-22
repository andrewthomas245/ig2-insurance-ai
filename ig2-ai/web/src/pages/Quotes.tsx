import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { PaymentMethod, QuoteSummary } from "../api/types";
import { errorMessage, formatDate, formatMoney, titleCase } from "../lib/format";

const PAYMENT_METHODS: PaymentMethod[] = ["KBZ", "AYA", "CB", "AGD"];

export default function Quotes() {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const quotes = useQuery({ queryKey: ["quotes"], queryFn: api.quotes });

  const confirm = useMutation({
    mutationFn: ({ id, paymentMethod }: { id: string; paymentMethod: PaymentMethod }) =>
      api.confirmQuote(id, paymentMethod),
    onSuccess: (policy) => {
      setError(null);
      setNotice(
        `Policy ${policy.policyNumber} issued (${titleCase(policy.status)}) — first installment recorded.`
      );
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
      void queryClient.invalidateQueries({ queryKey: ["policies"] });
    },
    onError: (err) => setError(errorMessage(err))
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteQuote(id),
    onSuccess: () => {
      setError(null);
      setNotice("Draft quote deleted.");
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
    },
    onError: (err) => setError(errorMessage(err))
  });

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>Quotes</h1>
          <p className="muted">
            Draft a quote and confirm it to issue a policy. Confirmation records the first
            installment; paying the yearly premium in full activates cover.
          </p>
        </div>
        <Link className="btn btn-primary" to="/quotes/new">
          New quote
        </Link>
      </div>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}
      {quotes.error && <div className="alert alert-error">{errorMessage(quotes.error)}</div>}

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
                <th />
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
                    {quote.status === "DRAFT" && (
                      <DraftQuoteActions
                        quote={quote}
                        confirming={confirm.isPending && confirm.variables?.id === quote.id}
                        removing={remove.isPending && remove.variables === quote.id}
                        onConfirm={(paymentMethod) => confirm.mutate({ id: quote.id, paymentMethod })}
                        onRemove={() => remove.mutate(quote.id)}
                      />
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
    <div className="row-actions">
      <Link className="btn btn-small" to={`/quotes/${quote.id}/edit`}>
        Edit
      </Link>
      <select
        aria-label="First payment method"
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
      <button
        className="btn btn-small"
        type="button"
        disabled={confirming}
        onClick={() => onConfirm(method)}
      >
        Confirm
      </button>
      <button
        className="btn btn-small btn-danger"
        type="button"
        disabled={removing}
        onClick={() => {
          if (window.confirm("Delete this draft quote?")) {
            onRemove();
          }
        }}
      >
        Delete
      </button>
    </div>
  );
}
