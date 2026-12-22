import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { PremiumBreakdown } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { errorMessage, formatMoney } from "../lib/format";

const PRODUCT_CODE = "ENDOWMENT";

export default function Home() {
  const { user } = useAuth();
  const product = useQuery({ queryKey: ["product"], queryFn: api.product });

  const [age, setAge] = useState(30);
  const [termYears, setTermYears] = useState(10);
  const [sumInsured, setSumInsured] = useState(50_000_000);
  const [result, setResult] = useState<PremiumBreakdown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const terms = product.data?.terms ?? [5, 7, 10];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await api.premium({ productCode: PRODUCT_CODE, age, termYears, sumInsured }));
    } catch (err) {
      setResult(null);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container page">
      <section className="hero">
        <div>
          <p className="eyebrow">Short-term endowment life</p>
          <h1>Cover that grows with you.</h1>
          <p className="lead">
            A modern rebuild of the 2019 IG2 insurance platform: transparent premiums from a
            rate table, real policy lifecycle, and an AI assistant on top.
          </p>
          <div className="hero-actions">
            {user ? (
              <Link className="btn btn-primary" to={user.role === "ADMIN" ? "/admin" : "/quotes"}>
                {user.role === "ADMIN" ? "Admin portal" : "My quotes"}
              </Link>
            ) : (
              <Link className="btn btn-primary" to="/register">
                Create an account
              </Link>
            )}
            <a className="btn btn-ghost" href="#calculator">
              Try the calculator
            </a>
          </div>
          <p className="muted small">
            Deterministic pricing · JWT-secured API · Postgres + Flyway
          </p>
        </div>

        <div className="card calculator" id="calculator">
          <h2>Premium calculator</h2>
          <p className="muted small">{product.data?.description ?? "5, 7 and 10 year endowment terms."}</p>
          <form onSubmit={submit} className="stack">
            <label className="field">
              <span>Age at entry</span>
              <input
                type="number"
                min={10}
                max={60}
                value={age}
                onChange={(event) => setAge(Number(event.target.value))}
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
                onChange={(event) => setSumInsured(Number(event.target.value))}
                required
              />
            </label>
            <label className="field">
              <span>Term</span>
              <select value={termYears} onChange={(event) => setTermYears(Number(event.target.value))}>
                {terms.map((term) => (
                  <option key={term} value={term}>
                    {term} years
                  </option>
                ))}
              </select>
            </label>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "Calculating…" : "Calculate premium"}
            </button>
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
      </section>

      <section className="feature-grid">
        <article className="card">
          <h3>Rate-table pricing</h3>
          <p className="muted">
            The old hard-coded if/else ladder became a Flyway-seeded <code>premium_rate</code>{" "}
            table, so pricing is auditable and testable.
          </p>
        </article>
        <article className="card">
          <h3>Real policy lifecycle</h3>
          <p className="muted">
            Draft quote → issued policy → premium payments → active cover → claim submission,
            with ownership checks on every query.
          </p>
        </article>
        <article className="card">
          <h3>AI where it belongs</h3>
          <p className="muted">
            Phase 2 adds tool calling and cited RAG over policy wording. The model explains;
            deterministic services compute.
          </p>
        </article>
      </section>
    </div>
  );
}
