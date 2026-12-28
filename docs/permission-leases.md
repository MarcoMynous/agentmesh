# AgentMesh — Authorization Policy & JIT Permission Leases (`packages/policy`)

## Action Classification (`policy-v1`, Deny-by-Default)

1. **`allowed_auto`:** `read:repo`, `discover:agents`, `scan:code`, `run:checks`.
2. **`requires_approval`:** `write:patch`, `modify:fixture`, `sign:receipt` (requires an active, scoped, non-expired JIT permission lease).
3. **`restricted`:** `exec:shell`, `net:egress`, `write:protected`, `modify:reputation`, `admin:override`, and all unrecognized actions (denied automatically).

## Just-in-Time Permission Lease Lifecycle

States: `pending` → `granted` / `denied` / `expired` → `active` → `revoked` / `expired`.

Each lease is bound to `(sessionId, taskId, workspaceId, agentId, action, resourceScope, executionGeneration, issuedAt, expiresAt)` and validated on the server clock immediately before every protected action:

- Cross-session requests and decisions are rejected (`404`).
- Duplicate approval decisions are rejected (`409`).
- Expired approval requests are rejected (`410`) and marked `expired`.
- Out-of-scope actions are denied (`DENIED_OUT_OF_SCOPE`).
- Server-side TTL expiry transitions leases to `expired` (`DENIED_LEASE_EXPIRED`).
- Leases are **automatically revoked** when a task completes, fails, a workspace stops, an agent stops, or a session emergency stop activates.
