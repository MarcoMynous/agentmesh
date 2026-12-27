# AgentMesh — System Architecture

## Overview

AgentMesh is a pnpm + Turborepo TypeScript monorepo structured around strict separation between:

- **Web Control Plane (`apps/web`)**: Next.js App Router frontend + server API routes, styled with Tailwind CSS semantic design tokens (Light/Dark/System) and deployed to Vercel (`rootDirectory: apps/web`).
- **Dedicated Execution Worker (`apps/worker`)**: Standalone persistent Node.js TypeScript service with internal Bearer-token authentication, cooperative cancellation, structured JSON logging, and an explicit isolated-runner boundary (never using `node:vm`).
- **Database Layer (`packages/database`)**: Drizzle ORM + Neon PostgreSQL 17 (`agentmesh-dev`), enforcing session isolation at the schema level via composite `(session_id, id)` unique constraints and foreign keys across 22 tables.
- **CLI Runner & Protocol Test Suite (`apps/cli`)**: Judge-runnable command-line demos and automated protocol tests.

## Package Responsibilities

| Package | Purpose | Status |
| --- | --- | --- |
| `packages/protocol` | Canonical Zod schemas, lifecycle state enums, and typed `SignedMessageEnvelope`. | Verified (Phase 0) |
| `packages/database` | Drizzle ORM + Neon PostgreSQL schema (22 session-scoped tables) & applied SQL migration. | Verified live on Neon (Phase 0.1) |
| `packages/ai` | Vercel AI SDK provider-independent adapter (OpenAI / Google / Anthropic) with timeout, cancellation, and truthful unconfigured state. | Verified (Phase 0) |
| `packages/sandbox` | HMAC-SHA256 visitor sandbox session cookie signing, verification, expiry, and cross-session authorization guard. | Verified (Phase 0 & 0.1) |
| `packages/ui` | Shared Tailwind `cn` helper, semantic badge classes, and Light/Dark design tokens. | Verified (Phase 0) |
| `packages/core` | Live in-memory Ed25519 + SHA-256 protocol engine powering the current hackathon demo & CLI (migration plan in `docs/core-migration-plan.md`). | Active (preserved) |
| `packages/identity` | Phase 1 DB-backed Ed25519 registration, PoP challenges, 12-step message verification, atomic replay protection & key revocation. | Verified live on Neon (Phase 1) |
| `packages/discovery` | Phase 2 deterministic 40/35/15/10 weighted discovery engine persisted in `discovery_runs`. | Verified live on Neon (Phase 2) |
| `packages/policy` | Phase 1+ JIT permission lease & authorization boundary. | Boundary & interface |
| `packages/trust` | Phase 1+ earned reputation & anti-Sybil ledger boundary. | Boundary & interface |
| `packages/verification` | Phase 2 independent verification engine, repository audit fixture, 10-agent seed, 3-agent orchestrator, and signed receipts. | Verified live on Neon (Phase 2) |
| `packages/typescript-config` | Shared strict TypeScript configs (`base.json`, `node.json`, `nextjs.json`). | Verified |
| `packages/eslint-config` | Shared ESLint flat config baseline. | Verified |
