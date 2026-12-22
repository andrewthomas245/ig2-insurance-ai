import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { PaymentMethod, QuoteSummary } from "../api/types";
import DataTable, { type DataTableColumn, type DataTableFilter } from "../components/DataTable";
import Modal from "../components/Modal";
import { errorMessage, formatDate, formatMoney, titleCase } from "../lib/format";
import { policyIssuedNotice } from "../lib/notices";

const PAYMENT_METHODS: PaymentMethod[] = ["KBZ", "AYA", "CB", "AGD"];

const QUOTE_FILTERS: DataTableFilter<QuoteSummary>[] = [
  {
    key: "status",
    label: "Status",
    allLabel: "All statuses",
    options: [
      { value: "DRAFT", label: "Draft" },
      { value: "POLICY_ISSUED", label: "Policy issued" }
    ],
    predicate: (quote, value) => quote.status === value
  },
  {
    key: "plan",
    label: "Payment plan",
    allLabel: "All plans",
    options: [
      { value: "MONTHLY", label: "Monthly" },
      { value: "QUARTERLY", label: "Quarterly" },
      { value: "SEMI_ANNUAL", label: "Semi-annual" },
      { value: "ANNUAL", label: "Annual" }
    ],
    predicate: (quote, value) => quote.paymentFrequency === value
  }
];

function quoteSearchText(quote: QuoteSummary): string {
  return [
    quote.insuredName,
    quote.productCode === "ENDOWMENT" ? "Short-Term Endowment Life" : quote.productCode,
    quote.productCode,
    quote.status,
    titleCase(quote.status),
    quote.paymentFrequency,
    titleCase(quote.paymentFrequency),
    String(quote.sumInsured),
    formatMoney(quote.sumInsured),
    `${quote.termYears} yrs`,
    String(quote.annualPremium),
    formatMoney(quote.annualPremium),
    formatDate(quote.createdAt),
    ...quote.beneficiaries.flatMap((beneficiary) => [beneficiary.name, beneficiary.relationship])
  ].join(" ");
}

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
      setModal(policyIssuedNotice(policy));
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

  const quoteColumns: DataTableColumn<QuoteSummary>[] = [
    {
      key: "insured",
      header: "Insured",
      sortValue: (quote) => quote.insuredName,
      render: (quote) => (
        <>
          <strong>{quote.insuredName}</strong>
          <div>
            <Link className="small detail-link" to={`/quotes/${quote.id}`}>
              View quote details
            </Link>
          </div>
        </>
      )
    },
    {
      key: "beneficiaries",
      header: "Beneficiaries",
      sortValue: (quote) => quote.beneficiaries.map((beneficiary) => beneficiary.name).join(", "),
      render: (quote) => (
        <>
          {quote.beneficiaries.map((beneficiary, index) => (
            <div key={index} className="small">
              {beneficiary.name}{" "}
              <span className="muted">({beneficiary.relationship})</span>
            </div>
          ))}
        </>
      )
    },
    {
      key: "sumInsured",
      header: "Sum insured",
      headerClassName: "numeric",
      cellClassName: "numeric",
      sortValue: (quote) => quote.sumInsured,
      render: (quote) => formatMoney(quote.sumInsured)
    },
    {
      key: "term",
      header: "Term",
      sortValue: (quote) => quote.termYears,
      render: (quote) => `${quote.termYears} yrs`
    },
    {
      key: "plan",
      header: "Plan",
      sortValue: (quote) => titleCase(quote.paymentFrequency),
      render: (quote) => titleCase(quote.paymentFrequency)
    },
    {
      key: "annualPremium",
      header: "Annual premium",
      headerClassName: "numeric",
      cellClassName: "numeric",
      sortValue: (quote) => quote.annualPremium,
      render: (quote) => formatMoney(quote.annualPremium)
    },
    {
      key: "status",
      header: "Status",
      sortValue: (quote) => titleCase(quote.status),
      render: (quote) => (
        <span className={`badge badge-${quote.status.toLowerCase()}`}>
          {titleCase(quote.status)}
        </span>
      )
    },
    {
      key: "createdAt",
      header: "Created",
      sortValue: (quote) => Date.parse(quote.createdAt),
      render: (quote) => formatDate(quote.createdAt)
    },
    {
      key: "actions",
      header: "Next step",
      render: (quote) =>
        quote.status === "DRAFT" ? (
          <DraftQuoteActions
            quote={quote}
            confirming={confirm.isPending && confirm.variables?.id === quote.id}
            removing={remove.isPending && remove.variables === quote.id}
            onConfirm={(paymentMethod) => confirm.mutate({ id: quote.id, paymentMethod })}
            onRemove={() => setDeleteTarget(quote)}
          />
        ) : (
          <div className="row-actions">
            <Link className="btn btn-small btn-primary" to="/policies">
              Go to policies
            </Link>
          </div>
        )
    }
  ];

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
        <div className="card data-table-card">
          <DataTable
            rows={quotes.data}
            columns={quoteColumns}
            rowKey={(quote) => quote.id}
            getSearchText={quoteSearchText}
            searchLabel="Search quotes"
            searchPlaceholder="Search insured, beneficiary, plan, status…"
            filters={QUOTE_FILTERS}
            initialSort={{ key: "createdAt", direction: "desc" }}
            itemSingular="quote"
            itemPlural="quotes"
            tableLabel="My quotes"
            emptyFilteredTitle="No quotes match your search"
            emptyFilteredDescription="Try another insured name, beneficiary, plan, status or search term."
          />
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
