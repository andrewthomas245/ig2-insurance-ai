# Short-Term Endowment Life — product guide

## What it is

A savings-linked life insurance plan. The policy pays the sum insured if the insured dies
during the term, and pays the endowment benefit at maturity if they survive. Premiums are
level for the chosen term.

## Eligibility

- Entry age: 10 to 60 years.
- Terms: 5, 7 or 10 years.
- Minimum sum insured: 1,000,000 MMK; sums are quoted in MMK.
- The premium rate depends on entry age, term and the rate band in force at quotation.

## Premium payment frequencies

| Frequency | Payments per year |
|---|---|
| Monthly | 12 |
| Quarterly | 4 |
| Semi-annual | 2 |
| Annual | 1 |

Installments are the annual premium divided by the frequency, rounded to two decimal places.
The total payable over the term is the annual premium multiplied by the term in years.

## How the premium is calculated

1. Find the rate band matching product, term and age at entry.
2. Annual premium = sum insured × annual rate, rounded half-up to two decimals.
3. Installment premium = annual premium ÷ payments per year.
4. Total premium = annual premium × term.

If no rate band exists for the combination (for example age 61, or term 10 at age 57), the
quote is rejected with `NO_RATE_FOR_BAND`. The application never returns a zero premium.

## Policy status

- **Pending** — the quote has been confirmed and a policy number issued; cover has not started.
- **Active** — at least one full annual premium has been paid; effective and end dates are set.
- **Claimed** — a claim has been approved and the policy is being settled.
- **Lapsed** — premiums were not maintained.
- **Expired** — the term ended.

## Beneficiary

A beneficiary must be named at quotation. The beneficiary receives the benefit on death of
the insured. Address and beneficiary details are held as part of the quote record.
