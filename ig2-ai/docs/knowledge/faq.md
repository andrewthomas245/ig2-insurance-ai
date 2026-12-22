# Frequently asked questions

## Can I change my payment frequency after the quote is issued?

While the quote is still a draft without a policy, edit the quote to change the frequency
and the premium is recalculated. Once the policy has been issued the frequency is fixed;
create a new quote instead. Premium amounts already paid remain on the policy ledger.

## What happens if I miss a premium?

Confirming a quote records the first installment automatically. The policy stays
**Pending** until the yearly premium has been paid (an **Annual** plan's first installment
is the yearly premium, so it starts **Active** immediately). Paying the yearly premium in
full activates a pending policy automatically; paying installments beyond that is recorded
on the ledger up to the total premium for the term. Phase 1 does not automatically lapse or
expire a policy; a policy moves to **Claimed** when a claim is submitted. An administrator
can activate a pending policy manually in the admin portal; a claimed policy cannot be
reopened.

## Is the premium fixed for the whole term?

Yes. The annual premium is calculated at entry and stored with the quote. It does not change
during the term.

## Can I have more than one policy?

Yes. Each confirmed quote produces one policy. A quote can produce only one policy.

## Can I cancel a quote?

A draft quote can be deleted. Once a policy has been issued the quote can no longer be deleted
or edited; the policy lifecycle applies instead.

## What ages are accepted?

Entry ages 10 to 60. Available terms depend on age: for example, a 10-year term is not offered
above age 55 according to the current rate table.

## How is my data protected?

Passwords are hashed with BCrypt, API access uses short-lived JWTs with `CUSTOMER`/`ADMIN`
roles, and customer queries are scoped to the signed-in user. The demo uses synthetic data
only.

## Does the assistant calculate my premium?

No. The assistant can explain the result and call the pricing service, but the amount is
always produced by the deterministic premium engine from the rate table.
