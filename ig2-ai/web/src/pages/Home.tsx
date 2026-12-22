import { Link } from "react-router-dom";
import CalculatorCard from "../components/CalculatorCard";
import { useAuth } from "../auth/AuthContext";

export default function Home() {
  const { user } = useAuth();

  return (
    <div className="container page">
      <section className="hero">
        <div>
          <p className="eyebrow">Short Term Endowment Life Insurance</p>
          <h1>Cover that grows with you.</h1>
          <p className="lead">
            Protect your family and build savings in one plan. Estimate your premium, apply
            online, and manage your policy, payments and claims in one place.
          </p>
          <div className="hero-actions">
            {user ? (
              <Link className="btn btn-primary" to={user.role === "ADMIN" ? "/admin" : "/quotes"}>
                {user.role === "ADMIN" ? "Open admin portal" : "View my quotes"}
              </Link>
            ) : (
              <Link className="btn btn-primary" to="/register">
                Create an account
              </Link>
            )}
            <a className="btn btn-ghost" href="#calculator">
              Estimate my premium
            </a>
          </div>
          <p className="muted small">
            5, 7 and 10 year terms · Monthly to annual payments · MMK 1,000,000 to 50,000,000
            cover
          </p>
        </div>

        <CalculatorCard />
      </section>

      <section className="feature-grid" aria-label="How IG2 Insurance works">
        <article className="card">
          <h3>Clear, upfront premiums</h3>
          <p className="muted">
            See the annual, monthly, quarterly and semi-annual cost before you apply. Premiums
            depend only on age, term and sum insured.
          </p>
          <Link className="card-link" to="/product">
            View plan details
          </Link>
        </article>
        <article className="card">
          <h3>Apply in a few steps</h3>
          <p className="muted">
            Create a draft quote, check your premium, then confirm your first payment method to
            issue a policy.
          </p>
          <Link className="card-link" to="/application-procedure">
            See application steps
          </Link>
        </article>
        <article className="card">
          <h3>Know how to claim</h3>
          <p className="muted">
            Review the claim steps and eligibility rules ahead of time. Claims are submitted
            from your Policies page once your policy is active.
          </p>
          <Link className="card-link" to="/claims">
            Read claim procedure
          </Link>
        </article>
      </section>
    </div>
  );
}
