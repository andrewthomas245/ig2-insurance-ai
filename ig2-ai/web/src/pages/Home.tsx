import { Link } from "react-router-dom";
import CalculatorCard from "../components/CalculatorCard";
import { useAuth } from "../auth/AuthContext";

export default function Home() {
  const { user } = useAuth();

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

        <CalculatorCard />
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
