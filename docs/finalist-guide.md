# AgentMesh — Finalist Technical & Live-Modification Guide

Prepared for the 15-minute finalist technical interview and live code modification.

---

## 1. Repository Map (Where Everything Lives)

| Subsystem | Primary File(s) | Key Export / Entrypoint |
| --- | --- | --- |
| **Database Schema & Migrations** | `packages/database/src/schema.ts`, `packages/database/drizzle/0000..0003.sql` | 24 session-scoped PostgreSQL tables |
| **Protocol & Attack Contracts** | `packages/protocol/src/index.ts` | Zod schemas (`SignedMessageEnvelopeSchema`, `AttackReportSchema`, etc.) |
| **Cryptographic Identity & Audit** | `packages/identity/src/crypto.ts`, `packages/identity/src/service.ts` | `IdentityService` (PoP, 12-step `submitSignedMessage`, `revokeAgentKey`, `appendAudit`, `verifyAuditChain`) |
| **Autonomous Weighted Discovery** | `packages/discovery/src/index.ts` | `evaluateDiscoveryCandidates`, `DiscoveryService.runDiscovery` |
| **Weighted Reputation & Endorsements** | `packages/trust/src/index.ts` | `computeWeightedReputation`, `PENALTY_SCHEDULE`, `TrustService` |
| **Policy, JIT Leases & Emergency Stop** | `packages/policy/src/index.ts` | `classifyActionPolicy`, `PolicyService` (`authorizeAction`, `requestPermissionLease`, `decidePermissionRequest`, `stopAgent`, `stopWorkspace`, `emergencyStopSession`, `resumeSession`) |
| **Behavioral Verification & Orchestrator** | `packages/verification/src/{fixture,index,orchestrator,attacks}.ts` | `evaluateRepositoryAuditFixture` (26 vectors), `VerificationService`, `CollaborationOrchestrator`, `AttackLaboratoryService` |
| **AI Provider Adapter** | `packages/ai/src/index.ts` | `AgentMeshAIAdapter`, `SessionExecutionBudgetTracker` |
| **Dedicated Worker** | `apps/worker/src/{index,execution,config}.ts`, `apps/worker/Dockerfile` | `createWorkerServer`, `ExecutionAttemptManager` |
| **Web API & Frontend** | `apps/web/src/app/api/v1/**`, `apps/web/src/app/**`, `apps/web/src/components/**` | 23 `/api/v1/*` routes, 14 UI screens |

---

## 2. How to Safely Modify Core Policies During an Interview

### A. Change a Discovery Weight (e.g., boost Reputation from 35% to 45%)
1. Open `packages/discovery/src/index.ts` and locate `evaluateDiscoveryCandidates`.
2. Adjust the weights (`0.40 * capability + 0.35 * reputation + 0.15 * experience + 0.10 * availability` — ensure they sum to `1.0`).
3. Rebuild & test:
   ```bash
   pnpm --filter @agentmesh/discovery build && pnpm exec vitest run tests/phase2-collaboration.test.ts
   ```

### B. Change a Reputation Threshold or Penalty Value
1. Open `packages/trust/src/index.ts`:
   - Thresholds: `DEFAULT_REPUTATION_POLICY` (`establishedMinScore: 60`, `establishedMinAcceptedTasks: 3`, `verifiedMinScore: 85`, `verifiedMinAcceptedTasks: 5`).
   - Formula weights: `computeWeightedReputation` (`0.6 * Q + 0.3 * R + 0.1 * E - P`).
   - Penalty schedule: `PENALTY_SCHEDULE` (`rejected_deliverable: 8`, `deliberate_deception: 25`, `identity_abuse: 30`, etc.).
2. Rebuild & test:
   ```bash
   pnpm --filter @agentmesh/trust build && pnpm exec vitest run tests/phase3-governance.test.ts
   ```

### C. Change an Action Policy Classification (Auto vs Approval vs Restricted)
1. Open `packages/policy/src/index.ts` and update `AUTO_ALLOWED_ACTIONS`, `APPROVAL_REQUIRED_ACTIONS`, or `RESTRICTED_ACTIONS` in `classifyActionPolicy`.
2. Rebuild & test:
   ```bash
   pnpm --filter @agentmesh/policy build && pnpm exec vitest run tests/phase3-governance.test.ts
   ```

### D. Add a Behavioral Verification Vector
1. Open `packages/verification/src/fixture.ts` and add a new `{ label, actual, expected }` case inside `evaluateRepositoryAuditFixture`.
2. Rebuild & test:
   ```bash
   pnpm --filter @agentmesh/verification build && pnpm exec vitest run tests/phase21-hardening.test.ts
   ```

---

## 3. Key Security Design Answers for Judges
- **Why not `node:vm` or `child_process`?** `node:vm` is not a security sandbox (`AGENTS.md` Invariant 14), and executing untrusted model-generated shell commands on public infrastructure is unsafe (Invariant 8). We evaluate strictly Zod-validated declarative `POLICY_SPEC` transformations across 26 real behavioral test vectors.
- **How do we prevent stop-vs-receipt races?** `sandbox_sessions.stop_generation` increments monotonically on every session emergency stop. Both `PolicyService.authorizeAction` and `VerificationService.verifyAndIssueReceipt` (checked again immediately before committing the receipt) reject any execution with `executionGeneration < session.stopGeneration`, even after explicit resumption.
- **Why separate Identity from Reputation and Restrictions?** Ed25519 keys prove *who* signed a message (`agent_keys`), weighted receipts prove *earned trust* (`reputation_events`/`reputation_snapshots`), and `agents.status = "restricted"` enforces *governance containment* without erasing historical evidence.
