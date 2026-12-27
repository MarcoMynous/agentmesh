# AgentMesh — AI Usage & Engineering Log

## What AI Was Used For
- Designing and scaffolding the pnpm + Turborepo monorepo architecture, Drizzle ORM PostgreSQL schema (22 session-scoped tables), Zod protocol contracts, Vercel AI SDK adapter, and standalone worker boundary.
- Converting Stitch HTML/CSS design exports into responsive React + Next.js App Router pages using semantic Light/Dark Tailwind tokens.
- Writing automated unit and protocol tests (`vitest` + `tsx --test`).

## Errors Identified & Fixed
- **Offline font build failure**: `next/font/google` attempted remote fetches during sandboxed builds; replaced with standard `<link>` font loading so production builds succeed deterministically offline.
- **Type mismatches on Trust & Safety redesign**: Caught and fixed `Agent` vs `AgentProfile`, `globalEmergencyStop` vs `emergencyStop`, and `PermissionLease` property names via strict TypeScript checking.
- **Preservation vs. reset decision**: Before restructuring the repo for Phase 0, confirmed with the user to upgrade in place so the live Vercel hackathon deployment stayed intact while adding the full Phase 0 foundation.

## Rejected Suggestions / Safeguards
- Rejected adding Redis, Inngest, Kubernetes, or LangChain (unnecessary infrastructure for MVP).
- Rejected using `node:vm` for untrusted code execution; documented an explicit OS/container isolated runner interface instead.
- Rejected fake placeholder verification helpers in `packages/identity` and `packages/ai`; unconfigured credentials return an explicit `configuration_unavailable` status.
