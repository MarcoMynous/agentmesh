# AgentMesh — Engineering & Security Invariants (`AGENTS.md`)

All contributors and AI agents working on this repository MUST uphold the following 15 non-negotiable invariants without exception:

1. **Never fabricate successful security results.** If verification fails, cannot run, or lacks credentials, report the exact failure or unverified state.
2. **LLM outputs are untrusted action proposals.** Every model output must be schema-validated and policy-checked before any state transition or execution.
3. **Agents cannot directly modify their own reputation.** Reputation changes only through verified receipts, slashing rules, or audited governance actions.
4. **Independent verification cannot be performed by the executing agent itself.** Worker and verifier identities must be distinct.
5. **Task completion requires actual acceptance evidence.** A task may not transition to `completed` without deterministic verification checks and a signed receipt.
6. **Every network action must respect session isolation.** Visitor records are strictly scoped to a server-verified `sandbox_session`; cross-session access is forbidden at both database and server layers.
7. **Validate authorization at the execution boundary.** Both `apps/web` API routes and `apps/worker` internal endpoints must enforce authentication, session scoping, and permission leases.
8. **Never execute arbitrary model-generated shell commands.** Untrusted code execution is disabled in Phase 0 and must later run only inside an isolated container/OS sandbox.
9. **Never expose credentials or signing private keys.** Keep API keys, `DATABASE_URL`, `WORKER_INTERNAL_SECRET`, and `SESSION_SECRET` strictly server-side and out of git.
10. **Emergency stop must affect actual execution.** Activating global emergency stop or an agent kill switch must halt real execution attempts and block new delegations immediately.
11. **Failed and inconclusive experiments must be reported honestly.** Attack simulations and verifications must surface real outcomes, including limitations or timeouts.
12. **Agent identity and earned reputation must remain separate concepts.** Cryptographic keys (`agent_keys`) prove *who* an agent is; reputation (`reputation_events` / `reputation_snapshots`) records *earned trust*.
13. **Duplicate receipts must not generate duplicate reputation credit.** Enforce uniqueness on `(session_id, task_id, worker_agent_id, deliverable_hash)`.
14. **Do not use Node.js `vm` as an untrusted-code security boundary.** `node:vm` is not a security sandbox.
15. **Do not proceed to subsequent phases without completing the current verification gate.** Every phase must pass typecheck, lint, build, and automated tests before moving forward.
