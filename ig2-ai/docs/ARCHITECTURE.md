# Architecture

## 1. Context

IG2 is a short-term endowment life insurance product. The archived 2019 application
(Spring Boot 2.0 + JSF/PrimeFaces + MySQL) has been removed from this repository; its
business rules remain the domain reference. This project reimplements the same business
flow on a current stack and reserves clear seams for AI features.

```
Browser (React 19 SPA, Cloudflare Pages)
        │  HTTPS / JSON + JWT
        ▼
Spring Boot 4.2 API (Cloud Run, scale-to-zero)
  ├─ /api/**        REST, OpenAPI
  ├─ /actuator/**   health probes
  └─ /mcp           Phase 3: MCP server (streamable HTTP)
        │ JDBC
        ▼
PostgreSQL 17 (Neon) + pgvector (Phase 2)
        │
        ├─ Gemini / Groq free tier (Phase 2, optional)
        └─ Cloudflare R2 (Phase 4, claim documents)
```

## 2. Backend layout

```
com.ig2.insurance
  api/            controllers + request/response records + ProblemDetail advice
  config/         SecurityConfig, JWT/CORS properties, OpenAPI
  domain/         aggregates, embeddables, enums (no framework logic)
  repository/     Spring Data interfaces
  service/        use cases, ownership checks, premium engine, JWT issuance
  exception/      domain/not-found/conflict/unauthorized
```

Rules:

- Entities never leave the `service` layer; the API speaks records only.
- `open-in-view=false`; every lazy traversal happens inside a `@Transactional` service.
- Controllers are thin; validation lives on request records (`jakarta.validation`).
- Deterministic business logic (pricing, status transitions) stays in services. AI tool
  adapters call these services; they never reimplement arithmetic.

## 3. Domain model

| Aggregate | Key fields | Invariants |
|---|---|---|
| `AppUser` | username, email, passwordHash, role | unique username/email; BCrypt hash; `CUSTOMER` or `ADMIN` |
| `Quote` | insured details, embedded `Address`, ordered 1–3 `Beneficiary` collection, sum insured, term, frequency, premium snapshot, status | 1–3 beneficiaries; premium snapshot recalculated on draft edit, immutable once policy issued; edit/delete only while `DRAFT` |
| `Policy` | quote (1-1), policyNumber, status, effective/end date, annual premium | one policy per quote; first installment recorded at confirm; starts `PENDING` (or `ACTIVE` when first installment ≥ annual premium); `PENDING → ACTIVE` automatically when total paid ≥ annual premium (dates set) or via admin manual activation (`ACTIVE` fills missing dates, existing dates preserved); `ACTIVE → CLAIMED` on claim submission only; admin activation cannot reopen a `CLAIMED` policy |
| `Payment` | policy (N-1), amount, method, status, reference, paidAt | unique reference; first installment `FIRST-<policyNumber>` at confirm; amount ≥ min(10,000, remaining) and ≤ remaining total premium; bank methods `KBZ`/`AYA`/`CB`/`AGD`; ledger only; blocked after claim/fully paid; reaching yearly premium auto-activates a `PENDING` policy |
| `Claim` | policy (N-1 unique), status, reason, signatureKey, review fields | one claim per policy; only `ACTIVE` policies with yearly premium fully paid; `Maturity` only when total premium fully paid; claim sets policy `CLAIMED` |
| `PremiumRate` | product, term, age band, annual rate | unique band; `ageMin ≤ ageMax` |

Money is `numeric(14,2)` / `BigDecimal`, never `double`. Dates are `java.time`; timestamps
are `Instant` stored as `timestamptz`. `@Version` gives optimistic locking on every
aggregate.

### Changes from the archive

| Legacy | Here | Why |
|---|---|---|
| `Quotes` + `Addresses` + `Benificiaries` keyed by shared id | `Quote` owns embedded address + `quote_beneficiary` (1–3) | Removes the `addressid == quoteid` bug class and allows multiple beneficiaries |
| `if/else` premium ladder | `premium_rate` table + `PremiumCalculator` | Auditable, testable, queryable by AI tools |
| `double`, `java.util.Date` | `BigDecimal`, `java.time` | Financial correctness |
| `@SQLDelete` + `@Where` on some entities only | `deleted_at` + `@SQLRestriction` on `Quote` | Consistent soft delete |
| Claim 1-1 policy, auto-approved | Single claim per policy (`ux_claim_policy`), claim type dropdown, policy becomes `CLAIMED`; review workflow deferred | Mirrors archived claim close-out with explicit status |
| Single customer login, automatic `Pending → Active` on first installment / yearly premium payment, claims require yearly premium paid | `CUSTOMER` / `ADMIN` roles (`ROLE_*` JWT authorities, URL rules, `@PreAuthorize`), admin portal `/admin` with a single **Activate policy** button calling `PATCH /api/admin/policies/{id}/status` (`{ "status": "ACTIVE" }` only, replacing the legacy DB column edit; no approval endpoint); same legacy automatic first-installment, payment auto-activation and yearly-premium claim rules | Least-privilege access without changing the legacy business flow |
| `ddl-auto=update` | Flyway `V1`, `V2` + `ddl-auto=validate` | Reproducible schema |

## 4. API and security

- **Auth / RBAC**: stateless HS256 JWT issued by `/api/auth/login|register`
  (`spring-security-oauth2-resource-server`). The `role` claim maps to `ROLE_CUSTOMER` /
  `ROLE_ADMIN` authorities. `/api/admin/**` requires `ADMIN` (plus
  `@PreAuthorize("hasRole('ADMIN')")`), `/api/quotes/**` and `/api/policies/**` require
  `CUSTOMER`, `/api/auth/me` accepts either role. Registration always creates `CUSTOMER`
  (URL rules and `CUSTOMER` account seeding: `demo / demo1234`, `admin / admin1234` local;
  non-local admin bootstrapped from `APP_ADMIN_*`). No server session, so CSRF is not
  applicable to the API. 401/403 are returned as `application/problem+json` with
  `UNAUTHORIZED` / `FORBIDDEN` codes.
- **Ownership**: every authenticated customer query is scoped by `user_id`
  (`findByIdAndUserId`, `findByIdAndQuoteUserId`). This is the fix for the legacy IDOR
  where any logged-in user could fetch another user's quote by id. Admin endpoints are
  explicit read and manual activation (pending → active) operations on all policies.
- **Errors**: RFC 7807 `ProblemDetail` with a stable `code` (`NO_RATE_FOR_BAND`,
  `QUOTE_NOT_DRAFT`, `DUPLICATE_REFERENCE`, …).
- **CORS**: explicit origin list (`APP_CORS_ORIGINS`), no credentials.
- **Secrets**: `APP_JWT_SECRET` (32+ bytes), DB credentials from env; nothing in git.
- **Token storage**: the SPA keeps the JWT in `localStorage` for demo simplicity. For a
  production build, move to an httpOnly cookie + refresh token and add CSP.

Known limitations (intentional for Phase 1): no email verification, password reset, refresh
tokens, rate limiting, MFA, or PSP integration. Payments are a ledger; no real money moves.

## 5. Database

Flyway owns the schema. `V2__seed_premium_rates.sql` transcribes the 2019 premium factors
(terms 5/7/10, ages 10–60) into `premium_rate`. Unsupported age/term combinations return
`422 NO_RATE_FOR_BAND` instead of silently producing a zero premium as the legacy code did.

Indexes: `quote(user_id) where deleted_at is null`, `payment(policy_id)`,
`claim(policy_id)`. Phase 2 adds `doc_chunk(embedding vector(...))` and a GIN index for
hybrid search.

The `local` profile replaces Postgres with an H2 file database (`ddl-auto=update`, Flyway
off) and seeds the same premium rates plus demo customer and admin accounts. CI's
Testcontainers smoke test keeps the Flyway/Postgres path honest, so H2 is only a development
convenience.

## 6. Local, CI, deploy

- **Local**: two supported modes.
  - Postgres: `docker compose up -d db`, then `./mvnw spring-boot:run` and `npm run dev`.
  - No Docker: run `InsuranceApplication` from the IDE (or `./mvnw spring-boot:run
    -Dspring-boot.run.profiles=local`) with the `local` profile, adding `--server.port=8081`
    when 8080 is occupied. The SPA reads `VITE_API_BASE` (`web/.env.local` points at 8081).
- **CI**: `ci.yml` runs `mvnw verify` (Testcontainers Postgres validates Flyway + Hibernate
  mapping) and `npm run build`.
- **Deploy**: `deploy-api.yml` builds the image, pushes to GHCR, and deploys Cloud Run with
  `min=0`, `max=1`, 1 GiB. Frontend is a Cloudflare Pages project.

### Free-tier guardrails

| Risk | Control |
|---|---|
| Runaway Cloud Run cost | `max-instances=1`, $1 budget alert, scale-to-zero |
| Cloud Build charges | Build in GitHub Actions, push to GHCR; keep `--source` for first deploy only |
| Egress overage | Static assets on Pages; no file proxying through the API |
| Neon compute burn | Scale-to-zero; no polling jobs |
| LLM quota exhaustion | Cache responses, cap tokens, deterministic-only fallback |
| Free-tier data training | Synthetic demo data only; redact PII before any LLM call |

## 7. What is deliberately deferred

AI, RAG, MCP, document intake and evals are Phase 2–5. They are designed in
[`AI-DESIGN.md`](AI-DESIGN.md) and depend on this stable API/domain layer.
