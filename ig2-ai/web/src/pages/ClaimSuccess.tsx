import { useEffect } from "react";
import { Link } from "react-router-dom";

export default function ClaimSuccess() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <article className="static-page claim-success-page" aria-labelledby="claim-success-title">
      <h1 id="claim-success-title">Claim Success!!!</h1>
      <p className="claim-success-lead">
        We hope you enjoyed our services and wish you a healthy life.
      </p>
      <img
        className="claim-success-mark"
        src="/img/claim-check.png"
        alt="Claim submitted"
        width={200}
        height={203}
      />
      <Link className="btn btn-success claim-success-action" to="/policies">
        Go To My Policies
      </Link>
    </article>
  );
}
