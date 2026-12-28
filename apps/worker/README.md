# AgentMesh Dedicated Worker (`apps/worker`)

Standalone HTTP orchestration worker for asynchronous collaboration attempts, cooperative cancellation, and stale-attempt sweeping.

## Required Environment Variables
- `DATABASE_URL` — Neon PostgreSQL connection string
- `WORKER_INTERNAL_SECRET` — Random >=32-byte secret shared with `apps/web` (`Authorization: Bearer ...`)
- `WORKER_PORT` — Listening port (default `4100`)
- Optional Live AI: `AI_PROVIDER` (`openai` | `google` | `anthropic`), `AI_MODEL`, and matching provider API key

## Endpoints
- `GET /health` — Public health check (exposes zero secrets)
- `POST /internal/attempts` — Authenticated async mission start (`202 Accepted`, `409 Conflict` duplicate guard)
- `GET /internal/attempts/:id` — Authenticated attempt status
- `POST /internal/attempts/:id/cancel` — Authenticated cooperative `AbortController` cancellation

## Deployment
Build from the monorepo root:
```bash
docker build -f apps/worker/Dockerfile -t agentmesh-worker .
```
Once hosted (e.g., Render, Fly.io, or Railway), set `WORKER_URL` and `WORKER_INTERNAL_SECRET` in Vercel Environment Variables to switch `apps/web` from the bounded `25s` serverless fallback to dedicated worker dispatch.
