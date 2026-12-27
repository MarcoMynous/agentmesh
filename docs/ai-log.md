# AgentMesh — AI Usage & Engineering Log

## What AI Was Used For
- Designing and scaffolding the pnpm + Turborepo monorepo architecture, Drizzle ORM PostgreSQL schema (22 session-scoped tables), Zod protocol contracts, Vercel AI SDK adapter, and standalone worker boundary.
- Provisioning the dedicated Neon PostgreSQL 17 dev database (`agentmesh-dev`), applying and verifying the initial Drizzle migration, and writing database-backed isolation tests (`tests/db-isolation.test.ts`).
- Converting Stitch HTML/CSS design exports into responsive React + Next.js App Router pages using semantic Light/Dark Tailwind tokens.
- Diagnosing and fixing live Vercel pnpm monorepo build configuration and PostgreSQL composite foreign key constraint ordering.

## Errors Identified & Fixed
- **PostgreSQL `42830` composite FK error during live Neon migration**: `uniqueIndex(...)` in Drizzle emits `CREATE UNIQUE INDEX` *after* `ALTER TABLE ADD CONSTRAINT FOREIGN KEY`, which PostgreSQL rejects for composite FKs (`agents`, `tasks`, `workspaces`, `receipts`). Fixed by using inline `unique(...)` table constraints and regenerating `0000_salty_speed_demon.sql`.
- **Vercel `NEXT_NO_VERSION` error after pnpm migration**: Under strict pnpm, `next` is not hoisted to root `node_modules`. Fixed by configuring Vercel project `rootDirectory: "apps/web"` with `apps/web/vercel.json`.
- **Offline font build failure**: Replaced `next/font/google` with standard `<link>` font loading so production builds succeed deterministically offline.

## Rejected Suggestions / Safeguards
- Rejected adding Redis, Inngest, Kubernetes, or LangChain.
- Rejected using `node:vm` for untrusted code execution.
- Rejected inventing or hardcoding AI provider API keys; left `AI_PROVIDER` / API keys unconfigured until user supplies them.
