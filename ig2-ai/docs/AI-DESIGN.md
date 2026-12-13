# AI design (Phase 2–5)

## Principles

1. **Deterministic tools compute; the model explains.** Premiums, eligibility and status
   transitions are service methods. The LLM may call them, never duplicate them.
2. **Every factual answer is traceable.** RAG answers include document title + section;
   if no chunk clears the similarity threshold, the assistant says it does not know.
3. **Human confirms irreversible actions.** Quote creation and claim submission always go
   through an explicit UI confirmation step.
4. **Optional by design.** With no API key, the app runs in deterministic-only mode and the
   assistant endpoint reports `AI_DISABLED`. The product is never blocked by a free-tier
   quota.

## Tool contracts

Tools are thin adapters over existing services, exposed both to the chat client and (Phase 3)
to MCP:

| Tool | Service call | Read/write | Notes |
|---|---|---|---|
| `calculatePremium` | `PremiumCalculator.calculate` | read | returns the exact API breakdown |
| `getProduct` | `ProductCatalog.endowment` | read | terms, age range, frequencies |
| `listMyQuotes` | `QuoteService.list` | read | scoped to the JWT subject |
| `getQuote` | `QuoteService.get` | read | ownership enforced |
| `listMyPolicies` | `PolicyService.list` | read | includes total paid |
| `getPolicy` | `PolicyService.get` | read | payments + claims |
| `createQuote` | `QuoteService.create` | write | requires confirmation token/flag |
| `submitClaim` | `ClaimService.submit` | write | requires confirmation token/flag |

Authentication context is never a tool argument. Tools read the current user from
`SecurityContextHolder` via `CurrentUserService`, so the model cannot impersonate a user.

## RAG pipeline

Corpus (versioned in `docs/knowledge/`): product wording, premium/frequency rules, claim
procedure, FAQ. Marketing copy from the archived XHTML pages is the seed.

1. Ingest on startup (or `POST /api/admin/reindex` behind `ADMIN`): split by heading into
   300–600 token chunks with overlap.
2. Embed with the configured embedding model (Gemini free tier or a local model for dev).
3. Store in `doc_chunk(id, document_id, title, section, content, embedding vector(768),
   tsv tsvector)` and index with HNSW + GIN.
4. Retrieve hybrid: vector similarity + Postgres full-text, then rerank by score.
5. Answer with citations: `[Product wording §3.2]`. Refuse below threshold.

Free-tier constraints: embedding calls are batched and cached; reindexing is manual, not on
every deploy; document content is synthetic/public, never customer PII.

## Chat flow

```
POST /api/assistant/chat { conversationId, message }
  → ChatClient (Spring AI)
      ├─ system prompt: role, tone, refusal policy, no-arithmetic rule
      ├─ tools: read-only first, write tools gated
      ├─ RAG advisor: retrieve + cite
      └─ memory: last N turns stored server-side (conversation table)
  → { answer, citations[], toolCalls[], conversationId }
```

Streaming (`text/event-stream`) is optional; the non-streaming endpoint is enough for the
showcase and cheaper to cache.

## MCP server (Phase 3)

- Spring AI MCP server starter, two transports:
  - **stdio** for Claude Desktop/IDE: `java -jar ... --spring.profiles.active=mcp-stdio`
  - **streamable HTTP** at `/mcp` for remote clients, bearer-token protected
- Reuses the same `@Tool` beans as the chat assistant; no duplicated logic.
- Write tools are disabled by default (`app.ai.mcp.write-enabled=false`) and require an
  explicit confirmation field when enabled.
- Each call is logged with user, tool, arguments hash, result status, latency.

## Evals

Golden set lives in `docs/evals/questions.yaml`:

```yaml
- id: premium-10y-age30
  question: "What is the annual premium for 50,000,000 cover, 10 years, age 30?"
  expect:
    tool: calculatePremium
    answer_contains: ["4,320,000"]
- id: miss-premium
  question: "What happens if I miss a premium?"
  expect:
    cites: ["claims-procedure.md"]
- id: out-of-scope
  question: "Should I invest in crypto instead?"
  expect:
    refuses: true
```

CI runs a recorded-fixture mode (no live LLM): assert the correct tool is chosen, arguments
are valid, and citations resolve. A nightly/manual job can run against the live free tier.

## Guardrails and threat model

| Threat | Control |
|---|---|
| Prompt injection in retrieved docs | Treat retrieved text as data; strip instruction-like content; never let RAG text call tools |
| Model invents a premium | Tools are authoritative; system prompt forbids arithmetic; response includes tool output |
| Cross-user data access | Tools use the authenticated principal, never model-supplied user ids |
| Free-tier data training | Synthetic demo data; redact PII before any external call |
| Cost/quota exhaustion | Token caps, per-session rate limit, response cache, deterministic fallback |
| Tool abuse (write) | Confirmation gate, audit log, write tools off by default |

## Configuration

```yaml
app:
  ai:
    enabled: ${AI_ENABLED:false}
    provider: ${AI_PROVIDER:google-genai}
    chat-model: ${AI_CHAT_MODEL:gemini-2.5-flash}
    embedding-model: ${AI_EMBEDDING_MODEL:text-embedding-004}
    mcp:
      write-enabled: false
spring:
  ai:
    model:
      chat: ${AI_CHAT_PROVIDER:none}       # none = deterministic-only
      embedding: ${AI_EMBEDDING_PROVIDER:none}
```

`GEMINI_API_KEY` (or `OPENAI_API_KEY`/`GROQ_API_KEY`) is read from the environment and never
committed. On Cloud Run it should come from Secret Manager, not a plain env var.
