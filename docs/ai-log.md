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


## Phase 2.1 Hardening Updates
- **Superficial Verification Replaced:** Identified that Phase 2's initial `evaluateRepositoryAuditFixture` relied on source-text substring checks (`includes(...)`), which a malicious patch containing decoy keywords could bypass. Replaced it with strict `POLICY_SPEC` JSON+Zod extraction and 26 behavioral test vectors (valid, invalid, boundary, regression) with zero `eval`/`node:vm`/shell execution.
- **Dedicated Worker Dispatch Wired:** Upgraded `apps/worker` from the Phase 0 `501` stub to real async `202 Accepted` collaboration execution with `409` duplicate protection, `AbortController` cancellation, and stale attempt sweeping.
- **Live AI Provider Status:** `AI_PROVIDER`, `AI_MODEL`, and provider API keys remain unconfigured by the owner; the orchestrator truthfully reports `configuration_unavailable` if `live_ai` is requested and defaults cleanly to explicitly labeled `deterministic_fixture` mode until credentials are added via environment variables.


## Phase 3 Governance & Reputation Updates
- Replaced Phase 2's flat `+3` reputation increment with the authoritative weighted formula `T = clamp(0.60Q + 0.30R + 0.10E - P, 0, 100)` in `packages/trust`.
- Added monotonic `stop_generation` fencing on `sandbox_sessions` and pre-commit race checks in `VerificationService` so stopped executions cannot commit late receipts or reputation credit even after session resumption.
- Verified the full Phase 3 verification gate (`tests/phase3-governance.test.ts`) live against Neon PostgreSQL (`3/3` passing in `99s`).


## Phase 4 Attack Laboratory & Regression Updates
- Built DB-backed `AttackLaboratoryService` reusing `IdentityService`, `TrustService`, `DiscoveryService`, and `VerificationService` with zero hardcoded defense verdicts.
- Added `verifyAuditChain` with non-destructive in-memory copy tamper simulation.
- Aligned `tests/phase2-collaboration.test.ts` reputation assertion to Phase 3's weighted trust formula (`T = clamp(0.60Q + 0.30R + 0.10E - P, 0, 100)`) and verified all 31 automated tests (`24/24` Vitest + `7/7` CLI) pass.


## Phase 5 Final Product Integration & QA Updates
- Consolidated `/explore`, `/tasks/new`, `/docs`, and `/activity` filters onto the authoritative PostgreSQL `/api/v1/*` backend so all 14 routes share consistent session-scoped state.
- Added `apps/worker/Dockerfile` and `docs/judge-walkthrough.md`.
- Verified multi-viewport responsiveness (1440x900, 1280x800, 768x1024, 390x844, 320px) and end-to-end Journeys A–E on the live Vercel deployment.


## Phase 6 Submission & Final Verification
- Completed secret/credential hygiene audit (0 exposed secrets).
- Produced final judge-facing README, one-page submission report (`docs/submission-report.md`), demo video script (`docs/demo-video-script.md`), and finalist technical guide (`docs/finalist-guide.md`).
- Re-ran the full release verification gate and fresh-session browser QA on the final production deployment.


## Final Live AI Execution Fix (Gemini 2.5 Flash)
- Configured encrypted server-side Gemini credentials (`AI_PROVIDER=google`, `AI_MODEL=gemini-2.5-flash`, `GOOGLE_GENERATIVE_AI_API_KEY`) on Vercel and verified live connectivity.
- Fixed `CollaborationOrchestrator.continueAfterApproval` in `packages/verification/src/orchestrator.ts` to preserve `executionMode`, provider/model, cumulative `aiTelemetry`, `parentAttemptId`, and `executionGeneration` across human approval pauses, prevent duplicate continuation calls/receipts, and fail closed truthfully if the live AI provider becomes unavailable (no silent fallback to `deterministic_fixture`).
- Upgraded `AgentMeshAIAdapter.generateStructuredProposal` in `packages/ai/src/index.ts` to default to 2 bounded retries on recoverable provider/structured-output errors while failing fast on non-recoverable auth/config errors and enforcing per-session budgets on every attempt.
- Added `tests/phase6-live-ai-fix.test.ts` and verified live Gemini approval-gate collaboration end-to-end on production.
