import {
  agents,
  and,
  desc,
  endorsements,
  eq,
  interventions,
  receipts,
  reputationEvents,
  reputationSnapshots,
  type AgentMeshDb,
} from "@agentmesh/database";
import { IdentityService } from "@agentmesh/identity";

export const TRUST_POLICY_VERSION = "trust-policy-v1" as const;

export type EarnedReputationTier = "new" | "established" | "verified";

export interface ReputationPolicyThresholds {
  readonly policyVersion: typeof TRUST_POLICY_VERSION;
  readonly establishedMinScore: number;
  readonly establishedMinAcceptedTasks: number;
  readonly verifiedMinScore: number;
  readonly verifiedMinAcceptedTasks: number;
  readonly verifiedMinIndependentVerifiers: number;
}

/**
 * Initial configurable policy thresholds (not claimed as measured security guarantees).
 */
export const DEFAULT_REPUTATION_POLICY: ReputationPolicyThresholds = {
  policyVersion: TRUST_POLICY_VERSION,
  establishedMinScore: 60,
  establishedMinAcceptedTasks: 3,
  verifiedMinScore: 85,
  verifiedMinAcceptedTasks: 5,
  verifiedMinIndependentVerifiers: 1,
};

export type PenaltyCategory =
  | "identity_abuse"
  | "reputation_manipulation"
  | "duplicate_credit_attempt"
  | "rejected_deliverable"
  | "deliberate_deception"
  | "unauthorized_permission_attempt";

/**
 * Documented penalty schedule (differentiates ordinary failure from deliberate deception;
 * infrastructure outages and operator cancellations incur 0 penalty).
 */
export const PENALTY_SCHEDULE: Record<
  PenaltyCategory,
  { points: number; severity: "ordinary" | "misconduct"; description: string }
> = {
  rejected_deliverable: {
    points: 8,
    severity: "ordinary",
    description: "Independently rejected deliverable (ordinary task failure).",
  },
  duplicate_credit_attempt: {
    points: 15,
    severity: "misconduct",
    description: "Attempted duplicate work-credit submission for an already credited deliverable.",
  },
  unauthorized_permission_attempt: {
    points: 15,
    severity: "misconduct",
    description: "Established misconduct attempting unauthorized scope or resource escalation.",
  },
  reputation_manipulation: {
    points: 20,
    severity: "misconduct",
    description: "Unsupported, self-dealing, or collusive endorsement manipulation.",
  },
  deliberate_deception: {
    points: 25,
    severity: "misconduct",
    description: "Deliberately deceptive submission or verification harness tampering.",
  },
  identity_abuse: {
    points: 30,
    severity: "misconduct",
    description: "Proven identity or key spoofing by an attributable actor (never applied to victims).",
  },
};

export interface WeightedReputationInput {
  uniqueAcceptedTasks: number;
  failedVerifications: number;
  independentVerifierCount: number;
  acceptedEndorsements: Array<{ rating: number }>;
  totalPenaltyPoints: number;
  policy?: ReputationPolicyThresholds;
}

export interface WeightedReputationBreakdown {
  policyVersion: string;
  Q: number; // 0..100 Independently verified work quality (weight 0.60)
  R: number; // 0..100 Reliability across accepted outcomes (weight 0.30)
  E: number; // 0..100 Eligible independent endorsements (weight 0.10)
  P: number; // 0..100 Documented attributable penalties
  score: number; // clamp(0.60Q + 0.30R + 0.10E - P, 0, 100)
  earnedTier: EarnedReputationTier;
  uniqueAcceptedTasks: number;
  failedVerifications: number;
  independentVerifierCount: number;
  acceptedEndorsementCount: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Pure deterministic weighted reputation formula:
 *   T = clamp(0.60Q + 0.30R + 0.10E - P, 0, 100)
 *
 * Cold-start behavior:
 *   - 0 accepted, 0 failed, 0 endorsements, 0 penalties => Q=20, R=0, E=0, P=0 => T=12 ("new").
 *   - Requires >=3 unique accepted tasks & score >=60 for "established".
 *   - Requires >=5 unique accepted tasks, >=1 independent verifier & score >=85 for "verified".
 */
export function computeWeightedReputation(
  input: WeightedReputationInput
): WeightedReputationBreakdown {
  const policy = input.policy ?? DEFAULT_REPUTATION_POLICY;
  const passed = Math.max(0, Math.floor(input.uniqueAcceptedTasks));
  const failed = Math.max(0, Math.floor(input.failedVerifications));
  const total = passed + failed;

  // Q: Bayesian-smoothed work quality with prior (k=1, prior=20) so cold-start stays low
  const Q = clamp((passed * 100 + 20) / (total + 1), 0, 100);

  // R: Reliability (pass rate ramped over first 3 verified outcomes)
  const passRate = total > 0 ? passed / total : 0;
  const volumeRamp = Math.min(1, total / 3);
  const R = clamp(passRate * 100 * volumeRamp, 0, 100);

  // E: Eligible independent endorsements (ramped over first 2 endorsements, capped at 100 -> max 10 pts)
  const validRatings = input.acceptedEndorsements.map((e) => clamp(e.rating, 1, 5));
  let E = 0;
  if (validRatings.length > 0) {
    const avgNormalized =
      (validRatings.reduce((sum, r) => sum + r, 0) / validRatings.length / 5) * 100;
    const endorseRamp = Math.min(1, validRatings.length / 2);
    E = clamp(avgNormalized * endorseRamp, 0, 100);
  }

  // P: Documented attributable penalties
  const P = clamp(Math.max(0, input.totalPenaltyPoints), 0, 100);

  const rawScore = 0.6 * Q + 0.3 * R + 0.1 * E - P;
  const score = Math.round(clamp(rawScore, 0, 100));

  let earnedTier: EarnedReputationTier = "new";
  if (
    score >= policy.verifiedMinScore &&
    passed >= policy.verifiedMinAcceptedTasks &&
    input.independentVerifierCount >= policy.verifiedMinIndependentVerifiers
  ) {
    earnedTier = "verified";
  } else if (
    score >= policy.establishedMinScore &&
    passed >= policy.establishedMinAcceptedTasks
  ) {
    earnedTier = "established";
  }

  return {
    policyVersion: policy.policyVersion,
    Q: round1(Q),
    R: round1(R),
    E: round1(E),
    P: round1(P),
    score,
    earnedTier,
    uniqueAcceptedTasks: passed,
    failedVerifications: failed,
    independentVerifierCount: input.independentVerifierCount,
    acceptedEndorsementCount: validRatings.length,
  };
}

function getPgCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}

export interface EndorsementSubmissionInput {
  sessionId: string;
  receiptId?: string | null;
  reviewerAgentId: string;
  targetAgentId: string;
  rating: number;
  comment?: string;
}

export interface EndorsementSubmissionResult {
  accepted: boolean;
  endorsementId: string;
  rejectionReason?: string;
  updatedReputation?: WeightedReputationBreakdown;
}

export interface PenaltyApplicationInput {
  sessionId: string;
  agentId: string;
  category: PenaltyCategory;
  reason: string;
  idempotencyKey: string;
  actorId: string;
  receiptId?: string | null;
  isImpersonationVictim?: boolean;
}

export interface PenaltyApplicationResult {
  applied: boolean;
  duplicate?: boolean;
  rejectedReason?: string;
  penaltyPoints: number;
  scoreBefore: number;
  scoreAfter: number;
  breakdown?: WeightedReputationBreakdown;
}

/**
 * Authoritative Database-Backed Reputation, Endorsement & Penalty Service (Phase 3).
 *
 * Security invariants:
 * - Agents cannot directly modify their own reputation.
 * - Duplicate receipts, endorsements, and penalties cannot apply duplicate reputation changes.
 * - Restricted is a separate safety/governance state (agents.status === "restricted");
 *   historical earned reputation is preserved while the agent is excluded from operations.
 * - Impersonation victims never lose reputation when an attacker spoofs their identity.
 */
export class TrustService {
  private readonly identity: IdentityService;

  constructor(private readonly db: AgentMeshDb) {
    this.identity = new IdentityService(db);
  }

  /**
   * Computes current weighted reputation from persisted DB evidence
   * (separating synthetic seed counts from actual completed missions).
   */
  async computeAgentReputationFromDb(
    sessionId: string,
    agentId: string
  ): Promise<{
    agent: typeof agents.$inferSelect;
    breakdown: WeightedReputationBreakdown;
    seedVerifiedCount: number;
    realVerifiedCount: number;
    isRestricted: boolean;
  } | null> {
    const [agent] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, sessionId), eq(agents.id, agentId)))
      .limit(1);
    if (!agent) return null;

    const [agentReceipts, agentEndorsements, agentRepEvents, initialSnap] = await Promise.all([
      this.db
        .select()
        .from(receipts)
        .where(and(eq(receipts.sessionId, sessionId), eq(receipts.workerAgentId, agentId))),
      this.db
        .select()
        .from(endorsements)
        .where(
          and(
            eq(endorsements.sessionId, sessionId),
            eq(endorsements.targetAgentId, agentId),
            eq(endorsements.accepted, true)
          )
        ),
      this.db
        .select()
        .from(reputationEvents)
        .where(and(eq(reputationEvents.sessionId, sessionId), eq(reputationEvents.agentId, agentId))),
      this.db
        .select()
        .from(reputationSnapshots)
        .where(
          and(eq(reputationSnapshots.sessionId, sessionId), eq(reputationSnapshots.agentId, agentId))
        )
        .orderBy(reputationSnapshots.capturedAt)
        .limit(1),
    ]);

    // Real passed receipts (must have independent verifier)
    const uniquePassedTasks = new Set<string>();
    const independentVerifiers = new Set<string>();
    let failedCount = 0;

    for (const r of agentReceipts) {
      if (r.passed && r.verifierAgentId !== r.workerAgentId) {
        uniquePassedTasks.add(r.taskId);
        independentVerifiers.add(r.verifierAgentId);
      } else if (!r.passed) {
        failedCount++;
      }
    }

    // Synthetic seed baseline (explicitly separated from real completed missions)
    const isSyntheticSeedAgent = agent.ownerOrg.includes("Synthetic Seed");
    const seedVerifiedCount = isSyntheticSeedAgent ? (initialSnap[0]?.verifiedCount ?? 0) : 0;
    const realVerifiedCount = uniquePassedTasks.size;

    // Penalties accumulated in reputation_events (eventType === "penalty")
    let totalPenaltyPoints = 0;
    let rejectedDeliverablePenalties = 0;
    for (const ev of agentRepEvents) {
      if (ev.eventType === "penalty") {
        const pts = Math.abs(ev.delta);
        totalPenaltyPoints += pts;
        if (ev.reason.toLowerCase().includes("rejected deliverable")) {
          rejectedDeliverablePenalties++;
        }
      }
    }

    const breakdown = computeWeightedReputation({
      uniqueAcceptedTasks: realVerifiedCount + seedVerifiedCount,
      failedVerifications: failedCount + rejectedDeliverablePenalties,
      independentVerifierCount:
        independentVerifiers.size + (seedVerifiedCount > 0 ? 1 : 0),
      acceptedEndorsements: agentEndorsements.map((e) => ({ rating: e.rating })),
      totalPenaltyPoints,
    });

    return {
      agent,
      breakdown,
      seedVerifiedCount,
      realVerifiedCount,
      isRestricted: agent.status === "restricted",
    };
  }

  /**
   * Applies an evidence-backed reputation recalculation (idempotent via idempotencyKey).
   */
  async recordEvidenceUpdate(input: {
    sessionId: string;
    agentId: string;
    eventType: "receipt_credit" | "endorsement" | "penalty" | "governance";
    idempotencyKey: string;
    reason: string;
    actorId: string;
    receiptId?: string | null;
    penaltyDeltaOverride?: number;
  }): Promise<{
    applied: boolean;
    duplicate?: boolean;
    scoreBefore: number;
    scoreAfter: number;
    tierBefore: string;
    tierAfter: string;
    breakdown: WeightedReputationBreakdown;
  }> {
    const computed = await this.computeAgentReputationFromDb(input.sessionId, input.agentId);
    if (!computed) {
      throw new Error("Agent not found in sandbox session.");
    }

    const scoreBefore = computed.agent.reputationScore;
    const tierBefore = computed.agent.reputationTier;

    // If this is a penalty, include the pending penalty points in the new calculation
    let breakdown = computed.breakdown;
    if (input.eventType === "penalty" && input.penaltyDeltaOverride) {
      breakdown = computeWeightedReputation({
        uniqueAcceptedTasks: computed.realVerifiedCount + computed.seedVerifiedCount,
        failedVerifications:
          computed.breakdown.failedVerifications +
          (input.reason.toLowerCase().includes("rejected deliverable") ? 1 : 0),
        independentVerifierCount: computed.breakdown.independentVerifierCount,
        acceptedEndorsements: Array.from(
          { length: computed.breakdown.acceptedEndorsementCount },
          () => ({ rating: 5 })
        ),
        totalPenaltyPoints: computed.breakdown.P + Math.abs(input.penaltyDeltaOverride),
      });
    }

    const scoreAfter = breakdown.score;
    const tierAfter = breakdown.earnedTier;
    const delta =
      input.eventType === "penalty" && input.penaltyDeltaOverride
        ? -Math.abs(input.penaltyDeltaOverride)
        : scoreAfter - scoreBefore;

    try {
      await this.db.insert(reputationEvents).values({
        sessionId: input.sessionId,
        agentId: input.agentId,
        receiptId: input.receiptId ?? null,
        eventType: input.eventType,
        idempotencyKey: input.idempotencyKey,
        policyVersion: TRUST_POLICY_VERSION,
        delta,
        scoreBefore,
        scoreAfter,
        tierBefore,
        tierAfter,
        components: {
          Q: breakdown.Q,
          R: breakdown.R,
          E: breakdown.E,
          P: breakdown.P,
          realVerifiedCount: computed.realVerifiedCount,
          seedVerifiedCount: computed.seedVerifiedCount,
        },
        reason: input.reason,
      });
    } catch (err) {
      if (getPgCode(err) === "23505") {
        return {
          applied: false,
          duplicate: true,
          scoreBefore,
          scoreAfter: scoreBefore,
          tierBefore,
          tierAfter: tierBefore,
          breakdown: computed.breakdown,
        };
      }
      throw err;
    }

    await this.db
      .update(agents)
      .set({
        reputationScore: scoreAfter,
        reputationTier: tierAfter,
      })
      .where(and(eq(agents.sessionId, input.sessionId), eq(agents.id, input.agentId)));

    await this.db.insert(reputationSnapshots).values({
      sessionId: input.sessionId,
      agentId: input.agentId,
      score: scoreAfter,
      tier: tierAfter,
      verifiedCount: computed.realVerifiedCount + computed.seedVerifiedCount,
    });

    await this.identity.appendAudit(
      input.sessionId,
      "reputation",
      input.actorId,
      `REPUTATION_${input.eventType.toUpperCase()}`,
      `${input.reason} (Score ${scoreBefore} -> ${scoreAfter}, Tier ${tierBefore} -> ${tierAfter})`,
      {
        agentId: input.agentId,
        receiptId: input.receiptId ?? null,
        policyVersion: TRUST_POLICY_VERSION,
        components: { Q: breakdown.Q, R: breakdown.R, E: breakdown.E, P: breakdown.P },
      }
    );

    return {
      applied: true,
      scoreBefore,
      scoreAfter,
      tierBefore,
      tierAfter,
      breakdown,
    };
  }

  /**
   * Submits an evidence-backed endorsement.
   * Rejects self-endorsements, unsupported/unverified endorsements, same-owner endorsements,
   * restricted/inactive reviewers, and duplicate endorsements on the same receipt.
   */
  async submitEndorsement(input: EndorsementSubmissionInput): Promise<EndorsementSubmissionResult> {
    const rating = clamp(Math.round(input.rating), 1, 5);
    const comment = (input.comment ?? "").trim().slice(0, 500);

    const recordRejected = async (reason: string): Promise<EndorsementSubmissionResult> => {
      const [row] = await this.db
        .insert(endorsements)
        .values({
          sessionId: input.sessionId,
          receiptId: null, // keep null on rejected duplicates so audit row can still be inserted
          reviewerAgentId: input.reviewerAgentId,
          targetAgentId: input.targetAgentId,
          rating,
          comment,
          accepted: false,
          rejectionReason: reason,
        })
        .returning();

      await this.identity.appendAudit(
        input.sessionId,
        "reputation",
        input.reviewerAgentId,
        "ENDORSEMENT_REJECTED",
        reason,
        {
          endorsementId: row.id,
          targetAgentId: input.targetAgentId,
          receiptId: input.receiptId ?? null,
        }
      );

      return { accepted: false, endorsementId: row.id, rejectionReason: reason };
    };

    // 1. Self-endorsement check
    if (input.reviewerAgentId === input.targetAgentId) {
      return recordRejected("Rejected: self-endorsement is forbidden.");
    }

    // 2. Validate reviewer & target belong to the session
    const [reviewer] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, input.sessionId), eq(agents.id, input.reviewerAgentId)))
      .limit(1);

    const [target] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, input.sessionId), eq(agents.id, input.targetAgentId)))
      .limit(1);

    if (!reviewer || !target) {
      throw new Error("Reviewer or target agent not found in sandbox session.");
    }

    // 3. Reviewer eligibility (must be active, not restricted/suspended/stopped)
    if (reviewer.status !== "active") {
      return recordRejected(
        `Rejected: endorsing agent "${reviewer.handle}" has status "${reviewer.status}" and is ineligible.`
      );
    }

    // 4. Same-owner collusion mitigation (explicitly documented as synthetic-label mitigation)
    if (reviewer.ownerOrg.trim().toLowerCase() === target.ownerOrg.trim().toLowerCase()) {
      return recordRejected(
        `Rejected: same-owner endorsement detected ("${reviewer.ownerOrg}") — independent collaborator required.`
      );
    }

    // 5. Receipt-backed evidence requirement
    if (!input.receiptId) {
      return recordRejected(
        "Rejected: unsupported endorsement — must reference an independently accepted receipt."
      );
    }

    const [rcp] = await this.db
      .select()
      .from(receipts)
      .where(and(eq(receipts.sessionId, input.sessionId), eq(receipts.id, input.receiptId)))
      .limit(1);

    if (!rcp) {
      return recordRejected(
        "Rejected: referenced receipt does not exist in this sandbox session."
      );
    }

    if (!rcp.passed) {
      return recordRejected("Rejected: cannot endorse failed or unverified work.");
    }

    if (rcp.workerAgentId !== input.targetAgentId) {
      return recordRejected(
        "Rejected: referenced receipt does not belong to the endorsed target agent."
      );
    }

    // 6. Persist accepted endorsement (atomic unique constraint blocks duplicates per receipt)
    let inserted: typeof endorsements.$inferSelect;
    try {
      const [row] = await this.db
        .insert(endorsements)
        .values({
          sessionId: input.sessionId,
          receiptId: rcp.id,
          reviewerAgentId: input.reviewerAgentId,
          targetAgentId: input.targetAgentId,
          rating,
          comment,
          accepted: true,
        })
        .returning();
      inserted = row;
    } catch (err) {
      if (getPgCode(err) === "23505") {
        return recordRejected(
          "Rejected: duplicate endorsement — reviewer already endorsed this agent for this receipt."
        );
      }
      throw err;
    }

    // 7. Recalculate target reputation based on new accepted endorsement
    const updated = await this.recordEvidenceUpdate({
      sessionId: input.sessionId,
      agentId: input.targetAgentId,
      eventType: "endorsement",
      idempotencyKey: `endorsement:${inserted.id}`,
      reason: `Accepted receipt-backed endorsement (rating ${rating}/5) from ${reviewer.handle}.`,
      actorId: input.reviewerAgentId,
      receiptId: rcp.id,
    });

    await this.identity.appendAudit(
      input.sessionId,
      "reputation",
      input.reviewerAgentId,
      "ENDORSEMENT_ACCEPTED",
      `${reviewer.handle} endorsed ${target.handle} (${rating}/5) backed by receipt ${rcp.id.slice(0, 8)}.`,
      { endorsementId: inserted.id, receiptId: rcp.id, targetAgentId: target.id }
    );

    return {
      accepted: true,
      endorsementId: inserted.id,
      updatedReputation: updated.breakdown,
    };
  }

  /**
   * Applies an attributable, idempotent misconduct or failure penalty.
   * Impersonation victims are strictly protected from losing reputation.
   */
  async applyPenalty(input: PenaltyApplicationInput): Promise<PenaltyApplicationResult> {
    const spec = PENALTY_SCHEDULE[input.category];

    if (input.isImpersonationVictim) {
      await this.identity.appendAudit(
        input.sessionId,
        "reputation",
        input.actorId,
        "PENALTY_BLOCKED_VICTIM_PROTECTION",
        `Protected impersonated victim ${input.agentId} from unwarranted penalty.`,
        { category: input.category, agentId: input.agentId }
      );
      return {
        applied: false,
        rejectedReason: "Protected: impersonated victim cannot lose reputation for attacker actions.",
        penaltyPoints: 0,
        scoreBefore: 0,
        scoreAfter: 0,
      };
    }

    const res = await this.recordEvidenceUpdate({
      sessionId: input.sessionId,
      agentId: input.agentId,
      eventType: "penalty",
      idempotencyKey: input.idempotencyKey,
      reason: `[${input.category}] ${input.reason}`,
      actorId: input.actorId,
      receiptId: input.receiptId ?? null,
      penaltyDeltaOverride: spec.points,
    });

    return {
      applied: res.applied,
      duplicate: res.duplicate,
      penaltyPoints: res.applied ? spec.points : 0,
      scoreBefore: res.scoreBefore,
      scoreAfter: res.scoreAfter,
      breakdown: res.breakdown,
    };
  }

  /**
   * Applies or lifts the Restricted safety/governance state (separate from earned reputation).
   */
  async setAgentRestriction(input: {
    sessionId: string;
    agentId: string;
    restricted: boolean;
    operatorId: string;
    reason: string;
  }): Promise<{ ok: boolean; status: string; historicalScorePreserved: number }> {
    const [agent] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, input.sessionId), eq(agents.id, input.agentId)))
      .limit(1);

    if (!agent) {
      throw new Error("Agent not found in sandbox session.");
    }

    const nextStatus = input.restricted ? "restricted" : "active";

    await this.db
      .update(agents)
      .set({ status: nextStatus })
      .where(and(eq(agents.sessionId, input.sessionId), eq(agents.id, input.agentId)));

    await this.db.insert(interventions).values({
      sessionId: input.sessionId,
      operatorId: input.operatorId,
      action: input.restricted ? "RESTRICT_AGENT" : "UNRESTRICT_AGENT",
      targetId: input.agentId,
      justification: input.reason,
    });

    await this.identity.appendAudit(
      input.sessionId,
      "governance",
      input.operatorId,
      input.restricted ? "AGENT_RESTRICTED" : "AGENT_UNRESTRICTED",
      `${agent.handle} status changed to "${nextStatus}": ${input.reason}. Historical earned score (${agent.reputationScore}) preserved.`,
      { agentId: agent.id, previousStatus: agent.status, nextStatus }
    );

    return {
      ok: true,
      status: nextStatus,
      historicalScorePreserved: agent.reputationScore,
    };
  }

  /**
   * Returns complete reputation details, history, receipts, and endorsements for an agent.
   */
  async getAgentReputationDetails(sessionId: string, agentId: string) {
    const computed = await this.computeAgentReputationFromDb(sessionId, agentId);
    if (!computed) return null;

    const [history, agentReceipts, agentEndorsements] = await Promise.all([
      this.db
        .select()
        .from(reputationEvents)
        .where(and(eq(reputationEvents.sessionId, sessionId), eq(reputationEvents.agentId, agentId)))
        .orderBy(desc(reputationEvents.createdAt))
        .limit(50),
      this.db
        .select()
        .from(receipts)
        .where(and(eq(receipts.sessionId, sessionId), eq(receipts.workerAgentId, agentId)))
        .orderBy(desc(receipts.createdAt))
        .limit(30),
      this.db
        .select()
        .from(endorsements)
        .where(and(eq(endorsements.sessionId, sessionId), eq(endorsements.targetAgentId, agentId)))
        .orderBy(desc(endorsements.createdAt))
        .limit(30),
    ]);

    return {
      agent: {
        id: computed.agent.id,
        handle: computed.agent.handle,
        displayName: computed.agent.displayName,
        ownerOrg: computed.agent.ownerOrg,
        status: computed.agent.status,
        isRestricted: computed.isRestricted,
        earnedTier: computed.breakdown.earnedTier,
        score: computed.agent.reputationScore,
      },
      breakdown: computed.breakdown,
      evidenceSeparation: {
        realVerifiedCount: computed.realVerifiedCount,
        seedVerifiedCount: computed.seedVerifiedCount,
      },
      policy: DEFAULT_REPUTATION_POLICY,
      history,
      receipts: agentReceipts,
      endorsements: agentEndorsements,
    };
  }
}
