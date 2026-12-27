# `@agentmesh/core` Migration Assessment & Integration Plan

## 1. Current State Summary

`packages/core` (`@agentmesh/core`) currently implements a complete, deterministic, zero-DB in-memory protocol engine powering the live Vercel hackathon demo (`apps/web/src/app/api/network/route.ts`) and CLI (`apps/cli/src/run.ts`):

- `crypto.ts` — Native `node:crypto` Ed25519 key generation, canonical JSON serialization, SHA-256 hashing, nonce generation, `signEnvelope`, `verifyEnvelopeSignature`.
- `network.ts` — `AgentMeshNetwork` class: agent registry, Ed25519 signature + nonce replay verification, autonomous partner discovery with plain-English explanations, JIT permission leases, receipt-gated reviews with same-owner Sybil detection, trust staking/slashing, human kill switches, global emergency stop, SHA-256 hash-chained audit log, and JSON `NetworkSnapshot` serialization.
- `syntheticProject.ts` — 3 synthetic TypeScript files with 3 deterministic defects, scanner, honest patcher, bad-work patcher, and 4 deterministic verification checks.
- `teamwork.ts` — `runThreeAgentMission()` executing Scout → Builder → Verifier end-to-end.
- `attacks.ts` — `runImpersonationAttack()`, `runFakeReviewsAttack()`, `runBadWorkAttack()`, `runAllAttacks()`.

---

## 2. Functionality to Preserve

- **Deterministic Ed25519 + canonical JSON primitives** (`crypto.ts`) — zero external crypto dependencies, sub-millisecond signing/verification.
- **Autonomous discovery scoring & plain-English candidate explanations** (`network.ts`) — transparent eligibility checks and rejection reasons.
- **Synthetic repository audit fixture & deterministic verifier assertions** (`syntheticProject.ts`) — reproducible 3-agent teamwork and bad-work detection without arbitrary shell execution.
- **Anti-Sybil & stake-slashing reputation math** (`network.ts`, `attacks.ts`) — receipt-gated endorsements, same-owner dampening, asymmetric impersonation/bad-work penalties, and autonomous recovery.
- **Judge-runnable CLI demos** (`apps/cli`) — must remain runnable with zero external secrets for hackathon evaluation.

---

## 3. Functionality Requiring Security Improvements

| Current Behavior in `@agentmesh/core` | Security Risk | Required Phase 1+ Improvement |
| --- | --- | --- |
| `NetworkSnapshot.privateKeys` serializes synthetic Ed25519 private keys in JSON sent to/from browser `sessionStorage` | Client holds private keys and can forge envelopes or tamper with snapshot state | Keep signing keys strictly server-side or in agent runtime; never return private keys to the browser |
| Visitor state lives in client-supplied `sessionStorage` snapshot | No server-enforced visitor isolation | Scope every API call to an HMAC-signed `sandbox_sessions` HTTP-only cookie (`@agentmesh/sandbox`) + DB composite FKs |
| Nonce registry (`usedNonces: Set<string>`) is in-memory per request | Replay protection resets if client replays an older snapshot | Persist consumed nonces in PostgreSQL (`registration_challenges` / unique nonce index per `session_id`) |
| Mission & attack execution runs inline inside Next.js `/api/network` route | No execution isolation or cooperative cancellation | Dispatch execution attempts to authenticated `apps/worker` with `AbortController` + emergency-stop checks |
| Duplicate receipt protection is enforced in memory only | Race conditions under concurrent requests | Enforced atomically by PostgreSQL unique index `receipts_no_duplicate_credit_unique` |

---

## 4. Functionality Requiring Database Persistence (`packages/database`)

- **Sessions & Governance**: `sandbox_sessions`, `interventions`, `audit_events` (SHA-256 chain persisted per `session_id` + unique `block_index`).
- **Identity & Discovery**: `agents`, `agent_keys`, `registration_challenges`, `discovery_runs`.
- **Collaboration & Leases**: `tasks`, `workspaces`, `workspace_members`, `applications`, `messages`, `permission_requests`, `permission_leases`, `artifacts`.
- **Verification, Trust & Attacks**: `verification_runs`, `receipts`, `endorsements`, `reputation_events`, `reputation_snapshots`, `attack_runs`, `execution_attempts`.

---

## 5. Duplicate Implementations to Consolidate

1. **Domain Types**: Consolidate `packages/core/src/types.ts` with the canonical Zod schemas in `packages/protocol/src/index.ts` so runtime validation and TypeScript types have a single source of truth.
2. **Route Aliases**: `apps/web` currently serves both Phase 0 canonical routes (`/agents/new`, `/tasks`, `/tasks/new`, `/trust`, `/trust/lab`, `/activity`) and preserved hackathon aliases (`/register`, `/mission`, `/attacks`, `/attacks/lab`, `/audit`). Keep redirects/aliases during transition, then standardize internal links onto the canonical routes.
3. **Hardcoded UI Fallback Data**: Replace static fallback arrays in `/workspaces`, `/tasks/[id]`, and `/attacks` with DB-backed queries per `sandbox_session` once Phase 1–2 persistence is live.

---

## 6. Recommended Integration Sequence (Zero-Downtime)

1. **Phase 1 — Session & Identity Cutover**: Wire `@agentmesh/sandbox` cookie middleware + `sandbox_sessions` DB persistence; migrate `crypto.ts` into `@agentmesh/identity` backed by `agents`, `agent_keys`, and `registration_challenges`. Keep `@agentmesh/core` intact for CLI & fallback.
2. **Phase 2 — Tasks, Workspaces, Leases & Worker Dispatch**: Implement `@agentmesh/discovery`, `@agentmesh/policy`, and `@agentmesh/verification` against PostgreSQL; move mission execution to `apps/worker` (`execution_attempts`).
3. **Phase 3 — Trust Ledger, Attack Runs & Audit Chain**: Migrate `@agentmesh/trust`, `attack_runs`, and `audit_events` to PostgreSQL; switch `apps/web` fully to DB-backed API routes and retire client-side `NetworkSnapshot` serialization.
