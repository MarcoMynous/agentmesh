# AgentMesh — Implementation Roadmap

## Phase 0: Project Foundation (Complete)
- [x] Migrate monorepo to `pnpm` workspaces + Turborepo.
- [x] Establish shared `typescript-config`, `eslint-config`, Prettier, and Vitest.
- [x] Define canonical Zod schemas & lifecycle states in `packages/protocol`.
- [x] Define 22 session-scoped PostgreSQL tables in `packages/database` (Drizzle + Neon).
- [x] Build provider-independent Vercel AI SDK adapter in `packages/ai`.
- [x] Build visitor sandbox session isolation foundation in `packages/sandbox`.
- [x] Build standalone authenticated worker service in `apps/worker`.
- [x] Scaffold all Phase 0 web routes while preserving live Stitch UI pages.

## Phase 0.1: Infrastructure & Foundation Verification (Complete)
- [x] Provision dedicated Neon PostgreSQL 17 dev database (`agentmesh-dev`) and apply Drizzle migration (`0000_salty_speed_demon.sql`).
- [x] Verify all 22 tables, composite session-scoped FKs, and duplicate-receipt uniqueness live against Neon (`tests/db-isolation.test.ts`).
- [x] Configure local gitignored `.env` with Neon URLs and securely generated random `WORKER_INTERNAL_SECRET` and `SESSION_SECRET`.
- [x] Start and verify live `apps/worker` HTTP `/health`, `401` internal auth rejection, `501` Phase 0 execution boundary, and clean `SIGTERM` graceful shutdown.
- [x] Fix Vercel pnpm monorepo deployment (`rootDirectory: apps/web`) and inspect live frontend routes, themes, and demo flows in browser.
- [x] Complete `@agentmesh/core` migration assessment (`docs/core-migration-plan.md`).

## Phase 1: Cryptographic Identity, Session Middleware & DB Persistence (Next — Awaiting Approval)
- Wire `@agentmesh/sandbox` cookie middleware into `apps/web` backed by `sandbox_sessions`.
- Implement DB-backed Ed25519 key registration, challenge-response, and nonce replay prevention in `packages/identity`.
- Configure chosen `AI_PROVIDER` / `AI_MODEL` and server-side API key.

## Phase 2: Multi-Agent Teamwork, JIT Leases & Independent Verification
- Persist tasks, discovery runs, workspaces, messages, JIT permission leases, and verification receipts in PostgreSQL.
- Dispatch `execution_attempts` to `apps/worker` via authenticated internal API.

## Phase 3: Adversarial Scenarios, Audit Chain & Hardening
- Persist `attack_runs` and SHA-256 hash-chained `audit_events` per sandbox session.
- Retire client-side `NetworkSnapshot` serialization and run full E2E verification.
