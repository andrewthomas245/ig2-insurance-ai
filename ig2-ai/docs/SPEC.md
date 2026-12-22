# IG2 Insurance AI — Phase 1 Specification

| | |
|---|---|
| **Status** | Phase 1 implemented and verified |
| **Last updated** | 2026-12-22 |
| **Scope** | Core insurance domain, REST API, JWT auth, React SPA, local/deploy setup |
| **Related** | [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`ROADMAP.md`](ROADMAP.md) · [`AI-DESIGN.md`](AI-DESIGN.md) · [`../../README.md`](../../README.md) |

This is the authoritative functional and interface specification for what is built in
`ig2-ai/`. Phase 2–5 (AI tools, RAG, MCP server, claim document intake, evals) are specified
in [`AI-DESIGN.md`](AI-DESIGN.md) and tracked in [`ROADMAP.md`](ROADMAP.md).

---

## 1. Purpose

IG2 is a short-term endowment life insurance product. The archived 2019 application
(Spring Boot 2.0 + JSF/PrimeFaces + MySQL) is kept read-only in `talentfinalproject/` as a
domain reference. This project reimplements the same business flow on a current stack:

- a **deterministic, rate-table-driven** premium engine instead of the legacy `if/else` ladder;
- **JWT-authenticated**, ownership-scoped REST API instead of session-backed JSF beans;
- a **React SPA** and an API that are ready for the AI showcase (tools/RAG/MCP/evals).

### In scope (Phase 1)

1. User registration, login and identity (`/api/auth/**`).
2. Product catalogue and premium calculation.
3. Quote creation, listing, detail, editing (while no policy exists), soft deletion and
   confirmation into a policy, with 1–3 beneficiaries.
4. Policy listing/detail, payment ledger and activation on full annual premium.
5. Claim submission for active policies.
6. React 19 single-page app for the whole flow.
7. Local development profiles (PostgreSQL/Docker or H2 without Docker), CI, and a
   free-tier deployment blueprint (Cloud Run + Neon + Cloudflare Pages).

### Out of scope (Phase 1)

- Real payment processing / PCI data, underwriting automation, claim auto-approval.
- Email verification, password reset, refresh tokens, MFA, rate limiting.
- AI assistant, RAG, MCP server, document uploads, eval runner (Phase 2–5).
- Multi-tenant agent hierarchy, native mobile apps.

---

## 2. Roles and access

| Role | How obtained | Phase 1 behaviour |
|---|---|---|
| `CUSTOMER` | Assigned on registration (`POST /api/auth/register`) | Owns quotes, policies, payments and claims; every lookup is scoped to `user_id`. |

Mirroring the archived application there is **one user role only**; every registered user is
a customer acting on their own records. No agent, admin or staff roles/screens exist in
Phase 1.

Anonymous access is allowed only for registration, login, the product catalogue, the
premium calculator, Swagger/OpenAPI and health probes. Every other endpoint requires a
valid `Authorization: Bearer <jwt>` token.

### Business flow at a glance (mirrors the 2019 app)

1. **Register / login** → user gets a `CUSTOMER` account and a JWT.
2. **Calculate** (optional): public premium calculator returns annual + installment + total.
3. **Create quote** (`DRAFT`): insured details, address, **1–3 beneficiaries** (enhancement),
   cover, term and payment frequency; premium snapshot is computed from `premium_rate`.
4. **Manage draft**: owner may **edit** (recalculates premium/beneficiaries) or
   **soft-delete** while no policy exists. Delete/edit is rejected once a policy is issued.
5. **Confirm quote** ("Buy Policy"): quote becomes `POLICY_ISSUED`; exactly one `PENDING`
   policy is issued.
6. **Pay premium** (KBZ/AYA/CB/AGD, min 10,000 or the smaller remaining balance, at most the amount left):
   `PENDING` until total paid ≥ annual premium → `ACTIVE` (effective/end dates set). While
   `ACTIVE`, further installments are accepted until `totalPaid = totalPremium`.
   `PENDING → ACTIVE → CLAIMED`.
7. **Claim** (active policy, once): choose `Death`, `Permanently Disabled` or `Maturity`
   (`Maturity` only if total premium fully paid). Claim becomes `SUBMITTED` and policy
   immediately becomes `CLAIMED`; further payments (`POLICY_CLAIMED`) and claims
   (`CLAIM_EXISTS`) are rejected.
8. No agent/admin/staff role exists in Phase 1; every record is scoped to the signed-in
   customer (404 for another user's resources — the legacy IDOR fix).

---

## 3. Functional requirements

### FR-1 Accounts and authentication

- **Register** (`POST /api/auth/register`, `201`) validates:
  - `username`: 3–30 chars, `[A-Za-z0-9_]`, unique (case-insensitive);
  - `email`: valid email, ≤ 255 chars, unique (case-insensitive, stored lowercase);
  - `password`: 8–72 chars with at least one letter and one digit, stored as BCrypt hash.
  - Duplicate username → `409 USERNAME_TAKEN`; duplicate email → `409 EMAIL_TAKEN`.
  - the SPA register form also requires a matching Confirm password (checked client-side),
    trims username/email, and mirrors these rules with HTML pattern hints; the server remains
    authoritative.
- **Login** (`POST /api/auth/login`, `200`) accepts `username` (case-insensitive) + `password`;
  invalid credentials or disabled account → `401 UNAUTHORIZED`.
- **Me** (`GET /api/auth/me`, `200`) returns the authenticated user.
- **Tokens** are stateless HS256 JWTs:
  - issuer `ig2-insurance-ai`, subject = username, claims `uid` (UUID) and `role`;
  - header `kid=ig2-hs256`; default TTL `PT12H` (`APP_JWT_TTL`);
  - signed/verified with `APP_JWT_SECRET` (minimum 32 bytes). Changing the secret invalidates
    all issued tokens.
- Register and login both return `AuthResponse`:
  `{ token, tokenType: "Bearer", expiresAt, user: { id, username, email, role } }`.

### FR-2 Product catalogue and premium calculation

- Only product `ENDOWMENT` ("Short-Term Endowment Life") is offered.
  - Terms: **5, 7, 10 years**.
  - Payment frequencies: `MONTHLY`, `QUARTERLY`, `SEMI_ANNUAL`, `ANNUAL`.
  - Age band metadata: 10–60; currency `MMK`.
- `GET /api/products` returns this metadata.
- `POST /api/products/premium` calculates the breakdown for
  `{ productCode, age, termYears, sumInsured }`:
  - `productCode` not blank; unknown product → `422 UNKNOWN_PRODUCT`;
  - `age` 0–100, `termYears` 1–30, `sumInsured` between **1,000,000 and 50,000,000**
    (inclusive) with at most 2 decimals;
  - finds one `premium_rate` row for `(productCode, termYears, ageMin ≤ age ≤ ageMax)`;
    no band → `422 NO_RATE_FOR_BAND`;
  - **annual premium** = `sumInsured × annualRate`, scale 2, `HALF_UP`;
  - **monthly** = annual / 12, **quarterly** = annual / 4, **semi-annual** = annual / 2,
    each scale 2, `HALF_UP`;
  - **total premium** = annual × termYears, scale 2, `HALF_UP`.
- All money is `BigDecimal` on the server (`numeric(14,2)` in PostgreSQL), never `double`.
- Rates are data, not code: 34 bands live in `premium_rate`, seeded by Flyway
  `V2__seed_premium_rates.sql` (transcribed from the 2019 ladder):
  - term 5: 13 bands, ages 10–60;
  - term 7: 11 bands, ages 10–58;
  - term 10: 10 bands, ages 10–55.
  Because band maxima differ per term, an age valid for the product can still fail for a
  shorter/longer term with `NO_RATE_FOR_BAND` (e.g. age 60 with term 10).

### FR-3 Quotes

- **Create** (`POST /api/quotes`, `201`, JWT): stores a quote for the current user with
  status `DRAFT`.
  - `productCode`, `sumInsured`, `termYears`, `paymentFrequency`;
  - insured details: `insuredName`, `gender` (`MALE`/`FEMALE`/`OTHER`), optional `fatherName`,
    `dateOfBirth` (must be in the past), `nrc`, `occupation`, `contactPhone`;
  - embedded `address` (`residenceNo`, `roadStreet`, `township`, `city` — all required);
  - `beneficiaries`: **1 to 3** entries, stored and returned in submission order. Each entry
    requires `name` and `relationship`; `gender`, `nrc`, `phone` and `address` are optional.
    `relationship` must be one of the SPA dropdown values: `Spouse`, `Child`, `Parent`,
    `Grandparent`, `Sibling`, `Cousin`, `Pibling`, `Nibling`, `Friend`
    (`400 VALIDATION_FAILED` on an unknown value, empty list or more than 3 entries);
  - age at entry is derived from `dateOfBirth` to today's date in UTC;
  - the premium engine runs at creation and the quote snapshots `annualRate`,
    `annualPremium`, `installmentPremium` (the amount for the chosen frequency) and
    `totalPremium`. Pricing rules and limits are FR-2.
- **List** (`GET /api/quotes`, `200`, JWT): current user's non-deleted quotes, newest first,
  as summaries (including each quote's beneficiaries).
- **Detail** (`GET /api/quotes/{id}`, `200`, JWT): full quote including embedded address,
  beneficiaries list, pricing snapshot and an optional `policy` ref (`id`, `policyNumber`,
  `status`) once issued.
- **Update** (`PUT /api/quotes/{id}`, `200`, JWT): edits a quote while no policy exists
  (legacy "Edit Quote"). Accepts the same body as create, recalculates age/premium and
  replaces the beneficiaries and all quote fields. Once a policy is issued the edit is
  rejected with `422 QUOTE_HAS_POLICY` (checked before draft status), otherwise a non-draft
  quote gives `422 QUOTE_NOT_DRAFT`.
- **Delete** (`DELETE /api/quotes/{id}`, `204`, JWT): soft-deletes a `DRAFT` quote
  (`deleted_at` timestamp). A quote with an issued policy cannot be deleted
  (`422 QUOTE_HAS_POLICY`, checked first); other non-drafts → `422 QUOTE_NOT_DRAFT`.
- **Confirm** (`POST /api/quotes/{id}/confirm`, `201`, JWT): issues a policy for a `DRAFT`
  quote (FR-4, legacy "Buy Policy" step). Only drafts can be confirmed
  (`422 QUOTE_NOT_DRAFT`); an existing policy for the quote → `409 POLICY_EXISTS` (checked
  first, so repeat confirm is idempotent-safe at the API level). On success the quote
  status becomes `POLICY_ISSUED`.

### FR-4 Policy issuance

- Confirming a quote creates exactly **one** `Policy` for that quote (`quote_id` unique):
  - `policyNumber` = `IG2-<UTC year>-<8 uppercase hex chars>`;
  - status `PENDING`; `annualPremium` copied from the quote snapshot;
  - `effectiveDate` and `endDate` are `null` until activation (FR-5).
- Policies are listed (`GET /api/policies`, `200`) newest first with `totalPaid`,
  `totalPremium`, `installmentPremium`, term and frequency; detail
  (`GET /api/policies/{id}`, `200`) includes the payment and claim histories.
- Policy statuses mirror the archive: `PENDING` → `ACTIVE` → `CLAIMED`.
  - `PENDING`: policy issued, cover not started.
  - `ACTIVE`: total paid ≥ annual premium; effective/end dates set.
  - `CLAIMED`: a claim was submitted; policy is closed to further payments and claims.

### FR-5 Payments and activation

- **Record payment** (`POST /api/policies/{id}/payments`, `201`, JWT), mirroring the
  archived premium ledger:
  - `amount` ≥ **10,000** (or the exact remaining balance when it is smaller than 10,000)
    and ≤ the amount left to pay, with ≤ 2 decimals. The DTO requires `≥ 0.01`; the service
    enforces the minimum with `min(10,000, remaining)` → `422 PAYMENT_BELOW_MINIMUM` and the
    cap → `422 PAYMENT_EXCEEDS_BALANCE` (both blocked when fully paid → `422 POLICY_FULLY_PAID`);
  - `method` in `KBZ`, `AYA`, `CB`, `AGD` (the archived bank options);
  - `reference` non-blank ≤ 80 chars and globally unique → duplicate gives
    `409 DUPLICATE_REFERENCE` (the SPA trims the reference before sending);
  - rejected if policy is `CLAIMED` → `422 POLICY_CLAIMED`;
  - rejected if total paid already equals/reaches `totalPremium` (`annualPremium × termYears`)
    → `422 POLICY_FULLY_PAID`;
  - rejected if `amount` exceeds `totalPremium − totalPaid` →
    `422 PAYMENT_EXCEEDS_BALANCE`;
  - stored as `RECORDED` with `paidAt = now` (UTC). This is a ledger; no real money moves.
  - The SPA pre-fills the amount with the next `installmentPremium` (clamped between
    `min(10,000, remaining)` and the amount left), sets the input `min` to that minimum and
    `step="0.01"`, and disables submit when the amount is out of range or the reference is
    blank, matching the legacy "first portion" payment behaviour.
- **Activation**: after recording a payment, if the policy is `PENDING` and the sum of its
  payments ≥ `annualPremium`, the policy becomes `ACTIVE` with
  `effectiveDate = today (UTC)` and `endDate = effectiveDate + termYears`.
  Partial payments keep it `PENDING`; further payments on an `ACTIVE` policy are allowed
  until `totalPremium` is fully paid.
- **List payments** (`GET /api/policies/{id}/payments`, `200`, JWT): newest first.

### FR-6 Claims

- **Submit claim** (`POST /api/policies/{id}/claims`, `201`, JWT), mirroring the archived
  claim rules:
  - **one claim per policy**: a second claim returns `409 CLAIM_EXISTS`;
  - only `ACTIVE` policies can be claimed → otherwise `422 POLICY_NOT_ACTIVE`;
  - `reason` is the claim type dropdown: `Death`, `Permanently Disabled`, and `Maturity`;
    `Maturity` is accepted only when the total premium has been paid in full
    (`totalPaid = totalPremium`), otherwise `422 CLAIM_NOT_ELIGIBLE`;
    unknown values return `400 VALIDATION_FAILED`;
  - claim is created as `SUBMITTED` with `submittedAt = now`;
  - the policy status immediately becomes `CLAIMED`, closing it to further payments and
    claims (no separate adjuster workflow in Phase 1).
- Claim statuses: `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`
  (only `SUBMITTED` is created in Phase 1; review fields `reviewedAt`, `approvedAmount`,
  `decisionNote` and `signatureKey` exist for later phases).
- **List claims** (`GET /api/policies/{id}/claims`, `200`, JWT): newest first (0 or 1 row).

### FR-7 Ownership and privacy

- Every authenticated read/write is scoped to the current user:
  quotes via `findByIdAndUserId`, policies via `findByIdAndQuoteUserId`, and payments/claims
  only after the owning policy is resolved.
- Accessing another user's quote or policy (or its payments/claims) returns **404**, not
  403, so resource existence is not leaked. This is the regression fix for the legacy IDOR.
- Responses never expose password hashes or other users' data.

### FR-8 Frontend (React SPA)

Routes (client-side, `BrowserRouter`):

| Route | Page | Access |
|---|---|---|
| `/` | Premium calculator + product info | Public |
| `/login`, `/register` | Auth forms | Public |
| `/quotes` | My quotes list: Edit / Confirm / Delete for drafts | Requires login |
| `/quotes/new` | Multi-section quote form (product, insured, address, 1–3 beneficiaries with relationship dropdown and "+ Add beneficiary", capped at 3) | Requires login |
| `/quotes/:id/edit` | Same form pre-filled for a draft quote; premium recalculated on save | Requires login |
| `/policies` | My policies: record installment/bank payment, submit claim (type dropdown), view status | Requires login |
| `*` | Redirect to `/` | Public |

- API base URL is `VITE_API_BASE` (falls back to relative `/api`, which uses Vite's dev
  proxy in `vite.config.ts`). **Note:** the dev proxy targets `http://localhost:8080`; when
  the API runs on another port (e.g. 8081), set `VITE_API_BASE` to that origin (the
  git-ignored `web/.env.local` sets `http://localhost:8081` locally).
- The JWT is kept in `localStorage` under `ig2.token` for demo simplicity and attached as
  `Authorization: Bearer …`; 401 clears the session.
- Server state is fetched with TanStack Query; forms show RFC 7807 `detail` and validation
  field errors (the SPA `errorMessage` helper flattens `errors` field messages).
- The SPA never computes premiums itself; the server is authoritative.

### FR-9 Local development modes

| Profile | Database | Schema management | Purpose |
|---|---|---|---|
| (default) | PostgreSQL at `DATABASE_URL` (default `jdbc:postgresql://localhost:5432/ig2`) | Flyway `V1`,`V2` + Hibernate `ddl-auto=validate` | Production-like / Docker / Neon |
| `local` | H2 file `./.data/ig2` (`MODE=PostgreSQL;AUTO_SERVER=TRUE`) | Flyway disabled, Hibernate `ddl-auto=update`; `LocalDataSeeder` inserts the 34 rates and demo user when tables are empty | No-Docker development |

- Demo account seeded in `local` only: **`demo` / `demo1234`**.
- Standard local run on this machine uses port **8081** because 8080 is occupied by
  another application: `--spring.profiles.active=local --server.port=8081`.
- Local H2 data can be reset by stopping the app and deleting `ig2-ai/backend/.data/`.
- `spring-boot-devtools` is on the runtime classpath for IDE hot restart.

---

## 4. Domain model and invariants

| Aggregate | Key fields | Invariants |
|---|---|---|
| `AppUser` | username, email, passwordHash, role, enabled | unique username/email; BCrypt hash; default `enabled=true` |
| `Quote` | user, product, insured details, embedded `Address`, 1–3 `Beneficiary` values (`quote_beneficiary`, ordered), sumInsured, term, frequency, rate/premium snapshot, status, `deletedAt` | sum insured 1,000,000–50,000,000; 1–3 beneficiaries; editable/deletable only while `DRAFT` (no policy); one policy at most; premium snapshot recalculated on edit |
| `Policy` | quote (1‑1), policyNumber, status, effectiveDate, endDate, annualPremium | unique quote; unique policy number; `PENDING → ACTIVE` only when total paid ≥ annual premium; `ACTIVE → CLAIMED` on claim submission |
| `Payment` | policy (N‑1), amount, method, status, reference, paidAt | unique reference; amount ≥ min(10,000, remaining) and ≤ remaining total premium; bank methods `KBZ`/`AYA`/`CB`/`AGD`; ledger only; blocked after claim or when fully paid |
| `Claim` | policy (N‑1 **unique**), status, reason, signatureKey, review fields | one claim per policy; only for `ACTIVE` policies; `Maturity` only when total premium fully paid; submitting sets policy to `CLAIMED` |
| `PremiumRate` | productCode, termYears, ageMin, ageMax, annualRate | unique `(product, term, ageMin, ageMax)`; `ageMin ≤ ageMax` |

Cross-cutting rules:

- IDs are UUIDs generated by the application; all entities carry `@Version` optimistic
  locking, `createdAt`/`updatedAt` (`Instant`, UTC). `Quote` uses `deleted_at` with
  Hibernate `@SQLRestriction` for soft deletion.
- JSON timestamps are ISO-8601 instants; dates are `LocalDate` (`YYYY-MM-DD`).
- Enums are persisted as strings.

### Database tables (PostgreSQL, Flyway `V1__baseline.sql`)

`app_user`, `quote` (embedded address columns), `quote_beneficiary` (ordered 1–3 per quote),
`policy`, `payment`, `claim`, `premium_rate`.

- Money columns: `numeric(14,2)`; rates `numeric(10,6)`; timestamps `timestamptz` (UTC).
- Indexes: `ix_quote_user(user_id) WHERE deleted_at IS NULL`, `ix_payment_policy(policy_id)`,
  `ix_claim_policy(policy_id)`.
- Constraints: unique `policy.quote_id`, `policy.policy_number`, `payment.reference`,
  `claim.policy_id` (`ux_claim_policy`), `ux_premium_rate_band`, check `age_min <= age_max`;
  `quote_beneficiary` primary key `(quote_id, sort_order)` with `sort_order` preserving
  submission order.
- Migrations: `V1__baseline.sql`, `V2__seed_premium_rates.sql`,
  `V3__quote_beneficiaries.sql` (adds `quote_beneficiary`, migrates the old embedded
  beneficiary as `sort_order = 0`, then drops the old `quote.beneficiary_*` columns),
  `V4__single_claim_per_policy.sql` (deduplicates legacy multi-claims, adds
  `ux_claim_policy` unique constraint).

---

## 5. REST API contract

Base path `/api`; JSON request/response bodies; authenticated endpoints take
`Authorization: Bearer <jwt>`.

| # | Method | Path | Auth | Success | Purpose |
|---|---|---|---|---|---|
| 1 | POST | `/api/auth/register` | public | 201 `AuthResponse` | Create `CUSTOMER` account + token |
| 2 | POST | `/api/auth/login` | public | 200 `AuthResponse` | Authenticate + token |
| 3 | GET | `/api/auth/me` | JWT | 200 `UserResponse` | Current user |
| 4 | GET | `/api/products` | public | 200 `ProductInfo` | Product metadata |
| 5 | POST | `/api/products/premium` | public | 200 `PremiumBreakdown` | Deterministic premium calculation |
| 6 | GET | `/api/quotes` | JWT | 200 `QuoteSummary[]` | List my quotes |
| 7 | POST | `/api/quotes` | JWT | 201 `QuoteDetail` | Create draft quote |
| 8 | GET | `/api/quotes/{id}` | JWT | 200 `QuoteDetail` | Quote detail |
| 9 | PUT | `/api/quotes/{id}` | JWT | 200 `QuoteDetail` | Edit a quote while no policy exists |
| 10 | DELETE | `/api/quotes/{id}` | JWT | 204 — | Soft-delete a draft |
| 11 | POST | `/api/quotes/{id}/confirm` | JWT | 201 `PolicySummary` | Issue `PENDING` policy (legacy "Buy Policy") |
| 12 | GET | `/api/policies` | JWT | 200 `PolicySummary[]` | List my policies with `totalPaid` / `totalPremium` |
| 13 | GET | `/api/policies/{id}` | JWT | 200 `PolicyDetail` | Policy + payments + claim |
| 14 | GET | `/api/policies/{id}/payments` | JWT | 200 `PaymentDto[]` | Payment ledger |
| 15 | POST | `/api/policies/{id}/payments` | JWT | 201 `PaymentDto` | Record payment (may activate policy) |
| 16 | GET | `/api/policies/{id}/claims` | JWT | 200 `ClaimDto[]` | Claim for policy (0 or 1) |
| 17 | POST | `/api/policies/{id}/claims` | JWT | 201 `ClaimDto` | Submit the single claim; marks policy `CLAIMED` |

Payment recording and premium calculation do not expose alternate routes; the frontend
uses the paths above.

### Key payload shapes

- `PremiumBreakdown`: `annualPremium`, `monthlyPremium`, `quarterlyPremium`,
  `semiAnnualPremium`, `totalPremium`, `annualRate`, `currency`.
- `QuoteSummary`: adds `beneficiaries[]` to the list fields above.
- `QuoteDetail`: `id, productCode, insuredName, gender, fatherName, dateOfBirth, ageAtEntry,
  nrc, occupation, contactPhone, address, beneficiaries[], sumInsured, termYears,
  paymentFrequency, annualRate, annualPremium, installmentPremium, totalPremium, status,
  createdAt, policy (PolicyRef|null)`.
- `Beneficiary`: `name, gender, nrc, relationship, phone, address`.
- `PolicySummary`: `id, policyNumber, status, insuredName, productCode, effectiveDate,
  endDate, termYears, paymentFrequency, annualPremium, installmentPremium, totalPremium,
  totalPaid, createdAt`.
- `PolicyDetail`: adds `quoteId, payments[], claims[]` (plus the summary fields; claim list
  has at most one entry).
- `PaymentDto`: `id, amount, method, status, reference, paidAt`.
- `ClaimDto`: `id, status, reason, submittedAt, reviewedAt, approvedAmount, decisionNote`
  (`reason` stores the claim type: `Death`, `Permanently Disabled`, or `Maturity`).

### Errors

Errors are RFC 7807 `ProblemDetail` JSON with a stable machine-readable `code` property.

| HTTP | `code` | Trigger |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Bean-validation failures; `errors` map field → message |
| 400 | `MALFORMED_REQUEST` | Unparseable body, wrong enum or date format, or invalid path/query parameter (e.g. non-UUID id) |
| 401 | `UNAUTHORIZED` | Bad login credentials / invalid principal |
| 404 | `NOT_FOUND` | Missing or not-owned quote/policy (and its payments/claims), or unknown endpoint |
| 405 | `METHOD_NOT_ALLOWED` | Unsupported HTTP method for an existing endpoint |
| 409 | `USERNAME_TAKEN`, `EMAIL_TAKEN` | Registration conflict |
| 409 | `POLICY_EXISTS` | Confirming a quote that already has a policy |
| 409 | `CLAIM_EXISTS` | Second claim on the same policy |
| 409 | `DUPLICATE_REFERENCE` | Payment reference already used |
| 409 | `DATA_INTEGRITY` | Other database constraint conflict |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Request `Content-Type` is not `application/json` |
| 422 | `UNKNOWN_PRODUCT` | Product code not `ENDOWMENT` |
| 422 | `NO_RATE_FOR_BAND` | No premium rate for term/age |
| 422 | `QUOTE_NOT_DRAFT` | Confirm/edit/delete on a non-draft quote without a policy |
| 422 | `QUOTE_HAS_POLICY` | Edit/delete a quote that already has a policy |
| 422 | `POLICY_CLAIMED` | Payment on a `CLAIMED` policy |
| 422 | `POLICY_FULLY_PAID` | Payment when `totalPaid >= totalPremium` |
| 422 | `PAYMENT_BELOW_MINIMUM` | Payment below 10,000 (unless it equals a smaller remaining balance) |
| 422 | `PAYMENT_EXCEEDS_BALANCE` | Payment larger than `totalPremium − totalPaid` |
| 422 | `CLAIM_NOT_ELIGIBLE` | `Maturity` claim before the total premium is paid in full |
| 422 | `POLICY_NOT_ACTIVE` | Claim on a non-`ACTIVE` policy |
| 500 | `INTERNAL_ERROR` | Unexpected server error (details logged, not returned) |

Missing/expired/invalid JWT is rejected by the security filter chain with 401 before the
controller runs.

---

## 6. Configuration

| Variable | Default | Notes |
|---|---|---|
| `PORT` / `server.port` | `8080` | Local runs on this machine use `--server.port=8081`. |
| `DATABASE_URL` | `jdbc:postgresql://localhost:5432/ig2` | Pooled Neon URL should include `?sslmode=require`. Ignored in `local`. |
| `DATABASE_USER` | `ig2` | |
| `DATABASE_PASSWORD` | `ig2` | Use Secret Manager in production. |
| `APP_JWT_SECRET` | dev-only fallback | Must be 32+ bytes; override in every real environment. |
| `APP_JWT_TTL` | `PT12H` | ISO-8601 duration. |
| `APP_CORS_ORIGINS` | `http://localhost:5173` | Comma-separated origins; `local` profile adds `http://127.0.0.1:5173`. |
| `SPRING_PROFILES_ACTIVE` | — | `local` for H2 dev; `prod` in Cloud Run. |
| `VITE_API_BASE` (build/runtime of SPA) | `""` (relative, dev proxy 8080) | Set to API origin, e.g. `http://localhost:8081` locally or `https://<cloud-run-url>` on Pages. |

Operational endpoints (exposed): health probes at `/actuator/health` are public;
`/actuator/info`, `/actuator/metrics`, `/swagger-ui.html` and `/v3/api-docs` are exposed
(API docs public, info/metrics require a valid JWT). `prod` profile: no health details, no
error messages/stack traces in responses.

---

## 7. Non-functional requirements

- **Stack versions**: Java 21 (Temurin), Spring Boot 4.2.0, Spring Security 7,
  Spring Data JPA / Hibernate 7, springdoc 3.3.x; React 19.2, Vite 7, TypeScript 5.9,
  TanStack Query 5, React Router 7.
- **Stateless API**: no HTTP session, CSRF disabled (no cookies used for auth), CORS uses
  an explicit origin list. `open-in-view=false`; lazy loading stays inside services.
- **Layering**: controllers/DTO records → services (transactions, ownership, pricing) →
  repositories → entities. Entities never returned from controllers.
- **Reliability**: graceful shutdown, forward-header handling for Cloud Run, Actuator
  health/liveness/readiness probes; optimistic locking (`@Version`) on all aggregates.
- **Security posture**: BCrypt passwords, JWT HS256 with key id, no secrets in git
  (`.env*` ignored except `.env.example`), ownership-scoped queries, generic error details
  in production. Known deviation: SPA token in `localStorage` (demo simplicity).
- **Observability**: structured-ish default Spring logs; Actuator health/info/metrics.
  OpenTelemetry is planned for Phase 5.
- **Testing**:
  - `PremiumCalculatorTest` (3 unit tests): exact breakdown for 10-year age 30, missing
    band rejection, HALF_UP rounding;
  - `ContextSmokeTest` (1): Spring context loads with in-memory H2;
  - `ApiIntegrationTest` (10): full API flow register → quote (with 3 beneficiaries) →
    confirm → pay → activate → claim → policy `CLAIMED` (second claim 409, payment after
    claim 422); quote edit before policy and blocked after; installment payments, balance
    cap, fully-paid cap, `Maturity` eligibility and the smaller-remaining final payment;
    cross-user 404 ownership regression (quotes, policies, payments, claims); 4-beneficiary
    and unknown-relationship rejections; auth/registration validation (weak password,
    case-insensitive username/email conflicts, wrong password, missing/invalid JWT);
    quote premium/lifecycle validation (empty beneficiaries, sum-insured bounds, future DOB,
    unknown product, premium bounds, no rate band, soft-delete 404, confirm preconditions);
    payment/claim validation (claim type, below-minimum, duplicate reference, invalid method,
    fully-paid); framework errors (invalid UUID path 400, unknown path 404, wrong method 405,
    malformed body 400) — all on in-memory H2;
  - total: **15 tests** (10 API + 3 unit + 1 context + 1 skipped Postgres smoke).
  - `ApplicationSmokeTest` (1, Docker-gated): Testcontainers PostgreSQL validates Flyway
    `V1`–`V4` + Hibernate `ddl-auto=validate`; skipped when Docker is unavailable (runs in
    CI).
- **Frontend build**: `npm run build` = `tsc --noEmit && vite build`; `_redirects` supplies
  SPA fallback on Cloudflare Pages.
- **Free-tier deploy**: multi-stage `backend/Dockerfile`, `infra/cloudrun.yaml`
  (min 0, max 1, 1 vCPU / 1 GiB), GitHub Actions CI + GHCR deploy workflow, Neon
  PostgreSQL, Cloudflare Pages. Guardrails and caveats are in the README.

---

## 8. Acceptance criteria (Phase 1)

| # | Criterion | Verified by |
|---|---|---|
| AC-1 | `mvnw verify` is green; the Docker-gated Testcontainers smoke test is skipped locally and runs in CI. | Maven build |
| AC-2 | `npm run build` completes with no TypeScript/Vite errors. | Frontend build |
| AC-3 | A new user can register, log in, calculate a premium, create/edit a draft quote, confirm it into a policy, pay annual/installment premiums until active, and submit a claim via the API and SPA. | `ApiIntegrationTest` + manual run |
| AC-4 | A second user receives 404 for another user's quote/policy (and its payments/claims). | `ApiIntegrationTest` |
| AC-5 | Premium example: age 30, term 10, sum insured 50,000,000 MMK → annual premium 4,320,000.00 MMK. | `PremiumCalculatorTest`, `/api/products/premium` |
| AC-5a | A quote accepts 1–3 beneficiaries (ordered), the SPA adds them with the plus button up to 3, Relationship is a dropdown, and a 4th is rejected with `400 VALIDATION_FAILED`. | `ApiIntegrationTest`, manual SPA run |
| AC-5b | Business flow/state rules mirror the archive: edit quote before policy only; payments via `KBZ`/`AYA`/`CB`/`AGD`, min 10,000 (or the smaller remaining balance as the final payment), capped at total premium; policy `PENDING → ACTIVE → CLAIMED`; one claim per policy with `Death`/`Permanently Disabled`/`Maturity` (maturity only when fully paid); claimed policies reject further claims/payments. | `ApiIntegrationTest`, manual SPA run |
| AC-5c | Validation and error responses are consistent: field validation with `400 VALIDATION_FAILED`, malformed/param errors `400 MALFORMED_REQUEST`, unknown paths `404 NOT_FOUND`, wrong methods `405 METHOD_NOT_ALLOWED`, wrong content type `415 UNSUPPORTED_MEDIA_TYPE`; SPA surfaces field errors and checks confirm-password/patterns. | `ApiIntegrationTest`, manual SPA run |
| AC-6 | App runs locally without Docker using the `local` profile (H2) and demo account `demo` / `demo1234`; SPA on 5173 reaches API on 8081. | Local run |
| AC-7 | App can be launched from an IDE (`InsuranceApplication`, `local` profile) with the same behaviour as the jar/Maven run. | IDE run instructions + `mvn spring-boot:run` check |
| AC-8 | Deployment assets exist for a $0 stack: Dockerfile, Cloud Run manifest, Pages env docs, CI workflow. | Static review |

Latest local verification: **2026-12-22** — see [`../../README.md`](../../README.md#verified-locally).

---

## 9. Known limitations and deferred work

- Payment processing is a ledger only; no PSP integration, refunds or reconciliation.
- Policy lifecycle matches the archive: `PENDING → ACTIVE → CLAIMED`. Claim review
  statuses (`UNDER_REVIEW`, `APPROVED`, `REJECTED`) are reserved for Phase 4 and not
  driven by endpoints yet; electronic signature capture from the legacy claim form is not
  implemented (`signatureKey` column reserved).
- No password reset, email verification, refresh token rotation, MFA, or rate limiting.
- JWT stored in `localStorage`; production hardening should move to httpOnly cookies +
  refresh tokens and add a CSP.
- `premium_rate` seed only covers `ENDOWMENT`; unsupported combinations return
  `NO_RATE_FOR_BAND` by design.
- Local H2 mode relies on Hibernate `ddl-auto=update` with Flyway disabled; schema parity
  with PostgreSQL is enforced by the Testcontainers CI test, not by H2.
- AI assistant, RAG (pgvector), MCP server, document intake and evals are **not yet
  implemented**; see [`AI-DESIGN.md`](AI-DESIGN.md) and [`ROADMAP.md`](ROADMAP.md) Phase 2–5.

---

## 10. Traceability to the archived app

| Archived (2019) | This rebuild |
|---|---|
| `Quotes` + `Addresses` + `Benificiaries` keyed by shared id | `Quote` aggregate with embedded address + 1–3 beneficiaries in `quote_beneficiary` |
| `if/else` premium ladder in service | `premium_rate` table + `PremiumCalculator` |
| JSF `p:wizard` screens | React routes and forms |
| Spring Security session + `WebSecurityConfigurerAdapter` | Stateless JWT resource server, `SecurityFilterChain` |
| `ddl-auto=update`, `double` money, `java.util.Date` | Flyway migrations, `BigDecimal`, `java.time` |
| Unscoped `fetchBy*` repository methods | Owner-scoped queries (`findByIdAndUserId`, …) |
| Quote editable/deletable until "Buy Policy"; single `CUSTOMER` user role | Same: draft quote edit (`PUT /api/quotes/{id}`), single role |
| Policy `Pending → Active → Claimed`; payments by `KBZ`/`AYA`/`CB`/`AGD`, min 10,000 (or smaller remaining balance), max amount left | Same rules, enforced server-side (`PaymentService`), installment pre-fill |
| Claim 1‑1 policy; claim closes policy; claim types `Death`/`Permenently Disabled`/`Maturity` | One claim per policy (`ux_claim_policy`), claim type `Permanently Disabled` (spelling fixed), `Maturity` only when fully paid, policy becomes `CLAIMED` |
