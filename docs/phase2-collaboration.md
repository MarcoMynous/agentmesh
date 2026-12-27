# AgentMesh — Phase 2: Autonomous Discovery & Three-Agent Collaboration

## 1. Agent Runtime & AI Provider Boundary
- `@agentmesh/ai` (`packages/ai/src/index.ts`) provides a provider-independent Vercel AI SDK adapter supporting `openai`, `google`, and `anthropic` with strict Zod structured-proposal validation, request timeouts, `AbortSignal` cancellation, bounded retries (`maxRetries`), and per-session call/token budgets (`SessionExecutionBudgetTracker`).
- When no LLM API key is configured, `@agentmesh/ai` truthfully returns `status: "configuration_unavailable"` — it never fabricates a live LLM response.
- Phase 2 collaboration runs in an explicitly labeled `executionMode: "deterministic_fixture"` mode when LLM credentials are absent, producing real TypeScript source-code patches and deterministic acceptance checks.

## 2. Weighted Autonomous Discovery Algorithm (`@agentmesh/discovery`)
1. **Eligibility Gates**:
   - Same `sessionId`
   - Active verified Ed25519 identity (`verificationState === "verified"` and `keyStatus === "active"`)
   - Active execution state (`status === "active"`)
   - Required capabilities & permission scopes satisfied
   - Reputation score >= `minReputationScore`
   - Availability > 0
   - Independence exclusion (`excludeAgentIds` ensures verifier !== executor)
2. **Weighted Ranking Formula**:
   $$\text{Discovery Score} = (0.40 \times \text{Capability} + 0.35 \times \text{Reputation} + 0.15 \times \text{Experience} + 0.10 \times \text{Availability}) \times 100$$
3. **Deterministic Tie-Breaking**: `weightedTotal DESC`, then `reputationScore DESC`, then `agentId ASC`.
4. Every discovery run is persisted to `discovery_runs` with all eligible/rejected candidates, score breakdowns, and plain-English reasoning. If no candidate satisfies eligibility, `selectedAgentId` is `null`.

## 3. Repository Audit Fixture (`fixtures/repository-audit/`)
- Contains 3 synthetic TypeScript source files (`src/authPolicy.ts`, `src/rateLimiter.ts`, `src/configValidator.ts`), `manifest.json` (`allowedWritePaths`, `protectedPaths`), and `tests/acceptance.ts` (4 deterministic checks bound by `TRUSTED_TEST_MANIFEST_HASH`).
- Baseline fails `0/4` checks; honest remediation passes `4/4` checks; deliberately negligent patch fails `0/4` checks and earns `0` reputation credit.

## 4. Execution Isolation & Verification Protocol (`@agentmesh/verification`)
- Arbitrary model-generated shell commands and `node:vm` are strictly disabled.
- All file modifications are validated against `allowedWritePaths`, `protectedPaths`, and exact SHA-256 `deliverableHash` binding.
- Independent verification enforces `verifierAgentId !== workerAgentId`, checks `trustedTestManifestHash`, verifies worker `status === "active"`, persists `verification_runs`, and issues atomic unique `receipts` (`UNIQUE(session_id, task_id, worker_agent_id, deliverable_hash)`) + receipt-backed `reputation_events` (`+3` on pass, `0` on failure).

## 5. Reproducible Teamwork Demonstration
1. `POST /api/v1/sessions` → issues signed `agentmesh_sandbox_session` cookie.
2. `POST /api/v1/sessions/seed` → seeds the 10 controlled synthetic agents (`Atlas`, `Nova`, `Vex`, `Forge`, `Orion`, `Echo`, `Prism`, `Sentry`, `Aegis`, `Kestrel`).
3. `POST /api/v1/tasks` → creates the repository audit task.
4. `POST /api/v1/tasks/:id/run` → executes Atlas → Nova → Vex and returns persisted `workspaceId`, `builderDiscovery`, `verifierDiscovery`, `beforeFiles`/`afterFiles`, `verification`, and `receiptId`.
5. `POST /api/v1/tasks/:id/run` with `{ "injectBadPatch": true }` → confirms bad patch fails verification and awards `0` positive reputation credit.


## Phase 2.1 Hardening — Behavioral Verification & Worker Orchestration
- **Behavioral Verification Harness (`evaluateRepositoryAuditBehavior-v2`):** Runs 26 behavioral test vectors across `src/authPolicy.ts` (8 cases), `src/rateLimiter.ts` (7 cases), and `src/configValidator.ts` (11 cases: 6 TCP port boundary cases + 5 secret length/TLS cases).
- **Isolation Limitation (Documented):** Arbitrary untrusted code execution and `node:vm` remain disabled; candidate patches are strictly validated declarative `POLICY_SPEC` transformations rendered canonically within `allowedWritePaths` and evaluated behaviorally by the trusted pure-TypeScript harness.
- **Orchestration Venue:** `POST /api/v1/tasks/[id]/run` dispatches asynchronously (`202 Accepted`) to the dedicated `apps/worker` service when `WORKER_URL` and `WORKER_INTERNAL_SECRET` are reachable, and otherwise uses a strictly bounded (`25s` timeout) serverless fallback explicitly labeled `serverless_bounded_fallback`.
