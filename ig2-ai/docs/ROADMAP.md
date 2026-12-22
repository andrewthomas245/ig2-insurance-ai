# Roadmap

Status legend: ✅ done · 🔄 in progress · ⏳ planned

## Phase 1 — Core domain and API ✅

- [x] Maven monorepo layout (`backend`, `web`, `infra`, `docs`)
- [x] Spring Boot 4.2 / Java 21 / Security 7 / Hibernate 7
- [x] Postgres schema via Flyway; `premium_rate` seeded from the legacy ladder
- [x] Deterministic `PremiumCalculator` with unit tests
- [x] JWT register/login/me
- [x] Quote create/edit/list/get/delete/confirm with ownership checks and 1–3 beneficiaries
- [x] Policy list/detail, legacy issuance (first installment at confirm, annual auto-activation), installment payment ledger (KBZ/AYA/CB/AGD, caps) with yearly-premium auto-activation, and admin manual activation only (`{ "status": "ACTIVE" }`; no PENDING/CLAIMED targets)
- [x] `CUSTOMER` / `ADMIN` roles, Spring Security role rules, admin portal to list policies and activate a pending policy with a single **Activate policy** button (no dropdown)
- [x] Single claim per policy (Death / Permanently Disabled / Maturity); requires active policy + yearly premium paid; policy becomes `CLAIMED`
- [x] React 19 SPA: calculator, auth, quotes, new quote, policies, admin portal
- [x] Dockerfile, Cloud Run manifest, GH Actions CI/deploy, Dependabot
- [x] Testcontainers smoke test (Flyway + Hibernate validate)
- [x] End-to-end integration test: register → quote → confirm (first installment) → pay yearly premium → auto-activate → claim
- [x] Ownership regression test (cross-user access returns 404), role/RBAC tests (403/401), and admin manual activation test
- [x] H2 `local` profile for no-Docker development (seeded rates + `demo` customer + `admin`)
- [x] IntelliJ/Eclipse run instructions, devtools hot reload, `web/.env.local`

**Acceptance:** `mvnw verify` green; SPA builds; a user can register → quote → confirm
(first installment) → pay the yearly premium to activate → claim against Postgres, Neon, or
the H2 `local` profile; an admin can click **Activate policy** on a pending policy (no
dropdown, no approval flow).

## Phase 2 — AI tools + RAG ⏳

- [ ] Add `spring-ai-starter-model-google-genai`, `spring-ai-starter-vector-store-pgvector`
- [ ] `ai/tools`: `@Tool` adapters for `calculatePremium`, `listPolicies`, `policyStatus`,
      `paymentHistory` (read-only first)
- [ ] Chat endpoint `POST /api/assistant/chat` with conversation id + tool calling
- [ ] Ingestion job: `docs/knowledge/*.md` → chunks → embeddings → `doc_chunk`
- [ ] Cited answers (document title + anchor); refuse when no source passes threshold
- [ ] Guardrails: no money arithmetic in the model, PII redaction, per-session rate limit
- [ ] Deterministic-only mode when `GEMINI_API_KEY` is absent

**Acceptance:** “What does the 7-year plan cost for a 35-year-old with 50M cover?” calls the
calculator and quotes the exact API result. “What happens if I miss a premium?” answers with
a citation or an explicit refusal. Golden-set eval ≥ target.

## Phase 3 — MCP server ⏳

- [ ] `spring-ai-starter-mcp-server-webmvc` + stdio profile
- [ ] Expose read-only tools to Claude Desktop/Cursor; write tools behind explicit flags
- [ ] Public `/mcp` endpoint with bearer auth and per-tool audit logging
- [ ] README snippet for Claude Desktop config

**Acceptance:** from Claude Desktop, “list my policies” and “price a 10-year quote” work
against the deployed API; no write tool is reachable without confirmation.

## Phase 4 — Claim document intake ⏳

- [ ] R2 presigned upload for claim attachments/signature
- [ ] Extract reason/category from uploaded text/PDF with human confirmation
- [ ] Claim status workflow: `SUBMITTED → UNDER_REVIEW → APPROVED/REJECTED → PAID`
- [ ] Audit trail (`claim_event`) and adjuster role

**Acceptance:** a user uploads a document, the assistant pre-fills the claim form, and the
user must confirm before submission.

## Phase 5 — Evals, observability, hardening ⏳

- [ ] Golden question set + tool-call assertions in CI (recorded fixtures, no live LLM)
- [ ] Token/cost budget per session; response cache keyed by normalized question
- [ ] OpenTelemetry traces (API + LLM spans), structured logs, dashboards
- [ ] Threat model: prompt injection via retrieved docs, tool abuse, IDOR regression tests
- [ ] Load test cold start; optional CDS/AppCDS for faster JVM boot

## Explicitly out of scope

- Real payment processing / PCI data
- Underwriting automation or claim auto-approval
- Multi-tenant agent hierarchy
- Native mobile apps

## Sequencing rationale

The AI layer is intentionally last-ish: tools need stable service methods, RAG needs a doc
corpus and a vector store, and MCP needs both. Building them before the domain/API exists
would repeat the archived project's mistake of coupling business logic to the view layer.
