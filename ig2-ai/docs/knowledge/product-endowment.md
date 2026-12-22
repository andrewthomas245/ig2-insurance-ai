# Short-Term Endowment Life — product guide

## What it is

A savings-linked life insurance plan. The policy pays the sum insured if the insured dies
during the term, and pays the endowment benefit at maturity if they survive. Premiums are
level for the chosen term.

## Eligibility

- Entry age: 10 to 60 years.
- Terms: 5, 7 or 10 years.
- Minimum sum insured: 1,000,000 MMK; maximum sum insured: 50,000,000 MMK; sums are quoted in MMK.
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

- **Pending** — the quote has been confirmed and a policy number issued; cover has not
  started. Paying the yearly premium activates it automatically (an annual first
  installment activates it at issue), and an administrator can also activate a pending
  policy manually.
- **Active** — cover is active; effective and end dates are set. Further payments never
  change an active policy's status or dates.
- **Claimed** — a claim has been submitted; the policy is closed to further payments and
  claims and cannot be reopened by an administrator.

Payments can be made as installments (for example monthly, quarterly or semi-annually) up
to the total premium for the term, using KBZ, AYA, CB or AGD, with a minimum payment of
10,000 MMK (or the remaining balance when it is smaller) and a maximum of the amount left
to pay. The first installment is recorded when the quote is confirmed. Recording payments
activates a pending policy once the yearly premium is fully paid, and payments never
change an already active policy's dates. Claims require an active policy with the yearly
premium paid in full.

## Beneficiary

One to three beneficiaries may be named at quotation. Each beneficiary has a relationship
to the insured chosen from Spouse, Child, Parent, Grandparent, Sibling, Cousin, Pibling,
Nibling or Friend. The beneficiary receives the benefit on death of the insured.
Beneficiary details are held as part of the quote record, in the order entered.
