# IG2 Insurance AI

A full-stack insurance application for the **IG2 short-term endowment life** product:
**Spring Boot 4.2 REST API** (Java 21) + **React 19 SPA**.

It covers the complete policy lifecycle — premium calculation, quote creation and
confirmation (recording the first installment and auto-activating annual plans), policy
issuance, automatic activation when payments reach the yearly premium, admin manual
activation of pending policies, further premium payments, and claim submission — on a
deterministic rate-table pricing engine with JWT authentication, role-based access
(`CUSTOMER` / `ADMIN`) and owner-scoped data access. The codebase is structured as a
foundation for the AI showcase (Spring AI tools, cited RAG, MCP server, evals) planned in
Phases 2–5.

**Status: Phase 1 complete — core domain, auth, quote → policy (first installment) → payment auto-activation → claim, with admin manual activation of pending policies.**

| Phase | Scope | State |
|---|---|---|
| 1 | Domain, rate-table premium engine, JWT auth with roles, quote/policy/payment/claim API, admin portal, React SPA | ✅ done |
| 2 | AI tools + RAG over product docs (citations), pgvector | ⏳ |
| 3 | MCP server (stdio + streamable HTTP) | ⏳ |
| 4 | Claim document intake (R2 + extraction) | ⏳ |
| 5 | Evals, observability, hardening | ⏳ |

See [`ig2-ai/docs/SPEC.md`](ig2-ai/docs/SPEC.md) for the functional/API specification,
[`ig2-ai/docs/BUSINESS-FLOW.md`](ig2-ai/docs/BUSINESS-FLOW.md) for the start-to-finish
business flow and conditions, and
[`ig2-ai/docs/ROADMAP.md`](ig2-ai/docs/ROADMAP.md) /
[`ig2-ai/docs/ARCHITECTURE.md`](ig2-ai/docs/ARCHITECTURE.md) for the plan and design.

## Stack

- **Java 21**, **Spring Boot 4.2**, Spring Security 7 (JWT resource server), Spring Data JPA / Hibernate 7
- **PostgreSQL 17 + Flyway** (Neon in production; pgvector from Phase 2)
- **Local dev**: H2 `local` profile (no Docker) or Postgres via `docker-compose.yml`
- **React 19 + Vite + TypeScript + TanStack Query**
- **Spring AI 2.1** (Phase 2), **MCP server** (Phase 3)
- OpenAPI via springdoc, Actuator probes for Cloud Run

## Layout

The application lives in [`ig2-ai/`](ig2-ai/):

```
ig2-ai/
  backend/        Spring Boot API (Maven, Dockerfile)
  web/            React SPA (Vite)
  infra/          Cloud Run manifest, env examples
  docs/           spec, architecture, roadmap, AI design, ADRs, RAG corpus, evals
  .github/        CI + deploy workflows
```

## Quickstart

Prerequisites: JDK 21, Node 22+. Docker is optional — use the H2 `local` profile if you
don't have Postgres. Commands below run from the repository root.

### Run locally without Docker (H2, port 8081 — the usual local setup)

This project runs on **8081** locally because 8080 is often occupied by another app.

```powershell
# 1. API (H2 file at ig2-ai/backend/.data, seeded rates + demo customer + admin)
cd ig2-ai\backend
.\mvnw.cmd -DskipTests package
java -jar target\ig2-insurance-ai-0.1.0-SNAPSHOT.jar --spring.profiles.active=local --server.port=8081

# 2. Web (new terminal, from repository root)
cd ig2-ai\web
npm install
$env:VITE_API_BASE="http://localhost:8081"
npm run dev
```

Or run `InsuranceApplication` from IntelliJ/Eclipse with the `local` profile (see
[Run from IntelliJ](#run-from-intellij-normal-development)).

- App: **http://localhost:5173** (or http://127.0.0.1:5173)
- API: **http://localhost:8081** · Swagger: http://localhost:8081/swagger-ui.html
- Demo customer account: **demo / demo1234**
- Admin portal account: **admin / admin1234** (sign in → lands on `/admin`)
- Data is stored in `ig2-ai/backend/.data/` (delete that folder while the app is stopped to reset).
- Flyway is disabled in this profile; the app seeds the same `premium_rate` rows plus the
  demo customer and admin accounts when missing. Production still uses Postgres + Flyway;
  H2 is only used when `local` is active.
- `ig2-ai/web/.env.local` (git-ignored) can hold `VITE_API_BASE=http://localhost:8081` for
  local dev; otherwise set the variable in the shell as shown above. Without
  `VITE_API_BASE`, the Vite dev proxy targets port 8080.

### Run with Docker + Postgres

```bash
# 1. Database
docker compose -f ig2-ai/docker-compose.yml up -d db

# 2. API (http://localhost:8080, Swagger at /swagger-ui.html)
cd ig2-ai/backend
./mvnw spring-boot:run            # Windows: mvnw.cmd spring-boot:run

# 3. Web (new terminal, from repository root; http://localhost:5173)
cd ig2-ai/web
npm install
npm run dev
```

Default Postgres settings match `docker-compose.yml` (`ig2/ig2@localhost:5432/ig2`).
Override with `DATABASE_URL`, `DATABASE_USER`, `DATABASE_PASSWORD`, `APP_JWT_SECRET`
(32+ chars). On a fresh clone the Vite dev proxy targets `http://localhost:8080`, matching
this mode.

Register a customer in the UI, create a quote and confirm it ("Buy Policy") with a first
payment method: a policy is issued and the first installment is recorded automatically
(annual plans start `ACTIVE` immediately; other payment frequencies start `PENDING`).
Paying the yearly premium in full automatically activates a `PENDING` policy; an admin can
also activate a pending policy manually in `/admin` (there is no approval step or status
dropdown). Set `APP_ADMIN_USERNAME`, `APP_ADMIN_EMAIL`, `APP_ADMIN_PASSWORD` to bootstrap
the first admin in non-local environments (or sign in with `admin / admin1234` in the
seeded local H2 profile).

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | public | create `CUSTOMER` account, returns JWT |
| POST | `/api/auth/login` | public | login (customer or admin), returns JWT |
| GET | `/api/auth/me` | JWT | current user |
| GET | `/api/products` | public | product metadata |
| POST | `/api/products/premium` | public | premium calculator |
| GET/POST | `/api/quotes` | JWT · CUSTOMER | list / create draft quote |
| GET/PUT/DELETE | `/api/quotes/{id}` | JWT · CUSTOMER | detail / edit draft / soft-delete draft |
| POST | `/api/quotes/{id}/confirm` | JWT · CUSTOMER | issue policy + record first installment (body `{ paymentMethod }`; annual plans activate immediately) |
| GET | `/api/policies` | JWT · CUSTOMER | list policies (with total paid) |
| GET | `/api/policies/{id}` | JWT · CUSTOMER | policy detail + payments + claims |
| POST/GET | `/api/policies/{id}/payments` | JWT · CUSTOMER | record / list premium payments (auto-activates at yearly premium) |
| POST/GET | `/api/policies/{id}/claims` | JWT · CUSTOMER | submit the single claim (requires `ACTIVE` + yearly premium paid; closes policy) / list |
| GET | `/api/admin/policies` | JWT · ADMIN | list all policies (pending first) with customer details |
| PATCH | `/api/admin/policies/{id}/status` | JWT · ADMIN | activate a policy (`{ "status": "ACTIVE" }` only; the admin portal shows a single **Activate policy** button for pending policies) |

All money is `BigDecimal`; the LLM (Phase 2) never computes premiums — it calls `POST /api/products/premium`.
Customer endpoints require `CUSTOMER`; `/api/admin/**` requires `ADMIN`; mismatches return
`403 FORBIDDEN`, missing/invalid tokens return `401 UNAUTHORIZED`.
Full request/response shapes and error codes are in [`ig2-ai/docs/SPEC.md`](ig2-ai/docs/SPEC.md).

## Run from IntelliJ (normal development)

1. **Open** `ig2-ai/backend/pom.xml` as a Maven project. Project SDK: **21 (Temurin)**.
2. Open `src/main/java/com/ig2/insurance/InsuranceApplication.java` and click the green run arrow.
3. Edit the generated Run Configuration:
   - **Working directory:** `...\ig2-ai\backend`
   - **Program arguments:** `--spring.profiles.active=local --server.port=8081`
     (this works for both "Application" and "Spring Boot" run configurations)
   - Optional: **Active profiles:** `local` (uses H2, no Docker)
4. Run. The console prints `Started InsuranceApplication` (and
   `Local demo account created: demo / demo1234` and
   `Local admin account created: admin / admin1234` when those accounts are missing).
5. Swagger check: http://localhost:8081/swagger-ui.html
6. Frontend: open a terminal in `ig2-ai/web` and run `npm run dev`; the local
   `.env.local` already points the SPA at port 8081.

Without the `local` profile the app uses `application.yml` → Postgres at
`localhost:5432` + Flyway, which is why an IDE run fails when Docker/Postgres isn't running.
Alternatives: start `docker compose up -d db` first, or point `DATABASE_URL` at Neon.

Eclipse: **File → Import → Existing Maven Projects**, run `InsuranceApplication`,
then set `SPRING_PROFILES_ACTIVE=local` (and optionally `--server.port=8081`) in the Run Configuration.

### Troubleshooting local runs

| Symptom | Cause / fix |
|---|---|
| `Connection refused` to `localhost:5432` at startup | Default profile expects Postgres. Use the `local` profile (H2), or start `docker compose up -d db`. |
| `Port 8080 was already in use` | Add `--server.port=8081`. Start Vite with `VITE_API_BASE=http://localhost:8081`. |
| Browser CORS error | Add the SPA origin to `app.cors.allowed-origins` / `APP_CORS_ORIGINS` (`http://localhost:5173` and `http://127.0.0.1:5173` are set for `local`). |
| Want a clean local database | Stop the app and delete `ig2-ai/backend/.data/`; rates, the demo customer and admin are reseeded on next start. |
| `mvnw` not recognised on Windows | Use `ig2-ai\backend\mvnw.cmd`, or the globally installed `mvn`. |

## Deploy for $0 (Dec 2026)

| Piece | Service | Limits to respect |
|---|---|---|
| API | **Cloud Run** (1 vCPU / 1 GiB, min=0, max=1) | 2M req, 180k vCPU-s, 360k GiB-s, 1 GB egress/month |
| DB | **Neon** free | 100 CU-h, 1 GB storage, 5 GB egress; scale-to-zero |
| Web | **Cloudflare Pages** | static, unlimited requests |
| Docs (Phase 4) | **Cloudflare R2** | 10 GB storage, no egress fees |
| LLM (Phase 2) | Gemini free / Groq / OpenRouter free | quotas fluctuate — cache and degrade gracefully |
| CI/images | GitHub Actions + GHCR | 2,000 min/mo private, public images free |

### 1. Neon

Create a project, copy the **pooled** JDBC URL (append `?sslmode=require`), then set
`DATABASE_URL`, `DATABASE_USER`, `DATABASE_PASSWORD` in Cloud Run.

### 2. Cloud Run

Run from the repository root:

```bash
gcloud run deploy ig2-ai \
  --source ig2-ai/backend \
  --region us-central1 \
  --allow-unauthenticated \
  --memory 1Gi --cpu 1 \
  --min-instances 0 --max-instances 1 \
  --set-env-vars DATABASE_URL='jdbc:postgresql://...',DATABASE_USER='...',DATABASE_PASSWORD='...',APP_JWT_SECRET='...' \
  --set-env-vars APP_ADMIN_USERNAME='admin',APP_ADMIN_EMAIL='admin@example.com',APP_ADMIN_PASSWORD='<strong-password>' \
  --set-env-vars APP_CORS_ORIGINS='https://your-pages-domain.pages.dev',SPRING_PROFILES_ACTIVE=prod
```

Or use `ig2-ai/infra/cloudrun.yaml` + `ig2-ai/backend/Dockerfile` and the workflow at
`ig2-ai/.github/workflows/deploy-api.yml`.

**Deploy notes**

- The workflow pushes the image to GHCR. Make the package public (repo → Packages) or switch
  the workflow to Artifact Registry, otherwise Cloud Run cannot pull it.
- Prefer Secret Manager over plain env vars for `DATABASE_PASSWORD` and `APP_JWT_SECRET`
  (`--update-secrets`); the env-var form is shown for brevity and breaks if a value has a comma.
- Set `SPRING_PROFILES_ACTIVE=prod` (the manifest and workflow already do).
- Optional first-admin bootstrap: add GitHub Actions secrets `APP_ADMIN_USERNAME`,
  `APP_ADMIN_EMAIL`, `APP_ADMIN_PASSWORD` (or add the `APP_ADMIN_*` env vars in Cloud Run).
  Leave them unset to keep admin bootstrap disabled; local H2 already seeds `admin / admin1234`.
  The admin is only created when the username does not exist and is hashed with BCrypt.

**Guardrails:** create a $1 budget alert; keep `max-instances=1`; build images in GitHub
Actions and push to GHCR (Cloud Build bills separately); keep static assets on Pages.

### 3. Cloudflare Pages

- Root directory: `ig2-ai/web`
- Build command: `npm run build`, output dir: `dist`
- Env var: `VITE_API_BASE=https://<cloud-run-url>`
- Add the Pages domain to `APP_CORS_ORIGINS` on Cloud Run.
- `ig2-ai/web/public/_redirects` already handles SPA routing.

## Verified locally

Last verified: **2026-12-22** (local H2 profile, Windows, JDK 21.0.13, Maven 3.9.11).

| Check | Result |
|---|---|
| `ig2-ai/backend/mvnw.cmd verify` | 19 tests, 1 skipped (Docker-gated Postgres smoke test) |
| `ig2-ai/web/npm run build` | TypeScript + Vite build clean |
| End-to-end API test | register → quote → confirm (first installment) → `PENDING` → pay yearly balance → auto `ACTIVE` → claim → policy `CLAIMED`; annual first installment starts `ACTIVE` |
| Flow-parity tests | quote edit before/after policy; first installment recorded at confirm; payments auto-activate at yearly premium and never alter an already-`ACTIVE` policy; installment minimums, balance cap, fully-paid cap; yearly-premium claim gate; single claim + `Maturity` eligibility |
| Validation & error tests | field validation, malformed/invalid-UUID bodies, 404 unknown route, 405 wrong method, auth/duplicate registration, confirm payment-method validation, payment minimum/duplicate reference, removed `/approve` 404 |
| Role-based access tests | `ADMIN` bootstrap + admin list + manual activation only; customer gets `403 FORBIDDEN` on `/api/admin/**`; admin gets `403` on customer endpoints; missing/invalid JWT gets `401 UNAUTHORIZED`; role injection on register stays `CUSTOMER` |
| Admin activation tests | `PATCH /api/admin/policies/{id}/status` accepts only `{ "status": "ACTIVE" }`: fills missing dates, idempotent on active policies, rejects `PENDING`/`CLAIMED` targets with `422 STATUS_CHANGE_NOT_ALLOWED`, rejects activating a `CLAIMED` policy with `422 POLICY_CLAIMED`; validation/unknown-id errors covered |
| Ownership regression | a second user gets 404 on another user's quote/policy/payments/claims |
| Live API smoke (8081) | 73/73 checks: register/`401 UNAUTHORIZED` JSON (+ `WWW-Authenticate: Bearer`)/`403 FORBIDDEN` role boundaries; monthly confirm requires `{ paymentMethod }` (missing body, missing/invalid method rejected), creates `PENDING` policy + `FIRST-<policyNumber>` `KBZ` payment for `360,000`; repeat confirm `409 POLICY_EXISTS`; pending claim `422 POLICY_NOT_ACTIVE`; admin list (pending first, owner details), removed `/approve` → `404 NOT_FOUND`; admin `PATCH status` accepts only `ACTIVE`: `PENDING`/`CLAIMED` targets → `422 STATUS_CHANGE_NOT_ALLOWED`, invalid/missing status/UUID validation, unknown id `404`, `PENDING → ACTIVE` fills dates, repeat activation idempotent with dates preserved, activation does not bypass `422 ANNUAL_PREMIUM_UNPAID`, activating `CLAIMED` → `422 POLICY_CLAIMED`; below-minimum `422 PAYMENT_BELOW_MINIMUM`; duplicate reference `409`; early `Maturity` `422 CLAIM_NOT_ELIGIBLE`; Death claim `201 SUBMITTED` → `CLAIMED`, duplicate `409 CLAIM_EXISTS`, payment after claim `422 POLICY_CLAIMED`; annual confirm with `AYA` immediately `ACTIVE` (`4,320,000` paid, `FIRST-` payment), payments preserve dates, full payment `43,200,000`, further payment `422 POLICY_FULLY_PAID`, `Maturity` claim `201`; separate monthly policy auto-activates on balance payment and later payments leave dates unchanged; cross-user 404s; role injection stays `CUSTOMER` |
| Admin portal browser check | `/admin` (admin): Pending/All/Active/Claimed tabs with counts; pending cards show one **Activate policy** button and no dropdown (`select` count 0); clicked a throwaway pending policy → notice “Policy IG2-2026-3415936F activated.”, Pending count dropped, card moved to Active with cover dates `22 Dec 2026 – 22 Dec 2036`; Active and Claimed tabs show cards with zero buttons/selects; no console errors; throwaway rows cleaned up, existing `demo`/`flow3567`/`status…` data untouched (final counts: 3 pending, 0 active, 2 claimed, 5 total) |
| Dynamic tables & closed-policy browser check | `/quotes`: with 2 temporary draft quotes (7 rows), Page 2 showed “Showing 6–7 of 7 quotes”; search `pagination` reset to page 1 and returned 2 matching quotes; Draft + Monthly filters returned 1; Draft + Semi-annual showed the filtered-empty state with **Clear search & filters**; clearing restored page 1; sorting Insured toggled ascending/descending with `aria-sort`; rows-per-page 10 showed all 7; temp drafts deleted and existing 5 demo quotes left unchanged. Payment History: search `FIRST` returned 1 row; Method `AYA` filtered from 5 to 1; Amount sort toggled asc/desc. Claimed policy detail/card showed the dynamic **Policy closed** payment justification; no console errors or horizontal overflow |
| Grouped navigation browser check | Desktop (1216 px): header shows 5 top-level items — Home, Insurance, Resources, Quotes, Policies — with no horizontal overflow; Insurance dropdown lists Product, Premium Calculator and Application Procedures; opening Resources closes Insurance; Escape closes the dropdown and returns focus to its button; choosing Premium Calculator navigates and marks Insurance active. Narrow 520 px header collapses to the hamburger toggle; no console errors |
| Legacy local H2 upgrade | old `app_user.role` ENUM (`CUSTOMER` only) converted automatically to varchar on startup; `admin` seeded and login works |
| IDE-equivalent run | `mvn spring-boot:run` with the `local` profile: starts, health 200, `demo` login OK |
| Local jar run | `java -jar … --spring.profiles.active=local --server.port=8081`: health 200, `demo` and `admin` logins OK, Vite SPA on 5173 returns 200 |

The Postgres/Flyway schema check runs in CI via Testcontainers (`ApplicationSmokeTest`).

## Background

This application reimplements the IG2 product and policy lifecycle from the 2019
coursework codebase (Spring Boot 2.0 + JSF/PrimeFaces), replacing the stack and fixing its
known design issues:

| 2019 original | This app |
|---|---|
| `Quotes` entity, `if/else` premium ladder | `Quote` + `premium_rate` table + `PremiumCalculator` |
| `Users`, BCrypt, `WebSecurityConfigurerAdapter`, CSRF off | `AppUser`, SecurityFilterChain, stateless JWT, CSRF N/A |
| `Addresses`/`Benificiaries` 1-1 tables keyed by quote id | `@Embeddable` address + up to 3 beneficiaries in `quote_beneficiary` |
| `Policies`, `Payments`, `Claims` | Same legacy flow and aggregates: `PENDING → ACTIVE → CLAIMED`, first installment recorded at confirm, automatic activation when the yearly premium is paid, installment payments via KBZ/AYA/CB/AGD with caps, yearly-premium claim requirement, single claim per policy closes it |
| Single customer role, manual `policystatus` DB edit | `CUSTOMER` / `ADMIN` roles with method security, `/api/admin/**`, and a React admin portal with a single **Activate policy** button for pending policies (no approval flow or status dropdown) |
| JSF `p:wizard` screens | Multi-step React forms |
| `ddl-auto=update`, `double` money, `java.util.Date` | Flyway, `BigDecimal`, `java.time` |
| IDOR-prone `fetchBy*` lookups | Every repository query scoped by `user_id` |

## Next

Phase 2 adds `spring-ai` tools, pgvector RAG with citations, and the MCP endpoint. See
[`ig2-ai/docs/SPEC.md`](ig2-ai/docs/SPEC.md) for what Phase 1 delivers and
[`ig2-ai/docs/AI-DESIGN.md`](ig2-ai/docs/AI-DESIGN.md) for the AI design.
