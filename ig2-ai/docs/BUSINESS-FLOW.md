# IG2 Insurance — Business Flow (Phase 1)

This document describes the implemented end-to-end business flow, start to finish, with the
conditions enforced by the API and the admin portal. It is the operational companion to
[`SPEC.md`](SPEC.md); the archived 2019 project remains the product reference (see
[Relationship to the archived app](#relationship-to-the-archived-app)).

**Scope of Phase 1:** public premium calculation, customer registration/login, quotes with
1–3 beneficiaries, policy issuance, premium payment ledger, admin portal approval and manual
status override, single claim submission, and role/ownership enforcement. No real money
moves and no AI features are involved yet.

---

## 1. Actors and access

| Actor | How they authenticate | Can do |
|---|---|---|
| Public visitor | no token | Read product metadata, calculate premiums, register, log in |
| `CUSTOMER` | JWT from register/login | Own quotes, policies, payments and claims only |
| `ADMIN` | Seeded/bootstrapped account login | List all policies, approve pending policies, manually change any policy status |

- Registration always creates a `CUSTOMER` account. Any `role` field sent in the request is
  ignored.
- The JWT is stateless HS256 with claims `sub` (username), `uid`, `role` (`CUSTOMER` or
  `ADMIN`) and `exp` (default 12 hours). It is sent as `Authorization: Bearer <token>`.
- `/api/quotes/**` and `/api/policies/**` require `ROLE_CUSTOMER`.
  `/api/admin/**` requires `ROLE_ADMIN` and is additionally guarded by
  `@PreAuthorize("hasRole('ADMIN')")`. `/api/auth/me` accepts either role.
- Missing, malformed or expired JWT → `401 UNAUTHORIZED` JSON (with
  `WWW-Authenticate: Bearer`). Valid token with the wrong role → `403 FORBIDDEN` JSON.
- Customer resources are owner-scoped. Another signed-in customer receives `404 NOT_FOUND`
  for someone else's quote, policy, payments or claims (resource existence is not leaked).
- Local seeded accounts: customer **`demo / demo1234`** and admin **`admin / admin1234`**.
  Admin login redirects to `/admin`; customer login redirects to `/quotes`.

---

## 2. Entities and statuses

| Entity | Statuses | Notes |
|---|---|---|
| `Quote` | `DRAFT` → `POLICY_ISSUED` | Soft-deleted quotes have `deleted_at` set and disappear from reads/lists (stored status remains unchanged) |
| `Policy` | `PENDING`, `ACTIVE`, `CLAIMED` | `PENDING` = issued, awaiting activation; `ACTIVE` = cover active; `CLAIMED` = closed |
| `Payment` | `RECORDED` | Ledger entry only; payments never change policy status |
| `Claim` | `SUBMITTED` | One claim per policy; review statuses (`UNDER_REVIEW`, `APPROVED`, `REJECTED`, `PAID`) are deferred |

### Policy status meanings in this build

| Status | Effective / end dates | Payments | Claims | Typical way to reach it |
|---|---|---|---|---|
| `PENDING` | `null` / `null` | Allowed | Refused (`422 POLICY_NOT_ACTIVE`) | Quote confirmation; manual admin status change |
| `ACTIVE` | Set (`effectiveDate`, `endDate = effectiveDate + termYears`) | Allowed | Allowed (`Maturity` only when fully paid) | Admin approval endpoint; manual admin status change |
| `CLAIMED` | Preserved (may be set when previously Active; may be `null` if set manually from Pending) | Refused (`422 POLICY_CLAIMED`) | Refused: second claim `409 CLAIM_EXISTS`, otherwise `422 POLICY_NOT_ACTIVE` | Claim submission; manual admin status change |

---

## 3. End-to-end flow

```text
Public calculator
      │
      ▼
Register / Login ──► CUSTOMER JWT                  ADMIN login ──► ADMIN JWT
      │                                                                 │
      ▼                                                                 │
Create DRAFT quote (1–3 beneficiaries)                                 │
      │                                                                 │
      ├── Edit / soft-delete while no policy exists                     │
      │                                                                 │
      ▼                                                                 │
Confirm quote ──► quote POLICY_ISSUED + policy PENDING (no dates, no payment)
      │                                                                 │
      ├── Record premium payments (allowed PENDING or ACTIVE; status never changes)
      │                                                                 │
      │                                     Admin portal /api/admin/** ◄┘
      │                                     ├─ Approve PENDING → ACTIVE (sets dates)
      │                                     └─ Manually set PENDING / ACTIVE / CLAIMED
      ▼
Policy ACTIVE ──► Submit one claim (Death / Permanently Disabled / Maturity)
      │              Maturity requires totalPaid = totalPremium
      ▼
Claim SUBMITTED + policy CLAIMED (closed to further payments and claims)
```

---

## 4. Step-by-step conditions

### Step 1 — Public product and premium calculation

**`GET /api/products`** returns product `ENDOWMENT` (“Short-Term Endowment Life”):

- terms: **5, 7, 10 years**;
- payment frequencies: `MONTHLY`, `QUARTERLY`, `SEMI_ANNUAL`, `ANNUAL`;
- metadata age range 10–60, currency `MMK`.

**`POST /api/products/premium`** accepts `{ productCode, age, termYears, sumInsured }`:

| Condition | Result |
|---|---|
| Bean-validation failure (`productCode` blank, `age` outside 0–100, `termYears` outside 1–30, `sumInsured` outside 1,000,000–50,000,000 or more than 2 decimals) | `400 VALIDATION_FAILED` |
| `productCode` is not `ENDOWMENT` | `422 UNKNOWN_PRODUCT` |
| No `premium_rate` row for `(productCode, termYears, ageMin ≤ age ≤ ageMax)` | `422 NO_RATE_FOR_BAND` |
| Valid band | `200 PremiumBreakdown` |

Premium formulas (`BigDecimal`, scale 2, `HALF_UP`):

- `annualPremium = sumInsured × annualRate`
- `monthlyPremium = annualPremium / 12`, `quarterlyPremium = annualPremium / 4`,
  `semiAnnualPremium = annualPremium / 2`
- `totalPremium = annualPremium × termYears`

Rate bands cover term 5 ages 10–60, term 7 ages 10–58, term 10 ages 10–55. A combination
can pass product age metadata and still return `NO_RATE_FOR_BAND` (for example term 10 at
age 60).

### Step 2 — Register or log in

**`POST /api/auth/register`** — public, `201 AuthResponse`:

| Field | Conditions | Failure |
|---|---|---|
| `username` | 3–30 chars, only `A-Z a-z 0-9 _`, unique case-insensitive | `400 VALIDATION_FAILED` / `409 USERNAME_TAKEN` |
| `email` | valid email, ≤ 255 chars, unique case-insensitive, stored lowercase | `400 VALIDATION_FAILED` / `409 EMAIL_TAKEN` |
| `password` | 8–72 chars, at least one letter and one digit; stored BCrypt-hashed | `400 VALIDATION_FAILED` |

The created account is always `CUSTOMER`; the response includes `token`, `tokenType`,
`expiresAt` and `user { id, username, email, role }`.

**`POST /api/auth/login`** — public, `200 AuthResponse`:

- matches username case-insensitively and verifies the password hash;
- bad username/password or disabled account → `401 UNAUTHORIZED`;
- works for both `CUSTOMER` and `ADMIN`.

**Route guards:** `/admin` is `ADMIN` only; `/quotes`, `/quotes/new`,
`/quotes/:id/edit`, `/policies` are `CUSTOMER` only; a signed-in user opening the other
role's page is redirected to their own home. The SPA keeps the token in `localStorage` under
`ig2.token` for demo simplicity.

### Step 3 — Create a draft quote

**`POST /api/quotes`** — `CUSTOMER`, `201 QuoteDetail`, status `DRAFT`.

Required and validated fields:

| Area | Conditions |
|---|---|
| Product/cover | `productCode` `ENDOWMENT`; `termYears` and `sumInsured` within FR-2 limits; `paymentFrequency` one of the four enum values (`400 VALIDATION_FAILED` / `MALFORMED_REQUEST` when invalid) |
| Insured | `insuredName`, `gender` (`MALE`/`FEMALE`/`OTHER`), optional `fatherName`, `dateOfBirth` in the past, `nrc`, `occupation`, `contactPhone` |
| Address | `residenceNo`, `roadStreet`, `township`, `city` all required |
| Beneficiaries | **1–3** entries, order preserved. Each requires `name` and `relationship`; `gender`, `nrc`, `phone`, `address` optional |
| Relationship values | `Spouse`, `Child`, `Parent`, `Grandparent`, `Sibling`, `Cousin`, `Pibling`, `Nibling`, `Friend` — anything else → `400 VALIDATION_FAILED` |
| Pricing | age at entry derived from DOB to today UTC; premium engine runs and snapshots `annualRate`, `annualPremium`, `installmentPremium` and `totalPremium` |

Empty beneficiary list, more than 3 beneficiaries, unknown relationship, future DOB,
sum-insured bounds and unknown products all fail before anything is saved.

### Step 4 — Manage draft quotes

| Action | Endpoint | Conditions / order of checks | Result |
|---|---|---|---|
| List | `GET /api/quotes` | Owner's non-deleted quotes, newest first | `200 QuoteSummary[]` including beneficiaries |
| Detail | `GET /api/quotes/{id}` | Owner only; another user → `404 NOT_FOUND` | `200 QuoteDetail` with optional `policy` ref |
| Edit | `PUT /api/quotes/{id}` | Owner (`404`) → **policy exists? `422 QUOTE_HAS_POLICY`** → **not `DRAFT`? `422 QUOTE_NOT_DRAFT`** | `200 QuoteDetail`; recalculates premium, replaces beneficiaries/address, quote stays `DRAFT` |
| Delete | `DELETE /api/quotes/{id}` | Owner (`404`) → **policy exists? `422 QUOTE_HAS_POLICY`** → **not `DRAFT`? `422 QUOTE_NOT_DRAFT`** | `204`; sets `deleted_at` (soft delete), `GET`/lists then return `404`/hide it |
| Confirm | `POST /api/quotes/{id}/confirm` | Owner (`404`) → **policy exists? `409 POLICY_EXISTS`** → **not `DRAFT`? `422 QUOTE_NOT_DRAFT`** | `201 PolicySummary` (`PENDING`) |

The policy check is deliberately evaluated **before** the draft-status check for edit,
delete and confirm, so a quote that already has a policy always reports `QUOTE_HAS_POLICY`
(edit/delete) or `POLICY_EXISTS` (confirm).

### Step 5 — Policy issuance (confirm quote)

On a successful confirm, in one transaction:

1. Exactly one `Policy` is created for the quote (`quote_id` unique):
   - `policyNumber = IG2-<UTC year>-<8 uppercase hex chars>`;
   - `status = PENDING`;
   - `annualPremium` copied from the quote's premium snapshot;
   - `effectiveDate = null`, `endDate = null`.
2. The quote status becomes `POLICY_ISSUED`.
3. **No payment is recorded automatically** — `totalPaid` starts at 0. The customer records
   payments explicitly afterwards (Step 6).
4. Response is `201 PolicySummary` with `totalPaid = 0`.

Repeating confirm after issuance returns `409 POLICY_EXISTS` (checked first). Confirming a
deleted/foreign/unknown quote returns `404 NOT_FOUND`.

### Step 6 — Premium payments (ledger only)

**`POST /api/policies/{id}/payments`** — `CUSTOMER` owner, `201 PaymentDto`.

Checks in service order:

1. Policy exists and belongs to the current customer, otherwise `404 NOT_FOUND`.
2. Policy status is `CLAIMED` → `422 POLICY_CLAIMED` (“no further premiums are accepted”).
3. `totalPaid ≥ totalPremium` → `422 POLICY_FULLY_PAID` (“premium in full already paid”).
4. `remaining = totalPremium − totalPaid`; `minimum = min(10,000, remaining)`.
   - `amount < minimum` → `422 PAYMENT_BELOW_MINIMUM`
   - `amount > remaining` → `422 PAYMENT_EXCEEDS_BALANCE`
5. Duplicate `reference` anywhere in the ledger → `409 DUPLICATE_REFERENCE`.
6. Otherwise save a `Payment` with status `RECORDED`, `paidAt = now (UTC)`.

DTO validation (`400 VALIDATION_FAILED`): `amount` at least `0.01`, at most 12 integer
digits and 2 decimals; `method` one of `KBZ`, `AYA`, `CB`, `AGD`; `reference` non-blank,
at most 80 chars. The SPA trims `reference`, pre-fills the next `installmentPremium`
clamped to `[min(10,000, remaining), remaining]` and disables submit when invalid.

**Status rule:** payments are accepted only while status is `PENDING` or `ACTIVE`.
Recording a payment **never changes status or dates** — even when `totalPaid` reaches the
annual premium or the total premium. Only an admin action can move the policy status.
Total paid is always recomputed as the sum of payment amounts.

List payments: `GET /api/policies/{id}/payments` — owner only, newest first.

### Step 7 — Admin portal: approval and manual status override

Admin endpoints require a valid `ADMIN` JWT.

**List policies** — `GET /api/admin/policies` → `200 AdminPolicySummary[]`:

- all policies, **pending first**, then newest first;
- each row includes policy summary fields plus `quoteId`, `ownerUsername`, `ownerEmail`,
  `totalPaid` and `totalPremium`.

**Approve a pending policy** — `POST /api/admin/policies/{id}/approve`:

| Condition | Result |
|---|---|
| Policy exists | otherwise `404 NOT_FOUND` |
| Invalid UUID path | `400 MALFORMED_REQUEST` |
| Current status must be `PENDING` | otherwise `422 POLICY_NOT_PENDING` (for example a second approval) |
| Success | `200 AdminPolicySummary`, `status = ACTIVE`, `effectiveDate = today (UTC)`, `endDate = effectiveDate + quote.termYears` |

**Manually change status** — `PATCH /api/admin/policies/{id}/status` with body
`{ "status": "PENDING" | "ACTIVE" | "CLAIMED" }`:

This endpoint replaces the archived project's manual `policies.policystatus` database edit.
Any target status is accepted from any current status; the call is idempotent for the same
status.

| Target status | Columns updated | Effect on customer actions |
|---|---|---|
| `PENDING` | `status = PENDING`; `effectiveDate = null`; `endDate = null` | Payments allowed; claims refused `422 POLICY_NOT_ACTIVE` |
| `ACTIVE` | `status = ACTIVE`; if `effectiveDate` is `null`, set `effectiveDate = today (UTC)` and `endDate = effectiveDate + termYears`; else if only `endDate` is `null`, fill `endDate = effectiveDate + termYears`; existing dates are preserved | Payments allowed; claims allowed (one per policy, `Maturity` only if fully paid) |
| `CLAIMED` | `status = CLAIMED`; existing effective/end dates are preserved; **no claim record is created** | Payments refused `422 POLICY_CLAIMED`; claims refused (no claim row → `422 POLICY_NOT_ACTIVE`; existing claim row → `409 CLAIM_EXISTS`) |

Additional rules:

- Manual override does not delete payments or claims, and does not create a claim. If a
  policy already has a claim record, moving it back to `ACTIVE` still blocks another claim
  with `409 CLAIM_EXISTS`.
- A manually `CLAIMED` policy has no claim history entry; moving it back to `ACTIVE` or
  `PENDING` reopens those statuses, but it still takes a normal customer claim to create a
  `Claim` row.
- Validation/errors: missing `status` → `400 VALIDATION_FAILED`; unknown status value or
  malformed body → `400 MALFORMED_REQUEST`; invalid UUID → `400 MALFORMED_REQUEST`; unknown
  policy → `404 NOT_FOUND`; `CUSTOMER` token → `403 FORBIDDEN`; no token → `401 UNAUTHORIZED`.

**SPA `/admin`:** filters Pending / All / Active / Claimed with counts; pending cards show
**Approve policy**; every card has a **Change status** dropdown (`Pending`, `Active`,
`Claimed`) and **Update status** button. The customer/owner details, annual premium,
installment premium, total paid/premium and cover dates are shown on each card.

### Step 8 — Submit the single claim

**`POST /api/policies/{id}/claims`** — `CUSTOMER` owner, `201 ClaimDto`.

Checks in service order:

1. Policy exists and belongs to the customer → otherwise `404 NOT_FOUND`.
2. A claim already exists for this policy → `409 CLAIM_EXISTS` (“one claim per policy”).
3. Policy status is not `ACTIVE` → `422 POLICY_NOT_ACTIVE`
   (so `PENDING` and manually `CLAIMED` policies cannot be claimed).
4. Request `reason` must be one of `Death`, `Permanently Disabled`, `Maturity`
   (otherwise `400 VALIDATION_FAILED`; blank → validation).
5. If `reason = Maturity`, `totalPaid` must be at least `totalPremium`
   (fully paid), otherwise `422 CLAIM_NOT_ELIGIBLE`. `Death` and `Permanently Disabled`
   are accepted on any `ACTIVE` policy regardless of paid amount (Maturity is the only
   paid-in-full gate; the legacy annual-premium gate is not implemented in this phase).
6. On success: create `Claim` with `status = SUBMITTED`, `submittedAt = now (UTC)`; set
   policy `status = CLAIMED` in the same transaction.

After success:

- further payments → `422 POLICY_CLAIMED`;
- further claims → `409 CLAIM_EXISTS`;
- the SPA shows the policy as Claimed and hides payment/claim actions;
- claim review transitions (`UNDER_REVIEW`, `APPROVED`, `REJECTED`, `PAID`) are not driven
  by endpoints yet; `reviewedAt`, `approvedAmount`, `decisionNote` stay `null`.

List claims: `GET /api/policies/{id}/claims` — owner only, newest first (0 or 1 row).

### Step 9 — Closed/terminal state

Once a claim is submitted, the customer's policy is `CLAIMED` and closed to further premium
payments and claims. There is no automatic lapse, expiry, cancellation or refund in
Phase 1. An admin can still manually override status through the admin endpoint.

---

## 5. Policy state transition table

| From | Trigger | To | Date behaviour | Additional effect |
|---|---|---|---|---|
| — | Confirm draft quote | `PENDING` | both `null` | Quote becomes `POLICY_ISSUED`; no payment recorded |
| `PENDING` | `POST /api/admin/policies/{id}/approve` | `ACTIVE` | `today UTC` and `+termYears` | only if current status is `PENDING`; else `422 POLICY_NOT_PENDING` |
| any | `PATCH /api/admin/policies/{id}/status` → `PENDING` | `PENDING` | both cleared | manual override |
| any | `PATCH /api/admin/policies/{id}/status` → `ACTIVE` | `ACTIVE` | fill missing dates; preserve existing | manual override |
| any | `PATCH /api/admin/policies/{id}/status` → `CLAIMED` | `CLAIMED` | preserve existing | manual override; no claim row created |
| `ACTIVE` | `POST /api/policies/{id}/claims` (valid) | `CLAIMED` | preserve existing | Creates `Claim` (`SUBMITTED`) |
| `PENDING` / `ACTIVE` | Record payment | unchanged | unchanged | Adds `Payment` (`RECORDED`) |

Not allowed by customer actions: paying on `CLAIMED`; claiming on non-`ACTIVE`; second
claim; editing/deleting a quote with a policy or confirming a non-draft quote; payments
changing status.

---

## 6. Authorization and ownership matrix

| Endpoint group | Public | `CUSTOMER` (owner) | `CUSTOMER` (other user) | `ADMIN` |
|---|---|---|---|---|
| Auth register/login, product info, premium calculator | allowed | allowed | — | allowed |
| `/api/auth/me` | `401` | own user | — | own user |
| `/api/quotes/**` | `401` | allowed per flow | `404` | `403` |
| `/api/policies/**` (customer resources) | `401` | allowed per flow | `404` | `403` |
| `/api/admin/policies/**` | `401` | `403` | `403` | allowed |

`401 UNAUTHORIZED` and `403 FORBIDDEN` are JSON `application/problem+json` responses;
validation errors use `400 VALIDATION_FAILED` with an `errors` field map; malformed JSON,
invalid enum values or bad UUIDs use `400 MALFORMED_REQUEST`.

---

## 7. Key error codes

| HTTP | `code` | Condition |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Bean-validation failure (field bounds, missing required field, invalid claim type/relationship, etc.) |
| 400 | `MALFORMED_REQUEST` | Unparseable body, invalid enum in JSON (for example unknown policy status/method), bad UUID path |
| 401 | `UNAUTHORIZED` | Bad login credentials, missing/invalid/expired JWT |
| 403 | `FORBIDDEN` | Authenticated but wrong role (`CUSTOMER` calling admin endpoints; `ADMIN` calling customer endpoints) |
| 404 | `NOT_FOUND` | Unknown or not-owned quote/policy/payment/claim; unknown endpoint |
| 405 | `METHOD_NOT_ALLOWED` | Unsupported HTTP method for an existing path |
| 409 | `USERNAME_TAKEN`, `EMAIL_TAKEN` | Registration conflict |
| 409 | `POLICY_EXISTS` | Confirming a quote that already has a policy |
| 409 | `CLAIM_EXISTS` | Second claim on a policy (including after an admin override back to `ACTIVE`) |
| 409 | `DUPLICATE_REFERENCE` | Payment reference already used |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Request content type is not JSON |
| 422 | `UNKNOWN_PRODUCT`, `NO_RATE_FOR_BAND` | Premium calculation failures |
| 422 | `QUOTE_HAS_POLICY` | Edit/delete quote that already has a policy |
| 422 | `QUOTE_NOT_DRAFT` | Confirm/edit/delete a non-draft quote without a policy |
| 422 | `POLICY_NOT_PENDING` | `POST .../approve` when status is not `PENDING` |
| 422 | `POLICY_CLAIMED` | Payment on a `CLAIMED` policy |
| 422 | `POLICY_FULLY_PAID` | Payment when `totalPaid >= totalPremium` |
| 422 | `PAYMENT_BELOW_MINIMUM`, `PAYMENT_EXCEEDS_BALANCE` | Payment below/above allowed amount |
| 422 | `POLICY_NOT_ACTIVE` | Claim on a non-`ACTIVE` policy |
| 422 | `CLAIM_NOT_ELIGIBLE` | `Maturity` claim before total premium is paid in full |

---

## 8. Worked example

Product `ENDOWMENT`, age 30, term 10, sum insured `50,000,000`, annual rate `0.086400`:

- `annualPremium = 4,320,000.00`
- `monthlyPremium = 360,000.00`, `quarterlyPremium = 1,080,000.00`,
  `semiAnnualPremium = 2,160,000.00`
- `totalPremium = 43,200,000.00`

Happy path:

1. Register `customer1`, log in, create a draft quote with 1–3 beneficiaries, confirm it.
   Result: policy `PENDING`, `totalPaid = 0`, dates `null`, quote `POLICY_ISSUED`.
2. Record a payment of `4,320,000.00` (`KBZ`, unique reference) while `PENDING`.
   Result: `201`, `totalPaid = 4,320,000.00`, policy **still `PENDING`**.
3. Admin signs in to `/admin` and approves the policy (`POST .../approve`).
   Result: status `ACTIVE`, `effectiveDate = today UTC`, `endDate = today + 10 years`.
4. Customer submits a `Death` claim (`POST /api/policies/{id}/claims`).
   Result: `201` `SUBMITTED`; policy becomes `CLAIMED`; further payment → `422 POLICY_CLAIMED`;
   further claim → `409 CLAIM_EXISTS`.
5. Alternatively, a `Maturity` claim on an `ACTIVE` policy before
   `totalPaid = 43,200,000.00` → `422 CLAIM_NOT_ELIGIBLE`; once fully paid it is accepted
   and the policy becomes `CLAIMED`.

Manual override examples (admin portal):

- Admin changes the `PENDING` policy to `ACTIVE` via the status dropdown → dates filled;
  customer can claim or pay.
- Admin changes an `ACTIVE` policy to `PENDING` → dates cleared; customer can still pay but
  cannot claim until it is `ACTIVE` again.
- Admin changes a policy to `CLAIMED` → payments blocked and claims blocked; no claim record
  is created until the customer actually submits one after a later `ACTIVE` override.

---

## 9. Relationship to the archived app

The archived 2019 project (Spring Boot 2 + JSF) is the product reference. Its final code had
three policy statuses (`Pending`, `Active`, `Claimed`) stored in `policies.policystatus`,
with no admin role. The claim status check in `ClaimController.getToClaim()` rejected
`Pending` and required the yearly premium to be fully paid; `Active` was originally set only
by manually editing the status column, before automatic activation logic was added on
2020-03-03/04. In this rebuild that manual column change is replaced by the admin portal
status override (`PATCH /api/admin/policies/{id}/status`), while the normal path remains
explicit admin approval.

Deliberate/deferred differences in Phase 1 (not silently applied):

| Archived behaviour | This rebuild |
|---|---|
| No admin role; any authenticated user could access `/user/**` | `CUSTOMER` / `ADMIN` roles + owner-scoped queries |
| Policy creation recorded the first installment and could auto-activate when first payment ≥ yearly premium | No automatic first payment; payments never change status; admin activates |
| Payments reaching the yearly premium auto-activated the policy and set dates | Only admin approval or manual status override sets `ACTIVE`; dates set/filled by admin action |
| Claim required annual premium fully paid **and** status not `Pending`; `Maturity` only at full total | Claim requires `ACTIVE`; `Maturity` requires total paid in full; annual-premium gate not restored yet |
| Claim required a drawn signature | Signature capture deferred (`signatureKey` reserved) |
| Single beneficiary per quote, one shared key for quote/address/beneficiary | Embedded address + 1–3 ordered beneficiaries per quote |
| `double` money, `java.util.Date`, MySQL | `BigDecimal`, `java.time`, PostgreSQL/Flyway (H2 `local` profile) |

The remaining legacy-parity items (automatic first installment, auto-activation on payment,
annual-premium claim gate) are intentionally deferred for now.
