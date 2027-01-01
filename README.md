# VELA

**Live:** https://vela-kappa-two.vercel.app

Payments run in Stripe test mode.

The free tier needs a sign-up; there's no no-signup demo yet.

**Knowledge Intelligence Platform** — upload documents, ask questions, and let a pure-TypeScript analytical pipeline find the patterns you'd miss by eye.

VELA sits at the intersection of retrieval-augmented generation and unsupervised knowledge organization. Under the hood, a five-stage pipeline called **LAMINAR** clusters documents, detects temporal access patterns, builds a co-occurrence knowledge graph, predicts cascading relationships, and surfaces multi-scale fractal structure — all in pure TypeScript, with zero external ML dependencies, running on Convex's edge runtime.

---

## The interesting part: LAMINAR

Most RAG products stop at "embed and retrieve." LAMINAR is what happens when you ask: *what else is in the corpus?*

| Stage | What it does | Core math |
|---|---|---|
| 1. **ARCHIPELAGOS** | Clusters documents into coherent groups | TF-IDF vectorization + K-Means++ with BIC-driven optimal-K selection |
| 2. **CURRENTS** | Detects periodicity in document access | FFT over access trajectories + Hurst exponent for long-memory detection |
| 3. **CHANNELS** | Builds a knowledge graph across documents | Four-signal edge fusion (semantic, temporal, co-occurrence, reference) |
| 4. **CASCADE** | Predicts downstream impact of a query | Bidirectional BFS across the CHANNELS graph |
| 5. **DEPTHS** | Surfaces multi-scale structure | Fractal pattern recognition across the cluster hierarchy |

Every stage is implemented as pure TypeScript in `convex/laminar/` — no Python sidecar, no scikit-learn, no embedding API calls past the initial document ingest. The design choice is deliberate: the entire pipeline runs inside a single Convex function, so there is no cross-service RPC latency and no deployment surface to manage.

A bounded-context rule (**SC2**) is enforced in CI: pure-TS LAMINAR files may not import from `convex/_generated`. Data flows in only through a single bridge function (`internal.documents.getForLaminar`). This keeps the math testable in isolation — the pure-TS LAMINAR stages carry **127 unit tests against the math** — and the runtime wiring swappable.

---

## Architecture

```mermaid
flowchart LR
    User[User] -->|HTTPS| Next[Next.js 16 App Router<br/>React 19, TS strict]
    Next -->|JWT| Clerk[Clerk Auth]
    Next -->|WebSocket| Convex[Convex Backend]
    Next -->|Checkout| Stripe[Stripe Billing]

    subgraph Convex
        direction TB
        API[Public mutations/queries] --> Cache[AI Response Cache<br/>djb2 content hash, 24h TTL]
        Cache --> Rate[Sliding-Window Rate Limiter<br/>10/min + 60/hr]
        Rate --> Claude[Claude API<br/>claude-sonnet-4, streaming]
        API --> LAMINAR[LAMINAR Pipeline<br/>5 stages, pure TS]
        LAMINAR --> DL[Retry + DLQ<br/>exp. backoff, 3 attempts]
    end

    Convex -->|Structured logs| Sentry[Sentry<br/>env-gated]
    Stripe -->|Webhooks| Convex
    Next -.->|Deploy| Vercel[Vercel]
```

**Subsystems** (by nautical codename):

- **LAMINAR** — knowledge organization pipeline (described above)
- **COMPASS** — full-text search with access-event weighting
- **LIGHTHOUSE** — AI Q&A with RAG + streaming Claude responses
- **PORT** — document upload, processing, status tracking
- **HELM** — dashboard with LAMINAR summary widgets
- **MAIDEN VOYAGE** — new-user onboarding overlay

---

## Key architectural decisions

Three decisions shaped the project more than any others.

### Why Convex over Postgres + a separate realtime layer

Per-user data isolation is easier to enforce at the query-function level than across multiple services. Every Convex function receives an auth context; the multi-tenant boundary is a single pattern (`identity.subject` as `userId`) applied consistently. Real-time sync is native — no second websocket service to deploy, scale, and keep consistent with the primary datastore. The tradeoff is vendor lock-in and a smaller ecosystem; accepted because the product's differentiation is LAMINAR, not the storage layer.

### Why pure TypeScript for LAMINAR

The obvious path is a Python ML service behind an HTTP boundary. VELA deliberately rejects that: all five stages run inside a single Convex function. Benefits — zero cross-service latency, edge-runtime compatible, testable without containers, deployable as a single artifact. Cost — hand-written TF-IDF, K-Means++, FFT, and BFS implementations instead of library imports. The bet: for a corpus bounded by realistic user scale (hundreds to low thousands of documents), the hand-rolled implementations are fast enough, and the operational simplicity pays back every time a deploy happens.

### Why content-addressed cache keys for AI responses

The cache key is a djb2 hash of `(normalized query + sorted doc content hashes + model + maxTokens)`. When a source document is edited, its content hash changes, so the key misses naturally — no explicit invalidation pass required. The cache is therefore correct-by-construction even if a document update path forgets to call an invalidation hook. Tradeoff: cache entries for stale versions live until TTL expiry instead of being reclaimed immediately. Accepted because correctness matters more than cache-size optimality at this scale.

---

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript strict (`exactOptionalPropertyTypes`), Tailwind CSS v4, shadcn/ui |
| Backend | Convex (real-time, TypeScript-native) |
| Auth | Clerk (Google, GitHub, email) |
| Billing | Stripe (3 tiers: Free / Individual $15/mo / Team $25/user) |
| AI | Anthropic Claude API (`claude-sonnet-5-6`), streaming |
| Monitoring | Sentry (`@sentry/nextjs`), env-gated |
| Testing | Vitest, convex-test, Playwright |
| Deployment | Vercel + Convex Cloud |
| Docs | TypeDoc |

---

## Quick start

**Prerequisites:** Node 20+, npm, a Convex account, a Clerk account, a Stripe account (test mode is fine), an Anthropic API key.

```bash
git clone <repo>
cd vela
npm install
cp .env.example .env.local
# Fill in the 21 variables — see .env.example for subsystem groupings
npx convex dev          # in one terminal
npm run dev             # in another
```

Open http://localhost:3000.

---

## Available scripts

```bash
npm run dev              # Next.js dev server
npm run build            # Production build
npm run lint             # ESLint

npm run test             # Vitest — unit suite
npm run test:coverage    # Vitest with coverage report
npm run test:convex      # convex-test subset (Convex mutations/queries)
npm run test:frontend    # Frontend-only test project
npm run test:e2e         # Playwright E2E (requires Clerk test credentials)
npm run test:e2e:headed  # Playwright with a visible browser
npm run test:all         # Everything

npm run docs:api         # Generate TypeDoc for 11 pure-TS entry points
```

---

## Project structure

```
vela/
├── src/
│   ├── app/                   # Next.js App Router pages
│   │   ├── (marketing)/       # Landing, Server Components only
│   │   ├── dashboard/         # HELM
│   │   ├── documents/         # PORT
│   │   ├── search/            # COMPASS
│   │   ├── lighthouse/        # LIGHTHOUSE
│   │   └── archipelagos/      # LAMINAR cluster view
│   └── lib/
│       ├── logger.ts          # Next.js → Sentry forwarder, PII scrubbing
│       └── env.ts             # Typed env var access + validation
├── convex/
│   ├── laminar/               # Pure-TS pipeline (SC2 boundary enforced)
│   │   ├── tfidf.ts
│   │   ├── kmeans.ts
│   │   ├── confidence.ts
│   │   ├── temporal.ts
│   │   ├── cooccurrence.ts
│   │   ├── pipeline.ts
│   │   ├── processors.ts
│   │   ├── engine.ts          # Convex orchestration layer
│   │   ├── graph.ts
│   │   ├── runner.ts
│   │   ├── cascade.ts
│   │   └── fractal.ts
│   ├── lib/                   # Pure-TS utilities
│   │   ├── rateLimitCore.ts
│   │   ├── cacheKey.ts
│   │   ├── retry.ts
│   │   └── log.ts             # JSON logger (Convex runtime)
│   ├── ai.ts                  # LIGHTHOUSE — Claude integration
│   ├── aiCache.ts             # Content-addressed response cache
│   ├── rateLimit.ts           # Sliding-window mutation layer
│   ├── retryQueue.ts          # DLQ operations
│   ├── documents.ts
│   ├── search.ts
│   └── schema.ts
├── tests/
│   └── e2e/                   # Playwright specs
├── .github/workflows/
│   ├── ci.yml
│   ├── laminar-boundary.yml
│   └── brand-compliance.yml
├── .env.example               # All 21 env vars, grouped by subsystem
├── next.config.ts             # CSP + 7 security headers
├── vitest.config.ts
├── playwright.config.ts
└── typedoc.json
```

---

## Testing

**216 tests across 14 files.** Unit tests run in ~275ms; Playwright E2E specs are scaffolded separately and require Clerk test credentials to execute.

Coverage lives where it earns its keep — the pure-TS LAMINAR stages and the pure-TS ops-layer utilities (rate limiter, cache key, retry). The strategy:

- **Pure-TS core (127 LAMINAR tests + 39 ops-utility tests):** Vitest against plain TypeScript. Fast, deterministic, no harness needed. TF-IDF, K-Means++, silhouette, BIC, DFT periodicity, Hurst exponent, cosine similarity, rate-limit filtering, cache-key determinism, retry backoff math.
- **Convex functions:** `convex-test` for in-process mutation/query testing with a fake identity context. Validates the bridge layer (`getForLaminar`) and multi-tenant isolation.
- **End-to-end:** Playwright specs cover the critical user paths (landing → auth → dashboard → upload → search → cluster view → Q&A → help). Scaffolded; run locally against a deployed preview with Clerk test credentials.

Honest gaps (would be tier-2 work in a commercial version):

- No component-level React tests yet
- Stripe webhook handler has no dedicated tests (covered indirectly via integration)
- `convex/ai.ts` streaming path is tested through the cache, not the streaming logic itself

---

## CI/CD

Three GitHub Actions workflows are defined in `.github/workflows/`:

- **`ci.yml`** — TypeScript (`tsc --noEmit`), ESLint, all Vitest tests with coverage, bundle-size check.
- **`laminar-boundary.yml`** — enforces SC2 boundary: pure-TS LAMINAR files must have zero `convex/_generated` imports. Also validates the bounded-context rule (5 Convex-side orchestration files) and Rule 3b auth presence.
- **`brand-compliance.yml`** — forbids generic Tailwind blue/cyan classes, spinners (VELA uses custom wave animations), prohibited copy ("workflow," "optimize," "efficiency," "Get started"), and generic loading text.

Under credential scope, these workflows are configured and ready to gate merges once production GitHub Secrets (`CONVEX_DEPLOY_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, E2E Clerk credentials) are provisioned and branch protection on `main` is enabled. The workflow definitions themselves are the artifact; enforcement wiring is deliberately out of scope — see Current state below.

---

## Observability

**Sentry** via `@sentry/nextjs`, env-gated. The application runs identically without `SENTRY_DSN` set — there are no hard dependencies, just no-op forwarders.

The logging is split by runtime because Sentry's SDK cannot run inside Convex:

- `src/lib/logger.ts` — Next.js side, forwards to Sentry with PII scrubbing.
- `convex/lib/log.ts` — pure-TS structured JSON logger for the Convex runtime. Logs flow to Convex's built-in log stream, which can be tailed via the Convex dashboard.

A custom `global-error.tsx` captures uncaught exceptions to Sentry with VELA's nautical branding, so the user-facing error UI remains on-brand even when the app crashes.

---

## Security

- **CSP + 7 security headers** in `next.config.ts` — scoped allowlist for Clerk, Convex, Stripe, Sentry. HSTS is production-gated (off in dev).
- **Sliding-window rate limiting** on LIGHTHOUSE: 10 requests per minute (burst) + 60 per hour (sustained). Atomic mutations — no TOCTOU. Pure-TS core in `convex/lib/rateLimitCore.ts` is exhaustively tested (14 tests including burst-then-wait and mutation-safety cases).
- **Multi-tenant isolation** at the query function level. Every data-touching mutation/query resolves `identity.subject` and scopes queries accordingly.
- **Stripe webhook verification** via signed payloads, with idempotency guarded by event ID.
- **Input sanitization** on all user-facing text fields via DOMPurify before rendering.

Known open items documented as intentional tradeoffs:

- `'unsafe-inline'` and `'unsafe-eval'` remain in the `script-src` CSP directive pending a nonce-based migration (paired with a middleware refactor).
- The monthly quota check in `convex/ai.ts` has a residual TOCTOU window; fix is the same atomic mutation pattern used by the rate limiter. Accepted under credential scope, documented in CLAUDE.md so it isn't "discovered" and patched in isolation.

---

## Operational features

**AI response cache** — content-addressed djb2 hash of `(normalized query + sorted doc content hashes + model + maxTokens)`, 24-hour TTL. Cache hits still fire `accessEvents` because behavioral signal should be truthful regardless of cache state. A `metadata.cached` flag surfaces the hit to the UI for honesty.

**Retry + dead-letter queue** — LAMINAR pipeline failures retry with exponential backoff and bounded jitter (±20%). Default policy: 3 attempts, 1s base, 60s max. Permanent failures land in a `deadLetterJobs` table with an operator resolution workflow. Retry state (`attempt`, `firstAttemptAt`) is threaded through scheduler arguments so retries are stateless across invocations.

---

## Environment variables

All 21 variables are documented in [`.env.example`](./.env.example), grouped by subsystem:

- **Convex** — `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOY_KEY`
- **Clerk** — publishable/secret keys, webhook secret, sign-in/sign-up URLs
- **Stripe** — secret key, webhook secret, price IDs (Individual, Team)
- **Anthropic** — `ANTHROPIC_API_KEY`
- **Sentry** (optional, env-gated) — `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`
- **E2E** (testing only) — `E2E_CLERK_USER_EMAIL`, `E2E_CLERK_USER_PASSWORD`

---

## Deployment

VELA deploys to **Vercel** (frontend) + **Convex Cloud** (backend), coupled via `NEXT_PUBLIC_CONVEX_URL` and `CONVEX_DEPLOY_KEY`.

Under credential scope, the deployed instance runs the application with development/test-mode credentials for Stripe and Clerk. Production-grade deployment (live Stripe mode, production Clerk instance, Sentry project wiring, branch-protected CI) is deliberately out of scope — see Current state below.

---

## Current state

VELA is a solo-built portfolio project, not a live commercial product. The application code and architecture are complete and deployed as a pre-seeded demo; the remaining work to turn it into a production SaaS is operational wiring rather than engineering.

What that means concretely:

- **Stripe, Clerk, and Sentry are implemented in code** but wired for test/development environments. Stripe runs in test mode, Clerk uses test keys (`pk_test_` / `sk_test_`), and no Sentry project is provisioned (the SDK is installed and env-gated — absent `SENTRY_DSN`, it no-ops cleanly).
- **CI workflows are defined but not gating merges.** GitHub Secrets aren't set and branch protection on `main` is off. The workflow files themselves are the artifact; enabling enforcement is a configuration step.
- **The live deployment is a pre-seeded demo account** rather than a multi-tenant production system.

This scope was deliberate. The architecture, the math, the bounded contexts, and the operational-feature implementations are demonstrable here; the remaining work (live Stripe products, production Clerk instance, Sentry DSN wiring, CI enforcement) is separate from the engineering credential this project represents.

Honest gaps within credential scope — things that would be tier-2 work in a commercial version:

- Some React components lack unit tests
- The CSP still permits `unsafe-inline` / `unsafe-eval` in `script-src`
- Cache invalidation for edited documents is key-miss-based rather than explicit
- `convex/ai.ts` has a residual TOCTOU window on the monthly quota check

The tech is real and the tradeoffs are deliberate. If anything here is interesting, happy to walk through it.

---

## License

Proprietary. All rights reserved.
