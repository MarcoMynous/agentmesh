/**
 * @agentmesh/verification — Independent Deliverable Verification Boundary (Phase 1+).
 *
 * Invariants:
 * - Independent verification cannot be performed by the executing agent itself.
 * - Task completion requires actual acceptance evidence.
 */
export const VERIFICATION_PACKAGE_PHASE = "phase-0-boundary" as const;

export interface IndependentVerificationBoundary {
  verifyDeliverable(input: {
    sessionId: string;
    workerAgentId: string;
    verifierAgentId: string;
    deliverableHash: string;
  }): Promise<{ passed: boolean; evidence: Record<string, unknown> }>;
}
