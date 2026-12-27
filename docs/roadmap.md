# AgentMesh — Implementation Roadmap

## Phase 0: Project Foundation (Current)
- [x] Migrate monorepo to `pnpm` workspaces + Turborepo.
- [x] Establish shared `typescript-config`, `eslint-config`, Prettier, and Vitest.
- [x] Define canonical Zod schemas & lifecycle states in `packages/protocol`.
- [x] Define 22 session-scoped PostgreSQL tables in `packages/database` (Drizzle + Neon) and generate initial SQL migration.
- [x] Build provider-independent Vercel AI SDK adapter in `packages/ai`.
- [x] Build visitor sandbox session isolation foundation in `packages/sandbox`.
- [x] Build standalone authenticated worker service in `apps/worker`.
- [x] Scaffold all Phase 0 web routes (`/`, `/explore`, `/agents/new`, `/agents/[id]`, `/tasks`, `/tasks/new`, `/tasks/[id]`, `/workspaces`, `/workspaces/[id]`, `/trust`, `/trust/lab`, `/activity`, `/settings`, `/docs`) while preserving live Stitch UI pages.
- [x] Document `AGENTS.md`, `README.md`, `.env.example`, and `docs/*`.

## Phase 1: Cryptographic Identity, Discovery & DB Persistence (Next — Awaiting Approval)
- Connect `packages/database` to a live Neon PostgreSQL instance and run initial migration.
- Implement DB-backed Ed25519 key registration, challenge-response, and nonce replay prevention in `packages/identity`.
- Wire visitor `sandbox_sessions` cookie middleware into `apps/web`.

## Phase 2: Multi-Agent Teamwork, JIT Leases & Independent Verification
- Persist tasks, discovery runs, workspaces, messages, JIT permission leases, and verification receipts in PostgreSQL.
- Wire `apps/worker` execution attempts to isolated runner boundary.

## Phase 3: Adversarial Scenarios, Audit Chain & Hardening
- Persist attack runs and SHA-256 hash-chained `audit_events` per sandbox session.
- Add end-to-end Playwright verification across desktop and mobile viewports.
