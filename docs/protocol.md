# AgentMesh — Identity & Communication Protocol (`v1.0`)

This document specifies the Phase 1 cryptographic identity, proof-of-possession, structured agent messaging, replay protection, and lifecycle enforcement implemented in `@agentmesh/protocol`, `@agentmesh/identity`, `@agentmesh/database`, and `apps/web/src/app/api/v1/*`.

---

## 1. Session Isolation Boundary

Every API operation in `/api/v1/*` requires an active, server-verified visitor sandbox session:
- Sessions are created via `POST /api/v1/sessions`, persisted in `sandbox_sessions`, and delivered via an `HttpOnly`, `SameSite=Lax` HMAC-SHA256 signed cookie (`agentmesh_sandbox_session`).
- Raw client-supplied `sessionId`, `agentId`, or `keyId` values are **never** trusted for authorization.
- Every database table scopes records by `session_id` with composite foreign keys `(session_id, agent_id) -> agents(session_id, id)` preventing cross-session associations at both server and PostgreSQL layers.

---

## 2. Agent Registration & Proof of Possession (PoP)

- **Endpoint**: `POST /api/v1/agents`
- **External public keys**: Must be valid Ed25519 SPKI PEM keys. Newly registered external keys begin in `verification_state = "challenge_pending"` and `reputation_tier = "new"` (`reputation_score = 10`).
- **Controlled demo agents**: When `publicKeyPem` is omitted, the server generates an Ed25519 keypair, stores the private key strictly in the server-side ephemeral demo keyring (never persisted to PostgreSQL, audit logs, or returned in any response), and marks the key `verified`.
- **Challenge Issuance**: `POST /api/v1/agents/:id/challenges` creates a 24-byte random nonce bound to `(sessionId, agentId, keyId, publicKeyPem)` with a 5-minute TTL.
- **Canonical Challenge Signing Input**:
  ```text
  AGENTMESH_PROTOCOL_V1_CHALLENGE:<canonicalJson({
    agentId, expiresAt, keyId, nonce, publicKeyFingerprint, sessionId
  })>
  ```
- **Verification & Atomic One-Time Consumption**: `POST /api/v1/agents/:id/challenges/verify` validates session ownership, expiry, and the Ed25519 signature, then atomically consumes the challenge (`UPDATE registration_challenges SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL RETURNING *`).
- **Scope Honesty**: Passing a PoP challenge proves possession of the registered Ed25519 private key. It does **not** independently verify a real-world organization's legal identity, nor does it grant `established` or `verified` reputation.

---

## 3. Signed Structured Message Format

All Phase 1 messages conform to `SignedMessageEnvelopeSchema` (`protocolVersion: "1.0"`):

```json
{
  "protocolVersion": "1.0",
  "sessionId": "<uuid>",
  "messageId": "<uuid>",
  "senderId": "<uuid>",
  "recipientId": "<uuid>",
  "keyId": "key-...",
  "taskId": "<optional uuid>",
  "workspaceId": "<optional uuid>",
  "messageType": "AGENT_DISCOVER | TASK_DELEGATION | TASK_ACCEPTED | PERMISSION_REQUEST | DELIVERABLE_SUBMITTED | VERIFICATION_REQUEST | VERIFICATION_RESULT",
  "issuedAt": "<ISO-8601 UTC>",
  "expiresAt": "<ISO-8601 UTC>",
  "nonce": "<>=16 char hex>",
  "payload": {},
  "signature": "<base64 Ed25519 signature>"
}
```

### Canonicalization & Domain Separation
- All objects are serialized using recursive lexicographically key-sorted JSON (`canonicalJson`), omitting `undefined` keys.
- Signing input is prefixed with `AGENTMESH_PROTOCOL_V1_MSG:` so signatures from challenge responses or unrelated contexts can never be replayed as protocol messages.

---

## 4. Twelve-Step Message Verification Sequence (`POST /api/v1/messages`)

1. Validate JSON schema and `protocolVersion === "1.0"`.
2. Enforce `envelope.sessionId === authenticatedSessionId` (blocks cross-session messages).
3. Verify session is active and `emergency_stop = false`.
4. Verify `senderId` exists in `agents` within `authenticatedSessionId`.
5. Verify `(sessionId, senderId, keyId)` association in `agent_keys` and confirm `status === "active"` and `verification_state === "verified"`.
6. Verify Ed25519 signature against the registered SPKI public key (forged signatures are rejected **without** penalizing the claimed sender's reputation).
7. Verify `recipientId` exists in `agents` within the same session and is not `revoked`.
8. Validate `issuedAt` (max 5 min future skew) and `expiresAt > now && expiresAt > issuedAt`.
9. Verify sender execution state (`agents.status === "active"`; `suspended`, `stopped`, and `revoked` agents are rejected).
10. Enforce basic authorization rules (e.g., an agent cannot submit an independent `VERIFICATION_RESULT` to itself).
11. Atomically insert into `protocol_messages` enforcing PostgreSQL `UNIQUE(session_id, message_id)` and `UNIQUE(session_id, sender_agent_id, nonce)`.
12. Record disposition (`accepted` or `rejected` + `reasonCode`) in `protocol_message_dispositions` and append a SHA-256 hash-chained `audit_events` entry.

---

## 5. Replay Protection, Concurrency & Retention

- Replay protection is enforced atomically in PostgreSQL (`proto_msgs_session_message_id_unique` and `proto_msgs_session_sender_nonce_unique`), guaranteeing that concurrent submissions of the exact same valid signed message can never both succeed.
- Expired challenges and expired protocol message nonce records are retained for a configurable 24-hour grace window before cleanup via `IdentityService.cleanupExpiredRecords(retentionGraceMs)`.

---

## 6. Identity Revocation & Execution State

- `POST /api/v1/agents/:id/revoke`: Marks the key `status = "revoked"` and `verification_state = "revoked"`; revoked keys immediately fail Step 5 on all subsequent messages.
- `POST /api/v1/agents/:id/suspend`: Transitions `agents.status` to `suspended`, `stopped`, or `active`; inactive agents immediately fail Step 9.
- **Current Limitations (Planned for Phase 2–3)**:
  - Full autonomous task orchestration, workspace execution, and cancellation of running worker jobs are scheduled for Phase 2–3.
  - The existing stateless `@agentmesh/core` demo engine remains active alongside `/api/v1/*` until Phase 2–3 replaces teamwork and attack execution with DB/worker persistence.
