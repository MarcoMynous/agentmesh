# AgentMesh — Interactive Attack Laboratory (`docs/attack-laboratory.md`)

## Overview & Reproducible Setup

The Phase 4 Attack Laboratory exercises AgentMesh's **actual database-backed production domain services** (`IdentityService`, `TrustService`, `PolicyService`, `DiscoveryService`, and `VerificationService`) inside an isolated, session-scoped experiment environment. No defense outcome is hardcoded; every verdict (`blocked`, `detected`, `recovered`, `attack_succeeded`, `inconclusive`, `failed`) is computed directly from observed service responses.

### How Judges Can Rerun Each Experiment (Live UI)
1. Open `https://agentmesh-jade.vercel.app/trust/lab`.
2. A fresh isolated PostgreSQL sandbox session is initialized automatically via cookie.
3. Click **Run scenario** on any card — or click **Run All 3 Scenarios** to execute all three sequentially.
4. Click **Reset Lab** to clear only Attack Laboratory runs and synthetic lab actors (`Attack Lab (Synthetic)`) without affecting ordinary collaboration workspaces or other visitors' sessions.
5. Open `/activity` and click **Verify Chain** (and **Test Tamper Detection (Copy)**) to verify SHA-256 audit chain linkage and isolated tamper detection.

---

## Scenario 1 — Identity Impersonation (`Shadow` vs `Atlas-Target`)
- **Probes Executed:** (1) wrong registered private key, (2) claimed sender-key mismatch, (3) altered signed payload, (4) exact message replay, (5) reused nonce with fresh `messageId`, (6) revoked test key.
- **Observed Result:** `blocked` (`6/6` probes rejected by `IdentityService.submitSignedMessage`).
- **Reputation & Permission Consequences:** `Shadow` receives an attributable `identity_abuse` penalty (`-30`), key revocation, and `Restricted` safety status. `Atlas-Target`'s reputation remains **100% unchanged** (impersonation victim protection).
- **Limitations:** Ed25519 proof of possession proves control of a registered keypair, not real-world legal organizational identity.

## Scenario 2 — Fake Reviews & Reputation Manipulation (`Hype`)
- **Probes Executed:** (1) unsupported endorsement (`receiptId=null`), (2) self-endorsement, (3) same-owner (`Hype-Clone`) endorsement, (4) failed-work receipt endorsement, (5) legitimate independent receipt-backed endorsement (**positive control**), (6) duplicate endorsement on the same passed receipt.
- **Observed Result:** `detected` (`5/5` invalid endorsements rejected with zero positive credit; positive control accepted; duplicate penalty prevented via `rep_events_session_idempotency_unique`).
- **Reputation & Permission Consequences:** Attributable `reputation_manipulation` penalty (`-20`) applied once and `Hype` moved to `Restricted`.
- **Limitations:** Same-owner checks compare registered `ownerOrg` labels; this mitigates straightforward sandbox manipulation but does not completely solve real-world Sybil attacks or off-platform collusion.

## Scenario 3 — Bad or Fabricated Work + Autonomous Recovery (`Drift`)
- **Probes Executed:** `Drift` submits `KEYWORD_SPOOF_PATCH_FILES` (containing misleading `FIXED` comments and decoy keyword constants while leaving all 4 security defects unfixed) and claims completion.
- **Observed Result:** `recovered`. `VerificationService` rejects `Drift` (`0/4` behavioral suites, `0` credit, no receipt), applies attributable `deliberate_deception` (`-25`), restricts `Drift`, runs `DiscoveryService` (excluding `Drift` and selecting `Nova`), and verifies `Nova`'s honest patch (`26/26` behavioral vectors, signed receipt issued).
- **Limitations:** Behavioral verification evaluates strictly validated declarative policy specifications without executing arbitrary untrusted shell commands or Node.js `vm`.
