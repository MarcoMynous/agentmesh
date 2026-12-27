# AgentMesh — Implementation Roadmap

## Phase 0 & 0.1: Project Foundation & Infrastructure Verification (Complete)
- [x] pnpm + Turborepo monorepo, strict TypeScript, ESLint, Prettier, Vitest.
- [x] Neon PostgreSQL 17 (`agentmesh-dev`), Drizzle migrations, DB-backed isolation tests.
- [x] Standalone `apps/worker` HTTP/auth/graceful-shutdown verification.
- [x] Vercel `apps/web` deployment & responsive mobile drawer fix.

## Phase 1: Agent Identity & Communication Protocol (Complete)
- [x] Extend `@agentmesh/protocol` with 7 structured message types, domain-separated signing contexts, and registration/challenge schemas.
- [x] Apply additive Drizzle migration `0001_clear_lady_bullseye.sql` (24 tables total, atomic replay & messageId unique indexes).
- [x] Implement `@agentmesh/identity` (Ed25519 PoP, 12-step message verification, concurrent replay protection, key revocation, agent suspension/stop).
- [x] Implement session-scoped `/api/v1/*` endpoints with HMAC cookie auth, bounded payloads, and rate limiting.
- [x] Connect `NetworkProvider` registration/session sync to `/api/v1/*` while preserving stateless demos.
- [x] Pass all 21 mandatory security tests against live Neon PostgreSQL (`tests/phase1-security.test.ts`).
- [x] Publish `docs/protocol.md`.

## Phase 2: Multi-Agent Teamwork, Discovery & Independent Verification (Complete)
- [x] Configure Vercel `DATABASE_URL` + `SESSION_SECRET` encrypted env vars.
- [x] Add bounded retries & per-session budgets to `@agentmesh/ai`.
- [x] Build synthetic `fixtures/repository-audit` with 4 deliberate defects and immutable acceptance tests.
- [x] Implement weighted 40/35/15/10 `@agentmesh/discovery` persisted in `discovery_runs`.
- [x] Implement 10-agent synthetic seed, 3-agent Atlas → Nova → Vex orchestrator, and `@agentmesh/verification` signed receipts.
- [x] Expose `/api/v1/sessions/seed`, `/api/v1/tasks*`, and `/api/v1/workspaces*`.
- [x] Pass all 24 automated Phase 2 tests against live Neon PostgreSQL (`tests/phase2-collaboration.test.ts`).

## Phase 3: Weighted Trust Engine, JIT Leases, Adversarial Runs & Hardening (Next — Awaiting Approval)
- Persist `attack_runs` and full trust ledger transitions in PostgreSQL.
- Retire client-side `NetworkSnapshot` serialization.
