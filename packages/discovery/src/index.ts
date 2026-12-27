import {
  agentKeys,
  agents,
  discoveryRuns,
  eq,
  reputationSnapshots,
  type AgentMeshDb,
} from "@agentmesh/database";

export interface DiscoveryCriteria {
  sessionId: string;
  taskId: string;
  requesterAgentId?: string;
  requiredCapabilities: string[];
  requiredScopes?: string[];
  minReputationScore?: number;
  excludeAgentIds?: string[];
  /** Optional availability map (0..1) keyed by agentId; defaults to 1.0 for active agents */
  availabilityByAgentId?: Record<string, number>;
}

export interface DiscoveryScoreBreakdown {
  capabilityCompatibility: number; // 0..1 (40%)
  normalizedReputation: number; // 0..1 (35%)
  relevantExperience: number; // 0..1 (15%)
  availability: number; // 0..1 (10%)
  weightedTotal: number; // 0..100
}

export interface EvaluatedCandidate {
  agentId: string;
  handle: string;
  displayName: string;
  eligible: boolean;
  rejectionReasons: string[];
  reputationScore: number;
  verifiedCount: number;
  breakdown: DiscoveryScoreBreakdown;
}

export interface PersistedDiscoveryResult {
  runId: string;
  sessionId: string;
  taskId: string;
  selectedAgentId: string | null;
  selectedHandle: string | null;
  selectedDisplayName: string | null;
  eligibleCandidates: EvaluatedCandidate[];
  rejectedCandidates: EvaluatedCandidate[];
  reasoning: string;
  createdAt: string;
}

/**
 * Pure deterministic weighted discovery ranking formula:
 * Discovery Score = 40% capability + 35% reputation + 15% relevant experience + 10% availability.
 * Deterministic tie-breaking: weightedTotal DESC -> reputationScore DESC -> agentId ASC.
 */
export function evaluateDiscoveryCandidates(
  candidates: Array<{
    id: string;
    sessionId: string;
    handle: string;
    displayName: string;
    capabilities: string[];
    declaredScopes: string[];
    status: string;
    reputationScore: number;
    identityVerified: boolean;
    keyActive: boolean;
    verifiedCount: number;
    availability: number;
  }>,
  criteria: DiscoveryCriteria
): {
  selected: EvaluatedCandidate | null;
  eligible: EvaluatedCandidate[];
  rejected: EvaluatedCandidate[];
  reasoning: string;
} {
  const minRep = criteria.minReputationScore ?? 0;
  const reqCaps = criteria.requiredCapabilities;
  const reqScopes = criteria.requiredScopes ?? [];
  const excluded = new Set(criteria.excludeAgentIds ?? []);
  if (criteria.requesterAgentId) {
    excluded.add(criteria.requesterAgentId);
  }

  const evaluated: EvaluatedCandidate[] = candidates.map((c) => {
    const rejectionReasons: string[] = [];

    if (c.sessionId !== criteria.sessionId) {
      rejectionReasons.push("Cross-session agent cannot be selected");
    }
    if (excluded.has(c.id)) {
      rejectionReasons.push("Excluded by independence or requester policy");
    }
    if (!c.identityVerified || !c.keyActive) {
      rejectionReasons.push("Missing active verified Ed25519 identity");
    }
    if (c.status !== "active") {
      rejectionReasons.push(`Execution state is "${c.status}" (must be active)`);
    }
    if (c.reputationScore < minRep) {
      rejectionReasons.push(`Reputation ${c.reputationScore} is below minimum ${minRep}`);
    }
    if (c.availability <= 0) {
      rejectionReasons.push("Agent is currently unavailable (0% capacity)");
    }

    const matchedCaps = reqCaps.filter((cap) => c.capabilities.includes(cap));
    const capabilityCompatibility = reqCaps.length > 0 ? matchedCaps.length / reqCaps.length : 1;
    if (reqCaps.length > 0 && matchedCaps.length < reqCaps.length) {
      const missing = reqCaps.filter((cap) => !c.capabilities.includes(cap));
      rejectionReasons.push(`Missing required capabilities: ${missing.join(", ")}`);
    }

    const missingScopes = reqScopes.filter((s) => !c.declaredScopes.includes(s));
    if (missingScopes.length > 0) {
      rejectionReasons.push(`Missing permission scopes: ${missingScopes.join(", ")}`);
    }

    const normalizedReputation = Math.max(0, Math.min(1, c.reputationScore / 100));
    const relevantExperience = Math.max(0, Math.min(1, c.verifiedCount / 20));
    const availability = Math.max(0, Math.min(1, c.availability));

    const weightedTotal = Number(
      (
        (0.4 * capabilityCompatibility +
          0.35 * normalizedReputation +
          0.15 * relevantExperience +
          0.1 * availability) *
        100
      ).toFixed(2)
    );

    return {
      agentId: c.id,
      handle: c.handle,
      displayName: c.displayName,
      eligible: rejectionReasons.length === 0,
      rejectionReasons,
      reputationScore: c.reputationScore,
      verifiedCount: c.verifiedCount,
      breakdown: {
        capabilityCompatibility: Number(capabilityCompatibility.toFixed(3)),
        normalizedReputation: Number(normalizedReputation.toFixed(3)),
        relevantExperience: Number(relevantExperience.toFixed(3)),
        availability: Number(availability.toFixed(3)),
        weightedTotal,
      },
    };
  });

  const eligible = evaluated
    .filter((e) => e.eligible)
    .sort((a, b) => {
      if (b.breakdown.weightedTotal !== a.breakdown.weightedTotal) {
        return b.breakdown.weightedTotal - a.breakdown.weightedTotal;
      }
      if (b.reputationScore !== a.reputationScore) {
        return b.reputationScore - a.reputationScore;
      }
      return a.agentId.localeCompare(b.agentId);
    });

  const rejected = evaluated.filter((e) => !e.eligible);
  const selected = eligible[0] ?? null;

  const reasoning = selected
    ? `Selected ${selected.displayName} (${selected.handle}) with weighted score ${selected.breakdown.weightedTotal}/100 ` +
      `(40% cap=${selected.breakdown.capabilityCompatibility}, 35% rep=${selected.breakdown.normalizedReputation}, ` +
      `15% exp=${selected.breakdown.relevantExperience}, 10% avail=${selected.breakdown.availability}) ` +
      `out of ${eligible.length} eligible and ${rejected.length} rejected candidates.`
    : `No eligible collaborator found among ${candidates.length} session candidates for capabilities [${reqCaps.join(", ")}].`;

  return { selected, eligible, rejected, reasoning };
}

/**
 * Database-backed Autonomous Discovery Service (Neon PostgreSQL).
 */
export class DiscoveryService {
  constructor(private readonly db: AgentMeshDb) {}

  async runDiscovery(criteria: DiscoveryCriteria): Promise<PersistedDiscoveryResult> {
    const sessionAgents = await this.db
      .select()
      .from(agents)
      .where(eq(agents.sessionId, criteria.sessionId));

    const sessionKeys = await this.db
      .select()
      .from(agentKeys)
      .where(eq(agentKeys.sessionId, criteria.sessionId));

    const snapshots = await this.db
      .select()
      .from(reputationSnapshots)
      .where(eq(reputationSnapshots.sessionId, criteria.sessionId));

    const keyByAgent = new Map(sessionKeys.map((k) => [k.agentId, k]));
    const expByAgent = new Map<string, number>();
    for (const s of snapshots) {
      expByAgent.set(s.agentId, Math.max(expByAgent.get(s.agentId) ?? 0, s.verifiedCount));
    }

    const enriched = sessionAgents.map((a) => {
      const k = keyByAgent.get(a.id);
      const avail = criteria.availabilityByAgentId?.[a.id] ?? (a.status === "active" ? 1.0 : 0.0);
      return {
        id: a.id,
        sessionId: a.sessionId,
        handle: a.handle,
        displayName: a.displayName,
        capabilities: a.capabilities,
        declaredScopes: a.declaredScopes,
        status: a.status,
        reputationScore: a.reputationScore,
        identityVerified: k?.verificationState === "verified",
        keyActive: k?.status === "active",
        verifiedCount: expByAgent.get(a.id) ?? 0,
        availability: avail,
      };
    });

    const { selected, eligible, rejected, reasoning } = evaluateDiscoveryCandidates(
      enriched,
      criteria
    );

    const [persisted] = await this.db
      .insert(discoveryRuns)
      .values({
        sessionId: criteria.sessionId,
        taskId: criteria.taskId,
        requesterAgentId: criteria.requesterAgentId ?? null,
        selectedAgentId: selected?.agentId ?? null,
        candidates: [...eligible, ...rejected] as unknown as Record<string, unknown>[],
        reasoning,
      })
      .returning();

    return {
      runId: persisted.id,
      sessionId: criteria.sessionId,
      taskId: criteria.taskId,
      selectedAgentId: selected?.agentId ?? null,
      selectedHandle: selected?.handle ?? null,
      selectedDisplayName: selected?.displayName ?? null,
      eligibleCandidates: eligible,
      rejectedCandidates: rejected,
      reasoning,
      createdAt: persisted.createdAt.toISOString(),
    };
  }
}
