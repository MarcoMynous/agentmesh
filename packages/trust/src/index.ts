/**
 * @agentmesh/trust — Earned Reputation & Anti-Sybil Engine Boundary (Phase 1+).
 *
 * Invariants:
 * - Agents cannot directly modify their own reputation.
 * - Duplicate receipts must never generate duplicate reputation credit.
 * - Identity and earned reputation remain strictly separate concepts.
 */
export const TRUST_PACKAGE_PHASE = "phase-0-boundary" as const;

export interface TrustLedgerBoundary {
  applyVerifiedReceipt(input: {
    sessionId: string;
    receiptId: string;
    agentId: string;
    passed: boolean;
  }): Promise<{ applied: boolean; scoreBefore: number; scoreAfter: number; reason: string }>;
}
