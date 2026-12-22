# IG2 Insurance — Business Flow (Phase 1)

This document describes the implemented end-to-end business flow, start to finish, with the
conditions enforced by the API and the admin portal. It is the operational companion to
[`SPEC.md`](SPEC.md); the archived 2019 project remains the product reference (see
[Relationship to the archived app](#relationship-to-the-archived-app)).

**Scope of Phase 1:** public premium calculation, customer registration/login, quotes with
1–3 beneficiaries, policy issuance with automatic first installment, premium payment ledger,
legacy annual-premium activation, admin manual status change, single claim submission, and
role/ownership enforcement. No real money moves and no AI features are involved yet.

---

## 1. Actors and access

| Actor | How they authenticate | Can do |
|---|---|---|
| Public visitor | no token | Read product metadata, calculate premiums, register, log in |
| `CUSTOMER` | JWT from register/login | Own quotes, policies, payments and claims only |
| `ADMIN` | Seeded/bootstrapped account login | List all policies and manually change any policy status |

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
| `Policy` | `PENDING`, `ACTIVE`, `CLAIMED` | `PENDING` = issued, cover not started; `ACTIVE` = cover active; `CLAIMED` = closed |
| `Payment` | `RECORDED` | Ledger entry only; premiums activate the policy under the legacy annual rule |
| `Claim` | `SUBMITTED` | One claim per policy; review statuses (`UNDER_REVIEW`, `APPROVED`, `REJECTED`, `PAID`) are deferred |

### Policy status meanings in this build

| Status | Effective / end dates | Payments | Claims | Typical way to reach it |
|---|---|---|---|---|
| `PENDING` | `null` / `null` | Allowed | Refused (`422 POLICY_NOT_ACTIVE`) | Non-annual quote confirmation; manual admin status change |
| `ACTIVE` | Set (`effectiveDate`, `endDate = effectiveDate + termYears`) | Allowed | Allowed once yearly premium is paid (`Death` / `Permanently Disabled`); `Maturity` also needs total premium paid | Annual quote confirmation; payments reaching the yearly premium; manual admin status change |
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
Confirm quote (+ payment method)                                        │
  ├─ quote POLICY_ISSUED                                                │
  ├─ policy PENDING (dates null)                                        │
  ├─ first installment payment recorded (amount = installmentPremium)   │
  └─ if first installment ≥ annual premium → policy ACTIVE (dates set) │
      │                                                                 │
      ├── Record further premium payments                               │
      │     └─ when totalPaid reaches annual premium → PENDING becomes ACTIVE
      │                                                                 │
      │                                     Admin portal /api/admin/** ◄┘
      │                                     ├─ list all policies
      │                                     └─ manually set PENDING / ACTIVE / CLAIMED
      ▼
Policy ACTIVE + yearly premium paid
      ├─ Death / Permanently Disabled claim
      └─ Maturity (only when totalPaid = totalPremium)
      │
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
| Confirm | `POST /api/quotes/{id}/confirm` | Owner (`404`) → **policy exists? `409 POLICY_EXISTS`** → **not `DRAFT`? `422 QUOTE_NOT_DRAFT`** → valid `paymentMethod` | `201 PolicySummary`; first installment recorded; status `PENDING` or `ACTIVE` |

The policy check is deliberately evaluated **before** the draft-status check for edit,
delete and confirm, so a quote that already has a policy always reports `QUOTE_HAS_POLICY`
(edit/delete) or `POLICY_EXISTS` (confirm).

### Step 5 — Policy issuance (confirm quote)

**`POST /api/quotes/{id}/confirm`** requires body
`{ "paymentMethod": "KBZ" | "AYA" | "CB" | "AGD" }` (`@NotNull`; missing body →
`400 MALFORMED_REQUEST`, missing/invalid method → `400 VALIDATION_FAILED` /
`400 MALFORMED_REQUEST`).

On a successful confirm, in one transaction:

1. Exactly one `Policy` is created for the quote (`quote_id` unique):
   - `policyNumber = IG2-<UTC year>-<8 uppercase hex chars>`;
   - initial `status = PENDING`;
   - `annualPremium` copied from the quote's premium snapshot;
   - `effectiveDate = null`, `endDate = null`.
2. **First installment recorded automatically** (legacy “Buy Policy” rule):
   - `Payment`: `amount = quote.installmentPremium`, `method = paymentMethod`,
     `status = RECORDED`, `reference = FIRST-<policyNumber>`, `paidAt = now (UTC)`.
3. If the first installment is **≥ `annualPremium`** (i.e. an `ANNUAL` plan, where
   `installmentPremium = annualPremium`), the policy immediately becomes **`ACTIVE`** with
   `effectiveDate = today (UTC)` and `endDate = effectiveDate + termYears`.
   For monthly/quarterly/semi-annual plans it stays **`PENDING`** with `null` dates.
4. The quote status becomes `POLICY_ISSUED`.
5. Response is `201 PolicySummary` with `totalPaid = quote.installmentPremium` and the
   resulting status/dates (`ACTIVE` with dates with an annual plan, otherwise `PENDING`).

Repeating confirm after issuance returns `409 POLICY_EXISTS` (checked first, before body
processing is not relevant to the exception order). Confirming a deleted/foreign/unknown
quote returns `404 NOT_FOUND`.

### Step 6 — Premium payments (ledger + legacy activation)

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

**Activation rule (legacy):** after saving the payment, if the policy is `PENDING` and the
new `totalPaid` is **≥ `annualPremium`**, the policy becomes **`ACTIVE`** with
`effectiveDate = today (UTC)` and `endDate = effectiveDate + termYears`. If the policy is
already `ACTIVE` or still below the yearly premium, status/dates are unchanged. Paying
more after activation (up to the total premium) never changes status or dates.

List payments: `GET /api/policies/{id}/payments` — owner only, newest first.

### Step 7 — Admin portal: manual status change only

Admin endpoints require a valid `ADMIN` JWT. There is no approval endpoint; the admin
flow is limited to viewing policies and changing a policy's status manually, mirroring
the archived project's manual `policystatus` column edit.

**List policies** — `GET /api/admin/policies` → `200 AdminPolicySummary[]`:

- all policies, **pending first**, then newest first;
- each row includes policy summary fields plus `quoteId`, `ownerUsername`, `ownerEmail`,
  `totalPaid` and `totalPremium`.

**Manually change status** — `PATCH /api/admin/policies/{id}/status` with body
`{ "status": "PENDING" | "ACTIVE" | "CLAIMED" }`:

Any target status is accepted from any current status; the call is idempotent for the same
status. Payments and claims are not created or deleted.

| Target status | Columns updated | Effect on customer actions |
|---|---|---|
| `PENDING` | `status = PENDING`; `effectiveDate = null`; `endDate = null` | Payments allowed (next payment reaching the annual premium auto-activates); claims refused `422 POLICY_NOT_ACTIVE` |
| `ACTIVE` | `status = ACTIVE`; if `effectiveDate` is `null`, set `effectiveDate = today (UTC)` and `endDate = effectiveDate + termYears`; else if only `endDate` is `null`, fill `endDate = effectiveDate + termYears`; existing dates are preserved | Payments allowed; claims allowed only once total paid ≥ `annualPremium` (one per policy, `Maturity` only if fully paid) |
| `CLAIMED` | `status = CLAIMED`; existing effective/end dates are preserved; **no claim record is created** | Payments refused `422 POLICY_CLAIMED`; claims refused `422 POLICY_NOT_ACTIVE` (or `409 CLAIM_EXISTS` when a claim row already exists) |

Additional rules:

- Existing claim records still block new claims (`409 CLAIM_EXISTS`) even after moving the
  policy back to `ACTIVE`.
- A manually `CLAIMED` policy has no claim history entry; moving it back to `ACTIVE` or
  `PENDING` reopens those statuses, but it still takes a normal customer claim to create a
  `Claim` row.
- Validation/errors: missing `status` → `400 VALIDATION_FAILED`; unknown status value or
  malformed body → `400 MALFORMED_REQUEST`; invalid UUID → `400 MALFORMED_REQUEST`; unknown
  policy → `404 NOT_FOUND`; `CUSTOMER` token → `403 FORBIDDEN`; no token → `401 UNAUTHORIZED`.
- The removed approval path `POST /api/admin/policies/{id}/approve` returns `404 NOT_FOUND`.

**SPA `/admin`:** filters Pending / All / Active / Claimed with counts; every card has a
**Change status** dropdown (`Pending`, `Active`, `Claimed`) and **Update status** button.
The customer/owner details, annual premium, installment premium, total paid/premium and
cover dates are shown on each card.

### Step 8 — Submit the single claim

**`POST /api/policies/{id}/claims`** — `CUSTOMER` owner, `201 ClaimDto`.

Checks in service order:

1. Policy exists and belongs to the customer → otherwise `404 NOT_FOUND`.
2. A claim already exists for this policy → `409 CLAIM_EXISTS` (“one claim per policy”).
3. Policy status is not `ACTIVE` → `422 POLICY_NOT_ACTIVE`
   (so `PENDING` and manually `CLAIMED` policies cannot be claimed).
4. Request `reason` must be one of `Death`, `Permanently Disabled`, `Maturity`
   (otherwise `400 VALIDATION_FAILED`; blank → validation).
5. **Legacy yearly-premium gate:** `totalPaid` must be at least `annualPremium`
   (the yearly premium), otherwise `422 ANNUAL_PREMIUM_UNPAID`. This applies to every claim
   type.
6. If `reason = Maturity`, `totalPaid` must also be at least `totalPremium`
   (fully paid), otherwise `422 CLAIM_NOT_ELIGIBLE`. `Death` and `Permanently Disabled`
   are accepted on any `ACTIVE` policy once the yearly premium is paid.
7. On success: create `Claim` with `status = SUBMITTED`, `submittedAt = now (UTC)`; set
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
| — | Confirm draft quote (with `paymentMethod`) | `PENDING` | both `null` | Quote becomes `POLICY_ISSUED`; first installment `Payment` recorded; if installment ≥ annual premium → immediately `ACTIVE` with dates |
| `PENDING` | Record payment making `totalPaid ≥ annualPremium` | `ACTIVE` | `today UTC` and `+termYears` | Legacy auto-activation |
| any | `PATCH /api/admin/policies/{id}/status` → `PENDING` | `PENDING` | both cleared | manual admin change |
| any | `PATCH /api/admin/policies/{id}/status` → `ACTIVE` | `ACTIVE` | fill missing dates; preserve existing | manual admin change |
| any | `PATCH /api/admin/policies/{id}/status` → `CLAIMED` | `CLAIMED` | preserve existing | manual admin change; no claim row created |
| `ACTIVE` | `POST /api/policies/{id}/claims` (valid) | `CLAIMED` | preserve existing | Creates `Claim` (`SUBMITTED`) |
| `PENDING` / `ACTIVE` | Record payment below annual threshold | unchanged | unchanged | Adds `Payment` (`RECORDED`) |
| `ACTIVE` | Record payment at/above annual threshold | unchanged | unchanged | Adds `Payment` (`RECORDED`) |

Not allowed by customer actions: paying on `CLAIMED`; claiming on non-`ACTIVE`; claiming
before the yearly premium is paid; second claim; editing/deleting a quote with a policy or
confirming a non-draft quote; paying more than the remaining total premium.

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
| 400 | `VALIDATION_FAILED` | Bean-validation failure (field bounds, missing required field, missing confirm `paymentMethod`, invalid claim type/relationship, etc.) |
| 400 | `MALFORMED_REQUEST` | Unparseable body, missing confirm body, invalid enum in JSON (for example unknown policy status/method), bad UUID path |
| 401 | `UNAUTHORIZED` | Bad login credentials, missing/invalid/expired JWT |
| 403 | `FORBIDDEN` | Authenticated but wrong role (`CUSTOMER` calling admin endpoints; `ADMIN` calling customer endpoints) |
| 404 | `NOT_FOUND` | Unknown or not-owned quote/policy/payment/claim; unknown endpoint |
| 405 | `METHOD_NOT_ALLOWED` | Unsupported HTTP method for an existing path |
| 409 | `USERNAME_TAKEN`, `EMAIL_TAKEN` | Registration conflict |
| 409 | `POLICY_EXISTS` | Confirming a quote that already has a policy |
| 409 | `CLAIM_EXISTS` | Second claim on a policy (including after an admin status change back to `ACTIVE`) |
| 409 | `DUPLICATE_REFERENCE` | Payment reference already used |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Request content type is not JSON |
| 422 | `UNKNOWN_PRODUCT`, `NO_RATE_FOR_BAND` | Premium calculation failures |
| 422 | `QUOTE_HAS_POLICY` | Edit/delete quote that already has a policy |
| 422 | `QUOTE_NOT_DRAFT` | Confirm/edit/delete a non-draft quote without a policy |
| 422 | `POLICY_CLAIMED` | Payment on a `CLAIMED` policy |
| 422 | `POLICY_FULLY_PAID` | Payment when `totalPaid >= totalPremium` |
| 422 | `PAYMENT_BELOW_MINIMUM`, `PAYMENT_EXCEEDS_BALANCE` | Payment below/above allowed amount |
| 422 | `ANNUAL_PREMIUM_UNPAID` | Any claim before the yearly premium is fully paid |
| 422 | `POLICY_NOT_ACTIVE` | Claim on a non-`ACTIVE` policy |
| 422 | `CLAIM_NOT_ELIGIBLE` | `Maturity` claim before total premium is paid in full |

---

## 8. Worked examples

Product `ENDOWMENT`, age 30, term 10, sum insured `50,000,000`, annual rate `0.086400`:

- `annualPremium = 4,320,000.00`
- `monthlyPremium = 360,000.00`, `quarterlyPremium = 1,080,000.00`,
  `semiAnnualPremium = 2,160,000.00`
- `totalPremium = 43,200,000.00`

Happy path (monthly):

1. Register `customer1`, log in, create a draft quote with 1–3 beneficiaries, confirm it
   with `{ "paymentMethod": "KBZ" }`.
   Result: policy `PENDING`, `totalPaid = 360,000.00`, dates `null`, quote
   `POLICY_ISSUED`, first payment `360,000.00` recorded on the ledger.
2. Record a payment of `3,960,000.00` (`KBZ`, unique reference) while `PENDING`.
   Result: `201`, `totalPaid = 4,320,000.00`; total has reached the annual premium so the
   policy automatically becomes `ACTIVE` with `effectiveDate = today UTC`,
   `endDate = today + 10 years`.
3. Customer submits a `Death` claim (`POST /api/policies/{id}/claims`).
   Result: `201` `SUBMITTED`; policy becomes `CLAIMED`; further payment → `422 POLICY_CLAIMED`;
   further claim → `409 CLAIM_EXISTS`.
4. A `Death` claim while the yearly premium is not fully paid → `422 ANNUAL_PREMIUM_UNPAID`.
5. A `Maturity` claim on an `ACTIVE` policy with the yearly premium paid but
   `totalPaid < 43,200,000.00` → `422 CLAIM_NOT_ELIGIBLE`; once fully paid it is accepted
   and the policy becomes `CLAIMED`.

Annual path: confirm with `{ "paymentMethod": "AYA" }` and `paymentFrequency = ANNUAL`:

- first installment `4,320,000.00` is recorded automatically and equals the yearly premium,
  so the policy is created **`ACTIVE`** with cover dates set immediately.

Manual admin status examples:

- Admin changes a `PENDING` policy to `ACTIVE` via the status dropdown → dates filled;
  customer can still pay; claims still require the yearly premium to be paid.
- Admin changes an `ACTIVE` policy to `PENDING` → dates cleared; customer can still pay;
  the next payment reaching the annual premium automatically activates it again.
- Admin changes a policy to `CLAIMED` → payments blocked and claims blocked; no claim record
  is created until the customer actually submits one after a later `ACTIVE` change and
  yearly-premium payment.

---

## 9. Relationship to the archived app

The archived 2019 project (Spring Boot 2 + JSF) is the product reference. Its final code had
three policy statuses (`Pending`, `Active`, `Claimed`) stored in `policies.policystatus`,
with no admin role and no approval endpoint; status was changed by manually editing the
status column in the database. The normal customer flow was:

- `PolicyServiceImpl.createPolicy` recorded the **first installment** automatically and, if
  it was at least the yearly premium (an annual first payment), immediately set the policy
  to `Active` with effective/end dates.
- `PaymentServiceImpl.createPayment` recorded each payment and set `Pending → Active` with
  dates once cumulative payments reached the yearly premium.
- `ClaimController.getToClaim` rejected a policy with an existing claim, required the
  **yearly premium to be fully paid**, and rejected a policy whose status was `Pending`; the
  claim form offered `Maturity` only when the total premium had been paid in full.

This rebuild mirrors that flow:

| Archived behaviour | This rebuild |
|---|---|
| Policy creation recorded the first installment; annual first payment auto-activated with dates | Quote confirm requires a `paymentMethod`, records the first installment automatically (`FIRST-<policyNumber>`), and activates immediately with dates when the first installment ≥ annual premium |
| Payments reaching the yearly premium auto-activated the policy and set dates | `PaymentService` records the payment and moves `PENDING → ACTIVE` (dates set) when new `totalPaid ≥ annualPremium` |
| Claim required the yearly premium fully paid and status not `Pending`; `Maturity` only at full total | Claim requires `ACTIVE`, yearly premium fully paid (`422 ANNUAL_PREMIUM_UNPAID`), `Maturity` also total premium paid (`422 CLAIM_NOT_ELIGIBLE`), one claim per policy |
| Manual `policies.policystatus` database edit was the only admin action | Admin portal `PATCH /api/admin/policies/{id}/status` manually sets `PENDING`/`ACTIVE`/`CLAIMED` (updating relevant date columns); no approval flow endpoint exists |

Deliberate remaining differences:

| Archived behaviour | This rebuild |
|---|---|
| No admin role; any authenticated user could access pages | `CUSTOMER` / `ADMIN` roles, owner-scoped queries, JSON 401/403 |
| Single beneficiary per quote, one shared key for quote/address/beneficiary | Embedded address + ordered 1–3 beneficiaries per quote |
| `double` money, `java.util.Date`, MySQL | `BigDecimal`, `java.time`, PostgreSQL/Flyway (H2 `local` profile) |
| Payments had no reference | Globally unique payment `reference` (first installment auto-generates `FIRST-<policyNumber>`) |
| Claim required a drawn signature | Signature capture deferred (`signatureKey` reserved) |
| Claim statuses were not modelled beyond closure | Claim `SUBMITTED` + policy `CLAIMED`; review statuses reserved for Phase 4 |
