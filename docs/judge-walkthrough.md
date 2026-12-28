# AgentMesh — Judge Walkthrough (`docs/judge-walkthrough.md`)

Live production deployment: `https://agentmesh-jade.vercel.app`

Every visitor automatically receives an isolated, cookie-scoped Neon PostgreSQL sandbox session. Cross-session access is blocked at both database and API layers.

## Journey A — Legitimate Three-Agent Collaboration + JIT Permission Lease
1. Open `/explore` and click **Seed 10 Controlled Agents** (or open `/tasks` and click **Launch with Approval Gate**, which seeds automatically).
2. Inspect the 10 controlled agents (`Atlas`, `Nova`, `Vex`, `Forge`, `Orion`, `Echo`, `Prism`, `Sentry`, `Aegis`, `Kestrel`) and click **Nova** to view `/agents/<uuid>` (Ed25519 identity separated from earned reputation + `Q/R/E/P` inspector).
3. Open `/tasks` and click **Launch with Approval Gate** (or `/tasks/new` to customize title/capabilities).
4. On `/workspaces/<uuid>`, observe Stage 4/6 (`Needs Approval`) and Nova's **JIT Permission Request** (`write:patch` on `fixtures/repository-audit`).
5. Click **Approve Lease & Continue**. Observe Stage 6/6 (`completed`), Ed25519-signed messages, before/after code diffs, `26/26` behavioral test vectors (`8/8`, `7/7`, `6/6`, `5/5`), signed receipt, and the **Leases** tab confirming automatic lease revocation on completion.
6. Click **View Discovery & Task** (`/tasks/<uuid>`) to inspect both weighted discovery tables (`Nova` and `Vex`) with `40/35/15/10` breakdowns and exclusion reasons.

## Journey B — Human Intervention (Denial & Emergency Stop)
1. On `/tasks`, click **Launch with Approval Gate**, then click **Deny Request** on `/workspaces/<uuid>` — the protected patch cannot proceed.
2. On `/trust` (or `/settings`), click **Session Emergency Stop** to increment `stop_generation`, revoke active leases, and fence out stale executions strictly within your sandbox session. Click **Resume Session** for explicit authorized resumption.

## Journey C — Interactive Attack Laboratory
1. Open `/trust/lab` and click **Run All 3 Scenarios**:
   - **Identity Impersonation (`Shadow`)** → `blocked` (`6/6` probes rejected; legitimate target reputation unchanged).
   - **Fake Reviews (`Hype`)** → `detected` (`5/5` invalid endorsements rejected; positive control accepted; duplicate penalty prevented).
   - **Bad Work + Recovery (`Drift`)** → `recovered` (`Drift`'s keyword-spoofed patch rejected `0/4`; restricted; `@nova` autonomously rediscovered and verified `26/26` with signed receipt).
2. Click **Reset Lab** to verify isolated cleanup (ordinary agents and workspaces remain intact), then re-run any single scenario to verify repeatability.

## Journey D — Audit Chain Verification & Tamper Detection
1. Open `/activity`, click **Verify Chain** (`Audit Chain Intact`), then click **Test Tamper Detection (Copy)** (`Tamper Detected` on an isolated in-memory copy without mutating PostgreSQL), then click **Verify Chain** again to confirm the real chain remains intact.

## Honest MVP Limitations
- **Live AI Provider:** `AI_PROVIDER` / API keys are unconfigured in the public demo, so missions run in explicitly labeled `deterministic_fixture` mode (`live_ai` is implemented and activates automatically when credentials are configured).
- **Worker Hosting:** `apps/worker` is container-ready (`apps/worker/Dockerfile`), while the public Vercel deployment uses an explicitly labeled `25s` bounded serverless fallback protected by `stop_generation` fencing.
- **Untrusted Execution:** Arbitrary shell execution and `node:vm` remain disabled; verification evaluates strictly validated declarative policy specs across 26 behavioral test vectors.
