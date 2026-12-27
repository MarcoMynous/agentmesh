# AgentMesh — System Architecture

## Overview

AgentMesh is a pnpm + Turborepo TypeScript monorepo structured around strict separation between:

- **Web Control Plane (`apps/web`)**: Next.js App Router frontend + server API routes, styled with Tailwind CSS semantic design tokens (Light/Dark/System) and deployed to Vercel.
- **Dedicated Execution Worker (`apps/worker`)**: Standalone persistent Node.js TypeScript service with internal Bearer-token authentication, cooperative cancellation, structured JSON logging, and an explicit isolated-runner boundary (never using `node:vm`).
- **CLI Runner & Protocol Test Suite (`apps/cli`)**: Judge-runnable command-line demos and automated protocol tests.

## Package Responsibilities

| Package | Purpose | Phase 0 Status |
| --- | --- | --- |
| `packages/protocol` | Canonical Zod schemas, lifecycle state enums, and typed `SignedMessageEnvelope`. | Implemented & tested |
| `packages/database` | Drizzle ORM + Neon PostgreSQL schema (22 session-scoped tables) & migration config. | Implemented & migration generated |
| `packages/ai` | Vercel AI SDK provider-independent adapter (OpenAI / Google / Anthropic) with timeout, cancellation, and truthful unconfigured state. | Implemented & tested |
| `packages/sandbox` | HMAC-SHA256 visitor sandbox session cookie signing, verification, expiry, and cross-session authorization guard. | Implemented & tested |
| `packages/ui` | Shared Tailwind `cn` helper, semantic badge classes, and Light/Dark design tokens. | Implemented |
| `packages/core` | Live in-memory Ed25519 + SHA-256 protocol engine powering the current hackathon demo & CLI. | Active (preserved) |
| `packages/identity` | Phase 1 DB-backed Ed25519 registration & nonce replay boundary. | Boundary & interface |
| `packages/discovery` | Phase 1+ DB-backed autonomous partner discovery boundary. | Boundary & interface |
| `packages/policy` | Phase 1+ JIT permission lease & authorization boundary. | Boundary & interface |
| `packages/trust` | Phase 1+ receipt-gated reputation & anti-Sybil ledger boundary. | Boundary & interface |
| `packages/verification` | Phase 1+ independent deliverable verification boundary. | Boundary & interface |
| `packages/typescript-config` | Shared strict TypeScript configs (`base.json`, `node.json`, `nextjs.json`). | Implemented |
| `packages/eslint-config` | Shared ESLint flat config baseline. | Implemented |
