import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useParams } from "react-router-dom";
import { api } from "../api/client";

export default function ClaimSuccess() {
  const { policyId } = useParams<{ policyId: string }>();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const policy = useQuery({
    queryKey: ["policy", policyId],
    queryFn: () => api.policy(policyId as string),
    enabled: Boolean(policyId),
    retry: false
  });

  if (!policyId) {
    return <Navigate to="/policies" replace />;
  }

  if (policy.isPending || policy.isFetching) {
    return (
      <div className="container page">
        <p className="muted">Verifying claim confirmation…</p>
      </div>
    );
  }

  const confirmed =
    !policy.isError &&
    policy.data !== undefined &&
    policy.data.status === "CLAIMED" &&
    policy.data.claims.length > 0;

  if (!confirmed) {
    return <Navigate to="/policies" replace />;
  }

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
