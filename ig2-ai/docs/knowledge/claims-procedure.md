# Claims procedure

## The single-claim rule

A policy can be claimed **once**. Submitting a claim immediately moves the policy to
**Claimed**, closes it to further claims and premium payments, and cannot be undone by the
customer in the application (only an administrator can manually override the status in the
admin portal). Make sure all premium payments you intend to make are recorded first.

## When a claim can be submitted

- The policy status must be **Active** (approved by an administrator in the admin
  portal, or set to Active through the admin status override). A pending policy cannot be
  claimed.
- If the policy is not yet **Claimed**, the claim types offered are:

| Claim type | When it can be chosen |
|---|---|
| Death | While the policy is Active. |
| Permanently Disabled | While the policy is Active. |
| Maturity | Only when the total premium for the term has been paid in full. |

## Steps

1. Sign in and open **Policies**.
2. On the active policy choose **Submit claim**.
3. Choose the **Claim type** (`Death`, `Permanently Disabled`, or `Maturity`) and confirm.
4. The claim is recorded with status **Submitted** and the policy status becomes
   **Claimed**.
5. Further premium payments and further claims are rejected for that policy.

A separate assessor review workflow (Under review / Approved / Rejected / Paid) is planned
for a later phase; the application does not present those steps in Phase 1.

## Information required

- Policy number and insured name.
- The claim type (Death, Permanently Disabled, or Maturity).
- Supporting documents (for example a medical or death certificate) are handled by the
  planned document-intake phase.

## Payment of premiums after a claim

Once a policy is **Claimed**, further premium payments are not accepted (`POLICY_CLAIMED`).
If the policy is still pending — or has not been set to Active by an administrator — it
cannot be claimed. Partial payments toward the total term premium are allowed while the
policy is pending or active, up to the amount left to pay; paying the annual premium does
not change the status, only an admin action (approval or status override) does.

## Timelines

A claim stores its submission time and policy closure; review/decision timestamps are
reserved for the later assessor workflow.
