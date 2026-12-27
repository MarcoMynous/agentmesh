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

## Phase 2: Multi-Agent Teamwork, JIT Leases & Independent Verification (Next — Awaiting Approval)
- Persist tasks, discovery runs, workspaces, messages, JIT permission leases, and verification receipts in PostgreSQL.
- Dispatch `execution_attempts` to `apps/worker` via authenticated internal API.

## Phase 3: Adversarial Scenarios, Audit Chain & Hardening
- Persist `attack_runs` and full trust ledger transitions in PostgreSQL.
- Retire client-side `NetworkSnapshot` serialization.
