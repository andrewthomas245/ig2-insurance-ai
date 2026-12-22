# ADR 0001 — Rebuild the archived app instead of migrating it

- **Status:** accepted
- **Date:** 2026-12-13
- **Context:** archived project `talent-group-two-final-project` (Spring Boot 2.0.4, Java 8,
  JSF 2.2 + PrimeFaces 7, MySQL, 2020)

## Context

The archived application is a student project with no production users or data. It has:

- no REST API (100% server-rendered JSF),
- no meaningful tests, no build plugin, committed build output,
- IDOR-prone lookups (`fetchByQuote(id)` with no ownership filter),
- an `addressid == quoteid == beneficiaryid` assumption in update/delete,
- `double` money, `java.util.Date`, `ddl-auto=update`,
- business rules (premium factors) hard-coded in a 60-line `if/else`.

The real assets are the ERD, screen flows and business rules. The code is a liability.

## Decision

Rebuild on Spring Boot 4.2 / Java 21 / Postgres / React 19, reusing the domain model and
business rules. The archive was originally kept read-only as a reference and was later
removed from the repository; the rules remain documented here and in `BUSINESS-FLOW.md`.
Do not upgrade JSF in place, do not port the view beans, and do not attempt a
lift-and-shift.

## Alternatives considered

| Option | Why rejected |
|---|---|
| In-place upgrade to Boot 3/4 + Jakarta Faces 4 + PrimeFaces 14 | 2–3 weeks of mechanical work, but keeps no API, no tests, and the same view-coupled logic; blocks MCP/RAG |
| Keep JSF, add a REST layer and an AI chat | Two rendering models, duplicated auth, PrimeFaces + Spring integration is niche; worst of both |
| Lift-and-shift to a new host | Carries every defect forward and changes nothing that matters |
| Full rewrite (chosen) | Small codebase (~3.5k LOC, ~30 pages), no data migration risk; defects are removed by construction |

## Consequences

**Positive**

- API-first means tools, MCP and a SPA reuse the same services.
- Rate-table pricing is auditable and unit-testable; AI tools can query it.
- Ownership checks, `BigDecimal`, `java.time`, Flyway and optimistic locking are defaults.
- The stack is hireable and supported.

**Negative / mitigations**

- More upfront UI work than a JSF upgrade → keep the UI to five focused screens.
- Two deployables (API + SPA) → Cloudflare Pages and Cloud Run free tiers.
- Free-tier JVM limits (512 MB–1 GiB) → 1 GiB Cloud Run, serial GC, lazy init, no local
  embedding model in the API process.
- No legacy data migration → acceptable because there is no production data; if that
  changes, write an import job against the exported MySQL dump, not against JSF beans.

## Follow-ups

- Phase 2: AI tools, RAG, citations (`AI-DESIGN.md`).
- Phase 3: MCP server.
- Add regression tests for ownership checks before any multi-user deployment.
