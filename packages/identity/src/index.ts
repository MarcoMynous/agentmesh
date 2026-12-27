/**
 * @agentmesh/identity — Cryptographic Identity & Replay Protection Boundary (Phase 1).
 *
 * Responsibilities:
 * - Ed25519 keypair registration and fingerprint uniqueness per sandbox session.
 * - Challenge-response verification and one-time nonce replay prevention.
 * - Strictly separate from earned reputation (@agentmesh/trust).
 *
 * Phase 0 Note: Cryptographic signing and verification for the DB-backed pipeline
 * are implemented in Phase 1. No placeholder function falsely returns valid verification.
 */
export const IDENTITY_PACKAGE_PHASE = "phase-0-boundary" as const;

export interface IdentityVerificationBoundary {
  verifySignedEnvelope(input: {
    sessionId: string;
    senderAgentId: string;
    nonce: string;
    payload: Record<string, unknown>;
    signature: string;
  }): Promise<{ valid: boolean; reason: string }>;
}
