# IG2 Insurance AI — Phase 1 Specification

| | |
|---|---|
| **Status** | Phase 1 implemented and verified |
| **Last updated** | 2026-12-22 |
| **Scope** | Core insurance domain, REST API, JWT auth, React SPA, local/deploy setup |
| **Related** | [`BUSINESS-FLOW.md`](BUSINESS-FLOW.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`ROADMAP.md`](ROADMAP.md) · [`AI-DESIGN.md`](AI-DESIGN.md) · [`../../README.md`](../../README.md) |

This is the authoritative functional and interface specification for what is built in
`ig2-ai/`. Phase 2–5 (AI tools, RAG, MCP server, claim document intake, evals) are specified
in [`AI-DESIGN.md`](AI-DESIGN.md) and tracked in [`ROADMAP.md`](ROADMAP.md).

---

## 1. Purpose

IG2 is a short-term endowment life insurance product. The archived 2019 application
(Spring Boot 2.0 + JSF/PrimeFaces + MySQL) has been removed from this repository; its
domain model and business rules remain the product reference. This project reimplements
the same business flow on a current stack:

- a **deterministic, rate-table-driven** premium engine instead of the legacy `if/else` ladder;
- **JWT-authenticated**, ownership-scoped REST API instead of session-backed JSF beans;
- a **React SPA** and an API that are ready for the AI showcase (tools/RAG/MCP/evals).

### In scope (Phase 1)

1. User registration, login and identity (`/api/auth/**`), with `CUSTOMER` and `ADMIN` roles.
2. Product catalogue and premium calculation.
3. Quote creation, listing, detail, editing (while no policy exists), soft deletion and
   confirmation into a policy, with 1–3 beneficiaries.
4. Policy listing/detail, legacy issuance/payment/claim rules, and admin manual activation
   only (no approval flow, no status dropdown), plus the premium payment ledger.
5. Claim submission for active policies with the yearly premium paid.
6. React 19 single-page app for the customer flow plus the admin portal.
7. Local development profiles (PostgreSQL/Docker or H2 without Docker), CI, and a
   free-tier deployment blueprint (Cloud Run + Neon + Cloudflare Pages).

### Out of scope (Phase 1)

- Real payment processing / PCI data, underwriting automation, claim auto-approval.
- Email verification, password reset, refresh tokens, MFA, rate limiting.
- AI assistant, RAG, MCP server, document uploads, eval runner (Phase 2–5).
- Multi-tenant agent hierarchy, native mobile apps.

---

## 2. Roles and access

| Role | How obtained | Behaviour |
|---|---|---|
| `CUSTOMER` | Always assigned on registration (`POST /api/auth/register`) | Owns quotes, policies, payments and claims; every lookup is scoped to `user_id`. Customer endpoints under `/api/quotes/**` and `/api/policies/**` require `CUSTOMER`. |
| `ADMIN` | Seeded locally (`admin / admin1234`) or bootstrapped from `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD` (non-local) | Lists all policies and activates a pending policy manually via `/api/admin/policies/**` (`ACTIVE` only); does not own customer quotes/policies. |

Beyond the archived single-role app, this rebuild splits `CUSTOMER` and `ADMIN`:
- Registration ignores any client-supplied role and always creates `CUSTOMER`.
- The JWT carries a `role` claim; Spring Security maps it to `ROLE_CUSTOMER` / `ROLE_ADMIN`
  authorities. URL rules and `@PreAuthorize("hasRole('ADMIN')")` on `AdminController`
  enforce role separation (`403 FORBIDDEN` on mismatch).
- Customer-only endpoints (`/api/quotes/**`, `/api/policies/**`) reject `ADMIN` with
  `403 FORBIDDEN`; admin endpoints (`/api/admin/**`) reject `CUSTOMER` with `403 FORBIDDEN`.
- `/api/auth/me` is available to any authenticated role.

Anonymous access is allowed only for registration, login, the product catalogue, the
premium calculator, Swagger/OpenAPI and health probes. Every other endpoint requires a
valid `Authorization: Bearer <jwt>` token; missing, malformed or expired tokens return
`401 UNAUTHORIZED` with a ProblemDetail JSON body from the security entry point.

### Business flow at a glance

1. **Register / login** → user gets a `CUSTOMER` account and a JWT (or the seeded
   `ADMIN` signs in and lands on the admin portal).
2. **Calculate** (optional): public premium calculator returns annual + installment + total.
3. **Create quote** (`DRAFT`): insured details, address, **1–3 beneficiaries** (enhancement),
   cover, term and payment frequency; premium snapshot is computed from `premium_rate`.
4. **Manage draft**: owner may **edit** (recalculates premium/beneficiaries) or
   **soft-delete** while no policy exists. Delete/edit is rejected once a policy is issued.
5. **Confirm quote** ("Buy Policy"): requires a first `paymentMethod`. Quote becomes
   `POLICY_ISSUED`; exactly one policy is issued and the first installment
   (`quote.installmentPremium`) is recorded automatically with reference
   `FIRST-<policyNumber>`. The policy starts `PENDING` with `null` dates, except an
   `ANNUAL` plan (first installment ≥ annual premium) which immediately becomes `ACTIVE`
   with `effectiveDate = today (UTC)` and `endDate = effectiveDate + termYears`.
6. **Pay premium** (KBZ/AYA/CB/AGD, min 10,000 or the smaller remaining balance, at most the
   amount left): payments are accepted while `PENDING` or `ACTIVE` (until `CLAIMED` or fully
   paid). **Legacy auto-activation:** when a payment on a `PENDING` policy makes
   `totalPaid ≥ annualPremium`, the policy becomes `ACTIVE` with cover dates set; payments
   never change a policy that is already `ACTIVE`. Further installments are accepted until
   `totalPaid = totalPremium`.
7. **Admin portal: manual activation only** (`PATCH /api/admin/policies/{id}/status`):
   an `ADMIN` signs in and clicks a single **Activate policy** button on a pending policy
   (no dropdown). The API accepts only `{ "status": "ACTIVE" }`: it fills missing cover
   dates, is idempotent on an already active policy and preserves existing dates; `PENDING`
   or `CLAIMED` targets are rejected with `422 STATUS_CHANGE_NOT_ALLOWED`, and activating a
   `CLAIMED` policy is rejected with `422 POLICY_CLAIMED`. This mirrors the archived
   project's manual cover activation (its direct `policies.policystatus` edit). There is no
   approval endpoint. See [`BUSINESS-FLOW.md`](BUSINESS-FLOW.md) for the full conditions.
8. **Claim** (active policy, once, yearly premium fully paid): choose `Death`,
   `Permanently Disabled` or `Maturity` (`Maturity` only if total premium fully paid).
   Claim becomes `SUBMITTED` and policy immediately becomes `CLAIMED`; further payments
   (`POLICY_CLAIMED`) and claims (`CLAIM_EXISTS`) are rejected.
9. Customer resources remain owner-scoped: another customer gets 404 for someone else's
   quote/policy (the legacy IDOR fix), while `ADMIN` access is limited to the explicit
   admin endpoints.

---

## 3. Functional requirements

### FR-1 Accounts and authentication

- **Register** (`POST /api/auth/register`, `201`) validates:
  - `username`: 3–30 chars, `[A-Za-z0-9_]`, unique (case-insensitive);
  - `email`: valid email, ≤ 255 chars, unique (case-insensitive, stored lowercase);
  - `password`: 8–72 chars with at least one letter and one digit, stored as BCrypt hash.
  - duplicate username → `409 USERNAME_TAKEN`; duplicate email → `409 EMAIL_TAKEN`.
  - the new account is always `Role.CUSTOMER`; request fields such as `role` are ignored.
  - the SPA register form also requires a matching Confirm password (checked client-side),
    trims username/email, and mirrors these rules with HTML pattern hints; the server remains
    authoritative.
- **Login** (`POST /api/auth/login`, `200`) accepts `username` (case-insensitive) + `password`;
  invalid credentials or disabled account → `401 UNAUTHORIZED`. Works for both roles; the SPA
  routes `ADMIN` to `/admin` and `CUSTOMER` to `/quotes`.
- **Me** (`GET /api/auth/me`, `200`) returns the authenticated user including `role`.
- **Admin account**:
  - `local` profile seeds `admin / admin1234` in `LocalDataSeeder` when missing.
  - other profiles create an `ADMIN` account on startup only when
    `APP_ADMIN_USERNAME` + `APP_ADMIN_PASSWORD` are set and the username does not already
    exist (`AdminBootstrap`); `APP_ADMIN_EMAIL` defaults to `<username>@example.com`.
- **Tokens** are stateless HS256 JWTs:
  - issuer `ig2-insurance-ai`, subject = username, claims `uid` (UUID) and `role`
    (`CUSTOMER` or `ADMIN`), mapped to `ROLE_<role>` authorities on verification;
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
- **Confirm** (`POST /api/quotes/{id}/confirm`, `201`, JWT): body
  `{ "paymentMethod": "KBZ" | "AYA" | "CB" | "AGD" }` is required (missing body →
  `400 MALFORMED_REQUEST`, missing/invalid method → `400 VALIDATION_FAILED` /
  `400 MALFORMED_REQUEST`). Issues a policy and records the first installment for a `DRAFT`
  quote (FR-4, legacy "Buy Policy" step). Only drafts can be confirmed
  (`422 QUOTE_NOT_DRAFT`); an existing policy for the quote → `409 POLICY_EXISTS` (checked
  first, so repeat confirm is idempotent-safe at the API level). On success the quote
  status becomes `POLICY_ISSUED`.

### FR-4 Policy issuance

- Confirming a quote creates exactly **one** `Policy` for that quote (`quote_id` unique)
  and records the **first installment** payment automatically:
  - `policyNumber` = `IG2-<UTC year>-<8 uppercase hex chars>`;
  - initial status `PENDING`; `annualPremium` copied from the quote snapshot;
  - `Payment`: `amount = quote.installmentPremium`, `method = confirm.paymentMethod`,
    `status = RECORDED`, `reference = FIRST-<policyNumber>`, `paidAt = now (UTC)`;
  - if `installmentPremium ≥ annualPremium` (an `ANNUAL` plan), the policy is immediately
    `ACTIVE` with `effectiveDate = today (UTC)` and `endDate = effectiveDate + termYears`;
    otherwise `status = PENDING` and both dates are `null`;
  - response `PolicySummary.totalPaid = quote.installmentPremium`.
- Policies are listed (`GET /api/policies`, `200`, `CUSTOMER`) newest first with `totalPaid`,
  `totalPremium`, `installmentPremium`, term and frequency; detail
  (`GET /api/policies/{id}`, `200`, `CUSTOMER`) includes the payment and claim histories,
  scoped to the owner.
- Policy statuses: `PENDING` → `ACTIVE` → `CLAIMED`.
  - `PENDING`: policy issued, cover not started, effective/end dates `null`. Premium
    payments are allowed; reaching total paid ≥ `annualPremium` automatically moves the
    policy to `ACTIVE`. An admin can also activate it manually; it can never be set back to
    `PENDING`.
  - `ACTIVE`: cover active, effective/end dates set (`effectiveDate = activation day UTC`,
    `endDate = effectiveDate + termYears`). Reached by annual first installment, by payments
    reaching the yearly premium, or by manual admin activation. Payments and claims are
    allowed (claims require total paid ≥ yearly premium; `Maturity` requires total paid).
  - `CLAIMED`: a claim was submitted; policy is closed to further payments and claims and
    cannot be reopened (`422 POLICY_CLAIMED` on admin activation).
- **Admin list** (`GET /api/admin/policies`, `200`, `ADMIN`): all policies with the same
  summary fields plus `quoteId`, `ownerUsername`, `ownerEmail`; sorted pending first, then
  newest first (`AdminPolicySummary[]`).
- **Admin activation** (`PATCH /api/admin/policies/{id}/status`, `200`, `ADMIN`):
  body `{ "status": "ACTIVE" }` only. Mirrors the archived manual activation; the call is
  idempotent on an already active policy and preserves existing dates.
  - `ACTIVE` on a `PENDING` policy: sets `status = ACTIVE`; if `effectiveDate` is `null`,
    sets it to today (UTC) and `endDate = effectiveDate + termYears`; if only `endDate` is
    `null`, fills `endDate = effectiveDate + termYears`; existing dates are preserved.
  - `ACTIVE` on an `ACTIVE` policy: idempotent, dates preserved.
  - `ACTIVE` on a `CLAIMED` policy → `422 POLICY_CLAIMED`.
  - `PENDING` or `CLAIMED` target → `422 STATUS_CHANGE_NOT_ALLOWED`; the policy is unchanged.
  - Does not delete or create payments/claims; an existing claim record continues to block
    new claims (`409 CLAIM_EXISTS`).
  - missing `status` → `400 VALIDATION_FAILED`; malformed body / invalid UUID →
    `400 MALFORMED_REQUEST`; unknown status value → `400 MALFORMED_REQUEST`; unknown
    policy → `404 NOT_FOUND`; wrong role → `403 FORBIDDEN`; missing token →
    `401 UNAUTHORIZED`.
  - There is no approval endpoint; `POST /api/admin/policies/{id}/approve` returns
    `404 NOT_FOUND`.
- **Activation is the legacy automatic rule or admin manual activation**: yearly premium
  reached at issuance (annual plan) or via payments sets `ACTIVE` and dates; payments on an
  already `ACTIVE` policy never change status/dates; the admin portal can also activate a
  pending policy manually.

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
- **Auto-activation is the legacy rule**: a `PENDING` policy becomes `ACTIVE` (with
  `effectiveDate = today UTC`, `endDate = effectiveDate + termYears`) as soon as
  cumulative payments are **≥ `annualPremium`**. Payments on an already `ACTIVE` policy
  never change its status or dates. The annual first installment at quote confirm already
  follows this rule (the policy is created `ACTIVE`). Manual admin activation is the only
  other way to move a policy (FR-4).
- Payments are accepted while the policy is `PENDING` or `ACTIVE` (until `CLAIMED` or
  fully paid), so customers may pay installments before or after activation.
- **List payments** (`GET /api/policies/{id}/payments`, `200`, JWT): newest first.

### FR-6 Claims

- **Submit claim** (`POST /api/policies/{id}/claims`, `201`, JWT), mirroring the archived
  claim rules:
  - **one claim per policy**: a second claim returns `409 CLAIM_EXISTS`;
  - only `ACTIVE` policies can be claimed → otherwise `422 POLICY_NOT_ACTIVE`;
  - **legacy yearly-premium gate:** the yearly premium must be fully paid
    (`totalPaid ≥ annualPremium`) for every claim type → otherwise
    `422 ANNUAL_PREMIUM_UNPAID`;
  - `reason` is the claim type dropdown: `Death`, `Permanently Disabled`, and `Maturity`;
    `Maturity` is accepted only when the total premium has been paid in full
    (`totalPaid ≥ totalPremium`), otherwise `422 CLAIM_NOT_ELIGIBLE`;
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
| `/about` | About Our Company static page | Public |
| `/product` | Short Term Endowment Life Insurance static product page | Public |
| `/faqs` | FAQs static page with expandable questions | Public |
| `/application-procedure` | Application Procedures static page | Public |
| `/claims` | Claim Procedures static page | Public |
| `/contact` | Contact Us static page | Public |
| `/premium-calculator` | Standalone Premium Calculator static page (same API-backed calculator as home) | Public |
| `/login`, `/register` | Auth forms (public only; signed-in users are redirected) | Public |
| `/admin` | Admin portal: policy list with Pending / All / Active / Claimed filters; pending policies show a single **Activate policy** button (no dropdown) | `ADMIN` only |
| `/quotes` | My quotes table: Edit / Delete / Confirm (choose first payment method) for drafts, with links to quote detail; dynamic search, Status/Payment plan filters, sortable columns and pagination (5/10/25 rows, default 5) | `CUSTOMER` only |
| `/quotes/new` | Multi-section quote form (product, insured, address, 1–3 beneficiaries with relationship dropdown and "+ Add beneficiary", capped at 3) | `CUSTOMER` only |
| `/quotes/:id` | Quote detail: Personal, Address, Beneficiary (all 1–3) and Payment Information panels; drafts offer Confirm & issue (first payment method), Edit quote and Delete quote (confirmation modal); issued quotes link to their policy; unknown/unowned quotes show a not-found state | `CUSTOMER` only |
| `/quotes/:id/edit` | Same form pre-filled for a draft quote; premium recalculated on save | `CUSTOMER` only |
| `/policies` | My policies: record installment/bank payment, submit claim (type dropdown), view status, with links to policy detail; Pending cards show yearly premium not yet fully paid; annual/auto activation reflected live | `CUSTOMER` only |
| `/policies/:id` | Policy detail: policy summary and totals, next-step guidance, original quote's personal/address/beneficiary panels, Payment History table (search, status/method filters, sortable columns, pagination) and claim information; eligible policies offer Record payment / Submit claim and the same outcome modals; unknown/unowned policies show a not-found state | `CUSTOMER` only |
| `/claims/success/:policyId` | Claim confirmation shown only when the server confirms the signed-in customer owns a `CLAIMED` policy with a submitted claim; otherwise redirects to `/policies` (and `/claims/success` also redirects to `/policies`) | `CUSTOMER` only (unauthenticated redirects to `/login`) |
| `*` | Redirect to `/` | Public |

- Login redirects `ADMIN` to `/admin` and `CUSTOMER` to `/quotes`. The role-aware nav bar keeps
  **Home** direct, groups public pages into two dropdowns — **Insurance** (Product, Premium
  Calculator, Application Procedures) and **Resources** (About, FAQs, Claim Procedures,
  Contact) — and shows role links (**Quotes** / **Policies** for customers, **Admin** for
  admins). Dropdown buttons expose `aria-expanded` / `aria-controls`, highlight when one of
  their pages is active, and close on outside click, Escape (returning focus to the button),
  link selection and route change. Narrower screens use the hamburger menu where the same
  groups expand as inline accordions.
  The route guard redirects a signed-in user who opens the other role's page.
- Signed-in users cannot open `/login` or `/register`: both routes redirect to the role home
  (`/admin` for `ADMIN`, `/quotes` for `CUSTOMER`). On the home hero, the **Create an account**
  CTA is shown only to signed-out visitors; signed-in users see a role-specific shortcut
  (`Admin portal` or `My quotes`) instead.

- API base URL is `VITE_API_BASE` (falls back to relative `/api`, which uses Vite's dev
  proxy in `vite.config.ts`). **Note:** the dev proxy targets `http://localhost:8080`; when
  the API runs on another port (e.g. 8081), set `VITE_API_BASE` to that origin (the
  git-ignored `web/.env.local` sets `http://localhost:8081` locally).
- The JWT is kept in `localStorage` under `ig2.token` for demo simplicity and attached as
  `Authorization: Bearer …`; 401 clears the session.
- Server state is fetched with TanStack Query; forms show RFC 7807 `detail` and validation
  field errors (the SPA `errorMessage` helper flattens `errors` field messages).
- Transaction outcomes are shown in accessible modal dialogs (`role="dialog"`, Escape,
  backdrop click and close button) with factual process copy rather than congratulatory
  messages. This covers quote confirmation (issued as Active/Pending and claimability),
  payment recording (activation and “This policy is claimable now.” when the yearly premium
  is paid in full), admin activation, quote deletion confirmation and
  deletion confirmation. Clicking **Submit claim** on an Active policy before the yearly
  premium is fully paid opens a modal explaining that the policy is not claimable yet.
- A successful claim submission navigates the customer to `/claims/success/:policyId`, which
  shows the archived success message, checkmark image and **Go To My Policies** button. The
  page is not reachable by URL alone: it loads the policy from
  `GET /api/policies/{id}` and renders only when the server confirms the signed-in customer
  owns that policy, its status is `CLAIMED`, and a claim record exists. Missing IDs, unknown or
  unowned policies, and policies without a claim redirect to `/policies`, so refreshing a real
  confirmation still works while a guessed or fabricated success URL does not. The route is
  also protected: signed-out visitors go to `/login` and admins go to `/admin`.
- Tables (`/quotes` and `/policies/:id` Payment History) are dynamic client-side data tables:
  search across row content, status/plan or status/method filter selects, clickable sortable
  column headers with `aria-sort` and ascending/descending indicators, and pagination with
  page-size options 5 / 10 / 25 (default 5), Previous/Next, page-number buttons and a live
  `Showing x–y of z` summary. Search, filter, sort and page-size changes reset to page 1;
  filtered-empty rows explain the state and offer **Clear search & filters**.
- A `CLAIMED` policy's **Policy closed** panel explains why it closed using the payment facts:
  on policy detail it includes the claim type, submitted date and requirement (Maturity
  requires the total premium paid in full; Death/Permanently Disabled require the yearly
  premium paid in full), while policy cards without claim data state whether the yearly and
  total premiums were paid in full. In every case the policy remains closed to further
  payments and claims.
- The SPA never computes premiums itself; the server is authoritative.
- Customer-facing guidance explains what each step does and what happens next: form fields show
  required markers, valid ranges and helper text; quote rows label the first payment method
  and next action; quote and policy detail pages group information into labeled panels
  (Personal, Address, Beneficiary, Payment/Policy, Payment History, Claim Information); policy
  cards show a **Next step** or **Claim status** panel (or **Policy closed** when claimed); every
  guidance panel adds a plain-language **Why** paragraph explaining the status from the
  recorded plan/payment facts — e.g. an Annual plan's first installment equals the yearly
  premium so the policy becomes active immediately, while a non-annual first installment only
  covers part of the yearly premium; the admin portal uses the same shared guidance under
  **Next step** / **Policy status** and explains that activation sets cover dates without
  recording a payment. Saving a draft quote redirects to
  Quotes with a factual modal confirming that the quote is still a draft until confirmed.
  Confirming from quote detail shows the same policy-issued modal and then links to the issued
  policy; policy detail reuses the same payment/claim actions and server-verified claim
  success redirect as the policies list.

### FR-9 Local development modes

| Profile | Database | Schema management | Purpose |
|---|---|---|---|
| (default) | PostgreSQL at `DATABASE_URL` (default `jdbc:postgresql://localhost:5432/ig2`) | Flyway `V1`,`V2` + Hibernate `ddl-auto=validate` | Production-like / Docker / Neon |
| `local` | H2 file `./.data/ig2` (`MODE=PostgreSQL;AUTO_SERVER=TRUE`) | Flyway disabled, Hibernate `ddl-auto=update`; `LocalDataSeeder` inserts the 34 rates plus missing demo/admin accounts | No-Docker development |

- Accounts seeded in `local` only: customer **`demo` / `demo1234`** and admin
  **`admin` / `admin1234`**. Seeding checks each username independently, so an existing H2
  file gains the admin account on restart without being reset.
- Standard local run on this machine uses port **8081** because 8080 is occupied by
  another application: `--spring.profiles.active=local --server.port=8081`.
- Local H2 data can be reset by stopping the app and deleting `ig2-ai/backend/.data/`.
- `spring-boot-devtools` is on the runtime classpath for IDE hot restart.

---

## 4. Domain model and invariants

| Aggregate | Key fields | Invariants |
|---|---|---|
| `AppUser` | username, email, passwordHash, role (`CUSTOMER`/`ADMIN`), enabled | unique username/email; BCrypt hash; default `enabled=true`; registration always `CUSTOMER` |
| `Quote` | user, product, insured details, embedded `Address`, 1–3 `Beneficiary` values (`quote_beneficiary`, ordered), sumInsured, term, frequency, rate/premium snapshot, status, `deletedAt` | sum insured 1,000,000–50,000,000; 1–3 beneficiaries; editable/deletable only while `DRAFT` (no policy); one policy at most; premium snapshot recalculated on edit |
| `Policy` | quote (1‑1), policyNumber, status, effectiveDate, endDate, annualPremium | unique quote; unique policy number; starts `PENDING` (or `ACTIVE` when the first installment ≥ annual premium); `PENDING → ACTIVE` automatically when total paid ≥ annual premium or via admin manual activation (`ACTIVE` fills missing dates, existing dates preserved; only `ACTIVE` accepted); `ACTIVE → CLAIMED` on claim submission only; a `CLAIMED` policy cannot be reopened |
| `Payment` | policy (N‑1), amount, method, status, reference, paidAt | unique reference; first installment recorded at quote confirm (`FIRST-<policyNumber>`); amount ≥ min(10,000, remaining) and ≤ remaining total premium; bank methods `KBZ`/`AYA`/`CB`/`AGD`; ledger only; blocked after claim or when fully paid; reaching yearly premium auto-activates a `PENDING` policy |
| `Claim` | policy (N‑1 **unique**), status, reason, signatureKey, review fields | one claim per policy; only for `ACTIVE` policies with yearly premium fully paid; `Maturity` only when total premium fully paid; submitting sets policy to `CLAIMED` |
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
`Authorization: Bearer <jwt>`. Customer routes (`/api/quotes/**`, `/api/policies/**`)
require authority `ROLE_CUSTOMER`; admin routes (`/api/admin/**`) require `ROLE_ADMIN`;
`/api/auth/me` accepts any authenticated role.

| # | Method | Path | Auth | Success | Purpose |
|---|---|---|---|---|---|
| 1 | POST | `/api/auth/register` | public | 201 `AuthResponse` | Create `CUSTOMER` account + token |
| 2 | POST | `/api/auth/login` | public | 200 `AuthResponse` | Authenticate customer/admin + token |
| 3 | GET | `/api/auth/me` | JWT (any role) | 200 `UserResponse` | Current user |
| 4 | GET | `/api/products` | public | 200 `ProductInfo` | Product metadata |
| 5 | POST | `/api/products/premium` | public | 200 `PremiumBreakdown` | Deterministic premium calculation |
| 6 | GET | `/api/quotes` | JWT CUSTOMER | 200 `QuoteSummary[]` | List my quotes |
| 7 | POST | `/api/quotes` | JWT CUSTOMER | 201 `QuoteDetail` | Create draft quote |
| 8 | GET | `/api/quotes/{id}` | JWT CUSTOMER | 200 `QuoteDetail` | Quote detail |
| 9 | PUT | `/api/quotes/{id}` | JWT CUSTOMER | 200 `QuoteDetail` | Edit a quote while no policy exists |
| 10 | DELETE | `/api/quotes/{id}` | JWT CUSTOMER | 204 — | Soft-delete a draft |
| 11 | POST | `/api/quotes/{id}/confirm` | JWT CUSTOMER | 201 `PolicySummary` | Issue policy + record first installment (`{ paymentMethod }` required; legacy "Buy Policy") |
| 12 | GET | `/api/policies` | JWT CUSTOMER | 200 `PolicySummary[]` | List my policies with `totalPaid` / `totalPremium` |
| 13 | GET | `/api/policies/{id}` | JWT CUSTOMER | 200 `PolicyDetail` | Policy + payments + claim |
| 14 | GET | `/api/policies/{id}/payments` | JWT CUSTOMER | 200 `PaymentDto[]` | Payment ledger |
| 15 | POST | `/api/policies/{id}/payments` | JWT CUSTOMER | 201 `PaymentDto` | Record payment (auto-activates at yearly premium) |
| 16 | GET | `/api/policies/{id}/claims` | JWT CUSTOMER | 200 `ClaimDto[]` | Claim for policy (0 or 1) |
| 17 | POST | `/api/policies/{id}/claims` | JWT CUSTOMER | 201 `ClaimDto` | Submit the single claim; marks policy `CLAIMED` |
| 18 | GET | `/api/admin/policies` | JWT ADMIN | 200 `AdminPolicySummary[]` | List all policies (pending first) with owner details |
| 19 | PATCH | `/api/admin/policies/{id}/status` | JWT ADMIN | 200 `AdminPolicySummary` | Manually activate a policy (`{ "status": "ACTIVE" }` only; fills missing dates, idempotent); the only admin mutation |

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
- `AdminPolicySummary`: `PolicySummary` fields plus `quoteId, ownerUsername, ownerEmail`.
- `ConfirmRequest`: `{ paymentMethod: "KBZ" | "AYA" | "CB" | "AGD" }`.
- `UpdatePolicyStatusRequest`: `{ status: "ACTIVE" }` (any other value is rejected).

### Errors

Errors are RFC 7807 `ProblemDetail` JSON with a stable machine-readable `code` property.

| HTTP | `code` | Trigger |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Bean-validation failures; `errors` map field → message |
| 400 | `MALFORMED_REQUEST` | Unparseable body, wrong enum or date format, or invalid path/query parameter (e.g. non-UUID id) |
| 401 | `UNAUTHORIZED` | Bad login credentials / invalid principal / missing, malformed or expired JWT (security entry point) |
| 403 | `FORBIDDEN` | Authenticated user lacks the required role (`CUSTOMER` vs `ADMIN`) |
| 404 | `NOT_FOUND` | Missing or not-owned quote/policy (and its payments/claims), unknown policy id for admin, or unknown endpoint |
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
| 422 | `POLICY_NOT_ACTIVE` | Claim on a non-`ACTIVE` policy |
| 422 | `POLICY_CLAIMED` | Payment on a `CLAIMED` policy, or admin activation of a `CLAIMED` policy |
| 422 | `POLICY_FULLY_PAID` | Payment when `totalPaid >= totalPremium` |
| 422 | `PAYMENT_BELOW_MINIMUM` | Payment below 10,000 (unless it equals a smaller remaining balance) |
| 422 | `PAYMENT_EXCEEDS_BALANCE` | Payment larger than `totalPremium − totalPaid` |
| 422 | `ANNUAL_PREMIUM_UNPAID` | Any claim before the yearly premium is paid in full |
| 422 | `CLAIM_NOT_ELIGIBLE` | `Maturity` claim before the total premium is paid in full |
| 422 | `STATUS_CHANGE_NOT_ALLOWED` | Admin status PATCH targeting `PENDING` or `CLAIMED` |
| 500 | `INTERNAL_ERROR` | Unexpected server error (details logged, not returned) |

Missing/expired/invalid JWT is rejected by the security filter chain with `401 UNAUTHORIZED`
before the controller runs; a valid token with the wrong role gets `403 FORBIDDEN`. Both
responses use `application/problem+json` with the same `code`/`detail` fields as the
controller advice.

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
| `APP_ADMIN_USERNAME` | blank (disabled) | Bootstrap `ADMIN` username for non-local environments; ignored when blank or already existing. Local profile seeds `admin` separately. |
| `APP_ADMIN_EMAIL` | `<username>@example.com` | Email for the bootstrapped admin. |
| `APP_ADMIN_PASSWORD` | blank (disabled) | Required together with `APP_ADMIN_USERNAME`; stored BCrypt-hashed. |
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
  - `AdminPolicyServiceTest` (7 unit tests): pending-first and newest-first admin ordering,
    cover dates and `effectiveDate + termYears`, idempotent activation preserving existing
    dates, filling a missing end date, disallowed targets, claimed rejection, unknown policy;
  - `PaymentServiceTest` (9 unit tests): payment persistence fields, exact yearly-premium
    activation, below-threshold stays Pending, no re-activation after Active, smaller final
    payment below 10,000, below-minimum/balance/fully-paid rejections, claimed rejection and
    duplicate reference conflict;
  - `ClaimServiceTest` (6 unit tests): Pending rejection, duplicate precedence, yearly
    premium gate, Maturity total-premium gate, Death claim with yearly premium paid and
    Maturity claim when fully paid; verifies claim persistence and policy closure;
  - `ContextSmokeTest` (1): Spring context loads with in-memory H2;
  - `ApiIntegrationTest` (14): full API flow register → quote (3 beneficiaries) →
    confirm with first payment method → first installment recorded → `PENDING` → pay
    yearly balance → auto `ACTIVE` with dates → claim → `CLAIMED` (second claim 409,
    payment after claim 422); annual first installment activates immediately on confirm;
    claim yearly-premium gate (`ANNUAL_PREMIUM_UNPAID` until `totalPaid ≥ annualPremium`);
    quote edit before policy and blocked after; installment payments, balance cap,
    fully-paid cap, `Maturity` eligibility and the smaller-remaining final payment;
    cross-user 404 ownership regression (quotes, policies, payments, claims); 4-beneficiary
    and unknown-relationship rejections; auth/registration validation (weak password,
    case-insensitive username/email conflicts, wrong password, missing/invalid JWT 401
    JSON); quote premium/lifecycle validation (empty beneficiaries, sum-insured bounds,
    future DOB, unknown product, premium bounds, no rate band, soft-delete 404, confirm
    payment-method validation and preconditions); payment/claim validation (claim type,
    below-minimum, duplicate reference, invalid method, fully-paid); admin RBAC and manual
    activation (admin bootstrap/login, registration ignores injected role, customer 403
    on `/api/admin/**`, admin 403 on customer endpoints, admin list shows owner, removed
    `/approve` returns 404, `PATCH status` accepts only `ACTIVE`, fills missing dates,
    is idempotent, rejects `PENDING`/`CLAIMED` targets with `STATUS_CHANGE_NOT_ALLOWED`,
    rejects activating a `CLAIMED` policy with `POLICY_CLAIMED`, preserves the
    yearly-premium claim gate, validation/role errors); framework errors (invalid UUID
    path 400, unknown path 404, wrong method 405, malformed body 400) — all on in-memory H2;
  - total: **41 tests** (14 API + 25 unit + 1 context + 1 skipped Postgres smoke).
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
| AC-3 | A new user can register, log in, calculate a premium, create/edit a draft quote, confirm it with a first payment method (recording the first installment and activating immediately for annual plans), pay the yearly balance to auto-activate, and submit a claim via the API and SPA. | `ApiIntegrationTest` + manual run |
| AC-4 | A second user receives 404 for another user's quote/policy (and its payments/claims). | `ApiIntegrationTest` |
| AC-4a | Role-based access works end-to-end: registration only creates `CUSTOMER`; `ADMIN` can list all policies and manually activate pending policies only (`404` for the removed approval endpoint); `CUSTOMER` gets `403 FORBIDDEN` on `/api/admin/**`; `ADMIN` gets `403` on customer endpoints; missing/invalid JWT gets `401 UNAUTHORIZED`; unauthorised users are redirected by the SPA route guards. | `ApiIntegrationTest`, manual SPA run |
| AC-5 | Premium example: age 30, term 10, sum insured 50,000,000 MMK → annual premium 4,320,000.00 MMK. | `PremiumCalculatorTest`, `/api/products/premium` |
| AC-5a | A quote accepts 1–3 beneficiaries (ordered), the SPA adds them with the plus button up to 3, Relationship is a dropdown, and a 4th is rejected with `400 VALIDATION_FAILED`. | `ApiIntegrationTest`, manual SPA run |
| AC-5b | Business flow/state rules: edit quote before policy only; confirm records first installment and activates immediately for annual plans, otherwise stays `PENDING`; payments via `KBZ`/`AYA`/`CB`/`AGD`, min 10,000 (or smaller remaining balance as final payment), capped at total premium, auto-activate `PENDING → ACTIVE` at the yearly premium; admin manual activation accepts only `ACTIVE` (fills missing dates, idempotent; rejects `PENDING`/`CLAIMED` targets and claimed reactivation); claims require `ACTIVE` + yearly premium paid; one claim per policy with `Death`/`Permanently Disabled`/`Maturity` (maturity only when fully paid); claimed policies reject further claims/payments. | `ApiIntegrationTest`, manual SPA run |
| AC-5c | Validation and error responses are consistent: field validation with `400 VALIDATION_FAILED`, malformed/param errors `400 MALFORMED_REQUEST`, unknown paths `404 NOT_FOUND`, wrong methods `405 METHOD_NOT_ALLOWED`, wrong content type `415 UNSUPPORTED_MEDIA_TYPE`; SPA surfaces field errors and checks confirm-password/patterns. | `ApiIntegrationTest`, manual SPA run |
| AC-6 | App runs locally without Docker using the `local` profile (H2) with seeded customer `demo` / `demo1234` and admin `admin` / `admin1234`; SPA on 5173 reaches API on 8081. | Local run |
| AC-7 | App can be launched from an IDE (`InsuranceApplication`, `local` profile) with the same behaviour as the jar/Maven run. | IDE run instructions + `mvn spring-boot:run` check |
| AC-8 | Deployment assets exist for a $0 stack: Dockerfile, Cloud Run manifest, Pages env docs, CI workflow. | Static review |

Latest local verification: **2026-12-22** — see [`../../README.md`](../../README.md#verified-locally).

---

## 9. Known limitations and deferred work

- Payment processing is a ledger only; no PSP integration, refunds or reconciliation.
- Policy lifecycle mirrors the archived flow: first installment is recorded at confirmation;
  an annual first installment or later payments reaching the yearly premium auto-activate
  the policy (`PENDING → ACTIVE`) and set dates; an admin can activate a pending policy
  manually through the portal (the only admin mutation: a single **Activate policy**
  button / `{ "status": "ACTIVE" }` request replacing the legacy manual column edit;
  `CLAIMED` policies cannot be reopened);
  `ACTIVE → CLAIMED` on a valid claim only; payments are a ledger only (no
  PSP/refunds). The full start-to-finish conditions are in
  [`BUSINESS-FLOW.md`](BUSINESS-FLOW.md). Claim review statuses (`UNDER_REVIEW`,
  `APPROVED`, `REJECTED`) are reserved for Phase 4 and not driven by endpoints yet;
  electronic signature capture from the legacy claim form is not implemented (`signatureKey`
  column reserved).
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
| Quote editable/deletable until "Buy Policy"; single `CUSTOMER` user role | Same draft quote edit/delete rules; **new** `CUSTOMER` / `ADMIN` roles, admin portal, and `/api/admin/**` |
| Policy `Pending → Active → Claimed`; first installment recorded at policy creation; annual/first payment reaching yearly premium auto-activated with dates | Payments/issuance restored to the same legacy flow: confirm records the first installment and activates annual plans; payments reaching yearly premium auto-activate (`PENDING → ACTIVE` sets dates); admin portal manually activates a pending policy via a single **Activate policy** button (`ACTIVE` only, replaces the old DB column edit; `PENDING`/`CLAIMED` targets rejected, claimed policies cannot be reopened) |
| Claim required yearly premium fully paid and status not `Pending`; `Maturity` only at full total; claim type dropdown | One claim per policy (`ux_claim_policy`), claim requires `ACTIVE` + yearly premium paid (`ANNUAL_PREMIUM_UNPAID`), `Maturity` requires total premium paid, claim type `Permanently Disabled` (spelling fixed), policy becomes `CLAIMED` |
