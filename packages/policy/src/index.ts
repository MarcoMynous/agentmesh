/**
 * @agentmesh/policy — Permission Leases & Human Governance Boundary (Phase 1+).
 *
 * Responsibilities:
 * - Enforce least-privilege JIT permission leases scoped to a single workspace/task.
 * - Validate authorization at the execution boundary (including emergency stop checks).
 */
export const POLICY_PACKAGE_PHASE = "phase-0-boundary" as const;

export interface PolicyAuthorizationBoundary {
  authorizeAction(input: {
    sessionId: string;
    agentId: string;
    requiredScope: string;
    workspaceId: string;
  }): Promise<{ allowed: boolean; reason: string }>;
}
