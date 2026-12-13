# Frequently asked questions

## Can I change my payment frequency after the quote is issued?

The frequency is part of the quote snapshot. Changing it requires a new quote. Premium
amounts already paid remain on the policy ledger.

## What happens if I miss a premium?

A policy stays **Pending** until a full annual premium has been received. Once active, missed
installments are tracked on the ledger; persistent non-payment leads to **Lapsed** status.
Cover is not backdated.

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

Passwords are hashed with BCrypt, API access uses short-lived JWTs, and every query is scoped
to the signed-in user. The demo uses synthetic data only.

## Does the assistant calculate my premium?

No. The assistant can explain the result and call the pricing service, but the amount is
always produced by the deterministic premium engine from the rate table.
