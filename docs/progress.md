# AgentMesh — Engineering Progress Log

## Completed — Phase 0 & Phase 0.1 (Infrastructure & Foundation Verification)
- **Monorepo & Tooling**: Migrated to `pnpm` workspaces (`pnpm-workspace.yaml`) + Turborepo (`turbo.json`), strict TypeScript configs, ESLint flat config, Prettier, and Vitest.
- **Neon PostgreSQL (Verified Live)**:
  - Provisioned dedicated Neon PostgreSQL 17 dev project `agentmesh-dev` (`lucky-band-01320266`, database `agentmesh`).
  - Fixed composite foreign-key unique constraints (`unique(...)` instead of `uniqueIndex(...)` on `agents`, `tasks`, `workspaces`, `receipts`) discovered during live Postgres migration.
  - Applied initial migration (`packages/database/drizzle/0000_salty_speed_demon.sql`) and verified all **22 public tables** + `drizzle.__drizzle_migrations` live in Neon.
  - Verified live DB connectivity, cross-session FK isolation rejection, and duplicate-receipt unique constraint rejection via `tests/db-isolation.test.ts` (PASS).
- **Local Environment**: Created gitignored `.env` (`0600`) with Neon `DATABASE_URL` / `DIRECT_DATABASE_URL` and 64-hex-char random `WORKER_INTERNAL_SECRET` and `SESSION_SECRET`.
- **Dedicated Worker (`apps/worker`, Verified Live)**:
  - Started `node apps/worker/dist/index.js` locally and verified real HTTP `GET /health` (`200`, `databaseConfigured: true`, `internalAuthConfigured: true`), unauthorized `POST /internal/attempts` (`401`), wrong-token (`401`), valid-token Phase 0 boundary (`501`), unknown cancel (`404`), and clean `SIGTERM` graceful shutdown (`exit 0`).
- **Vercel Monorepo Deployment Fix**: Configured Vercel project `rootDirectory: "apps/web"` with `apps/web/vercel.json` so pnpm + Turborepo builds cleanly on Vercel.
- **Engine Migration Assessment**: Documented full `@agentmesh/core` migration plan in `docs/core-migration-plan.md`.

## Pending / External Prerequisites
- **AI Provider Configuration (Awaiting User Decision)**: `AI_PROVIDER`, `AI_MODEL`, and the corresponding server-side API key (`GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`) are intentionally left blank in `.env` until the user chooses a provider and supplies a key for Phase 1+.
- **Phase 1 Implementation**: Stopped at the Phase 0.1 gate awaiting user approval.
