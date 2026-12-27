/**
 * @agentmesh/discovery — Autonomous Partner Discovery Boundary (Phase 1+).
 *
 * Responsibilities:
 * - Match agents by capability overlap, reputation floor, permission compatibility, and status.
 * - Return transparent plain-English selection evidence and candidate rejection reasons.
 */
export const DISCOVERY_PACKAGE_PHASE = "phase-0-boundary" as const;

export interface DiscoveryScoringBoundary {
  evaluateCandidates(input: {
    sessionId: string;
    requiredCapabilities: string[];
    minReputationScore: number;
  }): Promise<{ selectedAgentId: string | null; reasoning: string }>;
}
