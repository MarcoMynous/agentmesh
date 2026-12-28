# AgentMesh — Human Governance & Emergency Controls

## Three Enforceable Stop Scopes

1. **Individual Agent (`POST /api/v1/agents/[id]/stop`):** Sets `agents.status = "stopped"`, revokes all active leases for that agent, and logs an intervention + SHA-256 audit block.
2. **Workspace (`POST /api/v1/workspaces/[id]/stop`):** Sets `workspaces.status = "halted"`, `tasks.status = "stopped"`, revokes all active workspace leases, cancels running execution attempts (forwarding cancellation to `apps/worker` when configured), and logs an intervention + audit block.
3. **Sandbox Session (`POST /api/v1/governance/emergency-stop`):** Atomically increments `sandbox_sessions.stop_generation`, sets `emergency_stop = true`, halts all active workspaces/tasks in that visitor's session ONLY, revokes all active leases in that session, and cancels running attempts. Other visitor sessions are completely isolated and unaffected.

## Stop-Generation Fencing & Resumption

- Every execution attempt and JIT lease captures `executionGeneration = session.stopGeneration`.
- `VerificationService.verifyAndIssueReceipt` and `PolicyService.authorizeAction` reject any late or racing execution whose `executionGeneration < session.stopGeneration`, ensuring stopped runs can **never** issue a completion receipt or earn positive reputation credit.
- Explicit authorized resumption (`POST /api/v1/governance/resume`) clears `emergency_stop = false` while preserving the incremented `stop_generation` so pre-stop runs remain permanently fenced out.
- **Serverless Fallback Limitation:** When running under the bounded `25s` serverless fallback (without a remote `apps/worker` host), in-flight HTTP execution cannot be forcibly killed mid-statement; however, the stop-generation fence and pre-commit session checks guarantee no completion receipt or reputation credit can be committed after a stop.
