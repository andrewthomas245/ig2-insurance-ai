import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { PremiumBreakdown } from "../api/types";
import { errorMessage, formatMoney } from "../lib/format";

const PRODUCT_CODE = "ENDOWMENT";

interface CalculatorCardProps {
  id?: string;
  className?: string;
  title?: string;
}

export default function CalculatorCard({
  id = "calculator",
  className = "card calculator",
  title = "Premium calculator"
}: CalculatorCardProps) {
  const product = useQuery({ queryKey: ["product"], queryFn: api.product });

  const [age, setAge] = useState("30");
  const [termYears, setTermYears] = useState("10");
  const [sumInsured, setSumInsured] = useState("50000000");
  const [result, setResult] = useState<PremiumBreakdown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const terms = product.data?.terms ?? [5, 7, 10];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(
        await api.premium({
          productCode: PRODUCT_CODE,
          age: Number(age),
          termYears: Number(termYears),
          sumInsured: Number(sumInsured)
        })
      );
    } catch (err) {
      setResult(null);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setAge("");
    setTermYears("");
    setSumInsured("");
    setResult(null);
    setError(null);
  }

  return (
    <div className={className} id={id}>
      <h2>{title}</h2>
      <p className="muted small">{product.data?.description ?? "5, 7 and 10 year endowment terms."}</p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Age at entry</span>
          <input
            type="number"
            min={10}
            max={60}
            value={age}
            onChange={(event) => setAge(event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Sum insured (MMK)</span>
          <input
            type="number"
            min={1_000_000}
            max={50_000_000}
            step={100_000}
            value={sumInsured}
            onChange={(event) => setSumInsured(event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Term</span>
          <select value={termYears} onChange={(event) => setTermYears(event.target.value)} required>
            <option value="" disabled>
              Choose term
            </option>
            {terms.map((term) => (
              <option key={term} value={term}>
                {term} years
              </option>
            ))}
          </select>
        </label>
        <div className="calculator-actions">
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "Calculating…" : "Calculate premium"}
          </button>
          <button className="btn btn-reset" type="button" onClick={reset} disabled={busy}>
            Reset
          </button>
        </div>
      </form>

      {error && <div className="alert alert-error">{error}</div>}

      {result && (
        <div className="result-grid" aria-live="polite">
          <div className="stat">
            <span className="muted small">Annual</span>
            <strong>{formatMoney(result.annualPremium)}</strong>
          </div>
          <div className="stat">
            <span className="muted small">Monthly</span>
            <strong>{formatMoney(result.monthlyPremium)}</strong>
          </div>
          <div className="stat">
            <span className="muted small">Quarterly</span>
            <strong>{formatMoney(result.quarterlyPremium)}</strong>
          </div>
          <div className="stat">
            <span className="muted small">Semi-annual</span>
            <strong>{formatMoney(result.semiAnnualPremium)}</strong>
          </div>
          <div className="stat">
            <span className="muted small">Total over term</span>
            <strong>{formatMoney(result.totalPremium)}</strong>
          </div>
          <div className="stat">
            <span className="muted small">Applied annual rate</span>
            <strong>{(result.annualRate * 100).toFixed(2)}%</strong>
          </div>
        </div>
      )}
    </div>
  );
}
