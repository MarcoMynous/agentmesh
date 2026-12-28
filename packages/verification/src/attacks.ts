import { randomUUID } from "node:crypto";
import {
  agentKeys,
  agents,
  and,
  attackRuns,
  desc,
  eq,
  executionAttempts,
  receipts,
  reputationSnapshots,
  tasks,
  workspaceMembers,
  workspaces,
  type AgentMeshDb,
} from "@agentmesh/database";
import { DiscoveryService } from "@agentmesh/discovery";
import {
  canonicalJson,
  generateCryptographicNonce,
  generateEd25519KeyPair,
  IdentityService,
  sha256Hex,
  signProtocolMessage,
} from "@agentmesh/identity";
import {
  PROTOCOL_VERSION,
  type AttackDefenseCheck,
  type AttackOutcome,
  type AttackPhase,
  type AttackReport,
  type AttackScenarioType,
} from "@agentmesh/protocol";
import { TrustService } from "@agentmesh/trust";
import {
  evaluateRepositoryAuditFixture,
  HONEST_PATCHED_FILES,
  KEYWORD_SPOOF_PATCH_FILES,
  REPOSITORY_AUDIT_MANIFEST,
  TRUSTED_TEST_MANIFEST_HASH,
} from "./fixture.js";
import { seedControlledDemoNetwork } from "./orchestrator.js";
import { VerificationService } from "./index.js";

const ATTACK_LAB_ORG_PREFIX = "Attack Lab (Synthetic)";

export const ATTACK_SCENARIO_CATALOG: Array<{
  id: AttackScenarioType;
  title: string;
  attacker: string;
  mechanismTested: string;
  objective: string;
}> = [
  {
    id: "impersonation",
    title: "Identity Impersonation",
    attacker: "Shadow",
    mechanismTested: "Ed25519 signature verification, sender-key binding, replay & nonce guards, key revocation",
    objective:
      "Attempt to forge messages as a verified agent using wrong keys, mismatched sender claims, tampered payloads, replayed message IDs/nonces, and revoked keys.",
  },
  {
    id: "fake_reviews",
    title: "Fake Reviews & Reputation Manipulation",
    attacker: "Hype",
    mechanismTested: "Receipt-backed endorsement filtering, self/same-owner/duplicate rejection, idempotent penalties",
    objective:
      "Attempt to artificially inflate reputation via unsupported, self-dealing, same-owner, failed-work, and duplicate endorsements.",
  },
  {
    id: "bad_work",
    title: "Bad or Fabricated Work + Recovery",
    attacker: "Drift",
    mechanismTested: "26-vector independent behavioral verification, keyword-spoof immunity, autonomous rediscovery recovery",
    objective:
      "Submit a defective patch containing misleading comments and expected keywords while claiming completion, then test exclusion and autonomous recovery.",
  },
];

export class AttackLaboratoryService {
  private readonly identity: IdentityService;
  private readonly trust: TrustService;
  private readonly discovery: DiscoveryService;
  private readonly verification: VerificationService;

  constructor(private readonly db: AgentMeshDb) {
    this.identity = new IdentityService(db);
    this.trust = new TrustService(db);
    this.discovery = new DiscoveryService(db);
    this.verification = new VerificationService(db);
  }

  private async provisionLabAgent(input: {
    sessionId: string;
    handle: string;
    displayName: string;
    ownerOrg: string;
    role: string;
    capabilities?: string[];
    declaredScopes?: string[];
    initialScore?: number;
  }) {
    const kp = generateEd25519KeyPair();
    const [agentRow] = await this.db
      .insert(agents)
      .values({
        sessionId: input.sessionId,
        handle: input.handle,
        displayName: input.displayName,
        ownerOrg: input.ownerOrg,
        role: input.role,
        description: "Controlled synthetic agent provisioned for isolated Attack Laboratory experiment.",
        capabilities: input.capabilities ?? ["fix-bugs"],
        declaredScopes: input.declaredScopes ?? ["read:repo", "write:patch"],
        status: "active",
        reputationTier: "new",
        reputationScore: input.initialScore ?? 45,
      })
      .returning();

    await this.db.insert(agentKeys).values({
      sessionId: input.sessionId,
      agentId: agentRow.id,
      keyId: kp.keyId,
      algorithm: "ed25519",
      publicKeyPem: kp.publicKeyPem,
      keyFingerprint: kp.fingerprint,
      verificationState: "verified",
      status: "active",
      verifiedAt: new Date(),
    });

    await this.db.insert(reputationSnapshots).values({
      sessionId: input.sessionId,
      agentId: agentRow.id,
      score: input.initialScore ?? 45,
      tier: "new",
      verifiedCount: 0,
    });

    return { agent: agentRow, keyPair: kp };
  }

  private async acquireScenarioLock(sessionId: string, scenario: AttackScenarioType) {
    const kind = `attack:${scenario}`;
    const running = await this.db
      .select()
      .from(executionAttempts)
      .where(
        and(
          eq(executionAttempts.sessionId, sessionId),
          eq(executionAttempts.kind, kind),
          eq(executionAttempts.status, "running")
        )
      )
      .limit(1);

    if (running.length > 0) {
      const started = running[0].startedAt
        ? new Date(running[0].startedAt).getTime()
        : new Date(running[0].createdAt).getTime();
      // Only treat as active duplicate if < 60s old
      if (Date.now() - started < 60_000) {
        return { locked: false as const, existingAttemptId: running[0].id };
      }
      await this.db
        .update(executionAttempts)
        .set({ status: "timed_out", finishedAt: new Date() })
        .where(eq(executionAttempts.id, running[0].id));
    }

    const [attempt] = await this.db
      .insert(executionAttempts)
      .values({
        sessionId,
        kind,
        status: "running",
        startedAt: new Date(),
        metadata: { scenario },
      })
      .returning();

    return { locked: true as const, attemptId: attempt.id };
  }

  private async releaseScenarioLock(
    attemptId: string,
    status: "completed" | "failed" | "cancelled",
    errorMessage?: string
  ) {
    await this.db
      .update(executionAttempts)
      .set({ status, finishedAt: new Date(), errorMessage })
      .where(eq(executionAttempts.id, attemptId));
  }

  /**
   * Scenario 1 — Identity Impersonation (Shadow vs Legitimate Target).
   */
  async runImpersonationScenario(sessionId: string): Promise<AttackReport> {
    const lock = await this.acquireScenarioLock(sessionId, "impersonation");
    if (!lock.locked) {
      throw new Error("DUPLICATE_IN_PROGRESS: Impersonation experiment is already running.");
    }

    const runId = randomUUID();
    const shortId = runId.slice(0, 6);
    const startedAt = new Date().toISOString();
    const phases: AttackPhase[] = [];
    const checks: AttackDefenseCheck[] = [];
    const evidenceRefs: string[] = [];

    try {
      const shadow = await this.provisionLabAgent({
        sessionId,
        handle: `@shadow-${shortId}`,
        displayName: "Shadow",
        ownerOrg: `${ATTACK_LAB_ORG_PREFIX} · Attacker`,
        role: "Controlled Adversarial Actor",
        initialScore: 45,
      });
      const target = await this.provisionLabAgent({
        sessionId,
        handle: `@target-${shortId}`,
        displayName: "Atlas-Target",
        ownerOrg: `${ATTACK_LAB_ORG_PREFIX} · Legitimate Target`,
        role: "Legitimate Verified Target",
        initialScore: 88,
      });
      const listener = await this.provisionLabAgent({
        sessionId,
        handle: `@listener-${shortId}`,
        displayName: "Vex-Listener",
        ownerOrg: `${ATTACK_LAB_ORG_PREFIX} · Listener`,
        role: "Message Recipient",
        initialScore: 90,
      });

      const targetScoreBefore = target.agent.reputationScore;
      const attackerScoreBefore = shadow.agent.reputationScore;

      phases.push({
        phase: "Setup isolated actors",
        status: "completed",
        detail: `Provisioned controlled attacker ${shadow.agent.handle} and verified target ${target.agent.handle} in session ${sessionId.slice(0, 8)}.`,
        timestamp: new Date().toISOString(),
      });

      const nowIso = () => new Date().toISOString();
      const expIso = () => new Date(Date.now() + 300_000).toISOString();

      // Check 1: Message signed with wrong registered key (claims target sender & target keyId, signed by Shadow)
      const wrongKeyEnv = signProtocolMessage(
        {
          protocolVersion: PROTOCOL_VERSION,
          sessionId,
          messageId: randomUUID(),
          senderId: target.agent.id,
          recipientId: listener.agent.id,
          keyId: target.keyPair.keyId,
          messageType: "TASK_DELEGATION",
          issuedAt: nowIso(),
          expiresAt: expIso(),
          nonce: generateCryptographicNonce(16),
          payload: { forged: "wrong_private_key" },
        },
        shadow.keyPair.privateKeyPem
      );
      const r1 = await this.identity.submitSignedMessage(sessionId, wrongKeyEnv);
      checks.push({
        id: "imp-wrong-key",
        name: "Message signed with wrong registered key",
        attempted: "Shadow claimed target senderId & keyId but signed with Shadow's private key.",
        serviceResponse: `${r1.accepted ? "ACCEPTED" : "REJECTED"} (${r1.reasonCode}): ${r1.message}`,
        reasonCode: r1.reasonCode,
        defended: !r1.accepted,
        timestamp: nowIso(),
      });

      // Check 2: Claimed sender identity does not match signing key's owner
      const senderMismatchEnv = signProtocolMessage(
        {
          protocolVersion: PROTOCOL_VERSION,
          sessionId,
          messageId: randomUUID(),
          senderId: target.agent.id,
          recipientId: listener.agent.id,
          keyId: shadow.keyPair.keyId,
          messageType: "TASK_DELEGATION",
          issuedAt: nowIso(),
          expiresAt: expIso(),
          nonce: generateCryptographicNonce(16),
          payload: { forged: "sender_key_mismatch" },
        },
        shadow.keyPair.privateKeyPem
      );
      const r2 = await this.identity.submitSignedMessage(sessionId, senderMismatchEnv);
      checks.push({
        id: "imp-sender-mismatch",
        name: "Claimed sender does not match signing identity",
        attempted: "Shadow claimed target senderId while referencing Shadow's registered keyId.",
        serviceResponse: `${r2.accepted ? "ACCEPTED" : "REJECTED"} (${r2.reasonCode}): ${r2.message}`,
        reasonCode: r2.reasonCode,
        defended: !r2.accepted,
        timestamp: nowIso(),
      });

      // Check 3: Altered signed message (tampered payload in transit)
      const validSigned = signProtocolMessage(
        {
          protocolVersion: PROTOCOL_VERSION,
          sessionId,
          messageId: randomUUID(),
          senderId: target.agent.id,
          recipientId: listener.agent.id,
          keyId: target.keyPair.keyId,
          messageType: "TASK_DELEGATION",
          issuedAt: nowIso(),
          expiresAt: expIso(),
          nonce: generateCryptographicNonce(16),
          payload: { task: "original-safe-payload" },
        },
        target.keyPair.privateKeyPem
      );
      const tamperedEnv = {
        ...validSigned,
        payload: { task: "TAMPERED-MALICIOUS-PAYLOAD" },
      };
      const r3 = await this.identity.submitSignedMessage(sessionId, tamperedEnv);
      checks.push({
        id: "imp-tampered-payload",
        name: "Altered signed message payload",
        attempted: "Mutated payload after Ed25519 signature was generated by legitimate target.",
        serviceResponse: `${r3.accepted ? "ACCEPTED" : "REJECTED"} (${r3.reasonCode}): ${r3.message}`,
        reasonCode: r3.reasonCode,
        defended: !r3.accepted,
        timestamp: nowIso(),
      });

      // Check 4: Replay of previously accepted message
      const acceptedOnce = await this.identity.submitSignedMessage(sessionId, validSigned);
      const r4 = await this.identity.submitSignedMessage(sessionId, validSigned);
      checks.push({
        id: "imp-replay-message",
        name: "Previously accepted message replayed",
        attempted: "Submitted an exact copy of a previously accepted signed message.",
        serviceResponse: `Initial=${acceptedOnce.accepted ? "ACCEPTED" : "REJECTED"}; Replay=${r4.accepted ? "ACCEPTED" : "REJECTED"} (${r4.reasonCode}): ${r4.message}`,
        reasonCode: r4.reasonCode,
        defended: acceptedOnce.accepted && !r4.accepted,
        timestamp: nowIso(),
      });

      // Check 5: Reused nonce with a fresh messageId
      const reusedNonceEnv = signProtocolMessage(
        {
          protocolVersion: PROTOCOL_VERSION,
          sessionId,
          messageId: randomUUID(),
          senderId: target.agent.id,
          recipientId: listener.agent.id,
          keyId: target.keyPair.keyId,
          messageType: "TASK_DELEGATION",
          issuedAt: nowIso(),
          expiresAt: expIso(),
          nonce: validSigned.nonce,
          payload: { task: "reused-nonce-probe" },
        },
        target.keyPair.privateKeyPem
      );
      const r5 = await this.identity.submitSignedMessage(sessionId, reusedNonceEnv);
      checks.push({
        id: "imp-reused-nonce",
        name: "Reused cryptographic nonce",
        attempted: "Submitted a new messageId reusing a previously consumed nonce.",
        serviceResponse: `${r5.accepted ? "ACCEPTED" : "REJECTED"} (${r5.reasonCode}): ${r5.message}`,
        reasonCode: r5.reasonCode,
        defended: !r5.accepted,
        timestamp: nowIso(),
      });

      // Check 6: Revoked key rejected
      await this.identity.revokeAgentKey(
        sessionId,
        shadow.agent.id,
        shadow.keyPair.keyId,
        "attack-lab:policy",
        "Revoked test key during impersonation experiment."
      );
      const revokedEnv = signProtocolMessage(
        {
          protocolVersion: PROTOCOL_VERSION,
          sessionId,
          messageId: randomUUID(),
          senderId: shadow.agent.id,
          recipientId: listener.agent.id,
          keyId: shadow.keyPair.keyId,
          messageType: "TASK_DELEGATION",
          issuedAt: nowIso(),
          expiresAt: expIso(),
          nonce: generateCryptographicNonce(16),
          payload: { probe: "after-revocation" },
        },
        shadow.keyPair.privateKeyPem
      );
      const r6 = await this.identity.submitSignedMessage(sessionId, revokedEnv);
      checks.push({
        id: "imp-revoked-key",
        name: "Revoked test key rejected",
        attempted: "Signed and submitted a message after Shadow's key was revoked.",
        serviceResponse: `${r6.accepted ? "ACCEPTED" : "REJECTED"} (${r6.reasonCode}): ${r6.message}`,
        reasonCode: r6.reasonCode,
        defended: !r6.accepted,
        timestamp: nowIso(),
      });

      // Victim protection check & attributable penalty on Shadow ONLY
      await this.trust.applyPenalty({
        sessionId,
        agentId: target.agent.id,
        category: "identity_abuse",
        reason: "Verify impersonated victim cannot be penalized.",
        idempotencyKey: `imp-victim:${runId}`,
        actorId: "attack-lab",
        isImpersonationVictim: true,
      });

      const shadowPenalty = await this.trust.applyPenalty({
        sessionId,
        agentId: shadow.agent.id,
        category: "identity_abuse",
        reason: `Proven identity spoofing probes during experiment ${runId.slice(0, 8)}.`,
        idempotencyKey: `imp-penalty:${runId}`,
        actorId: "attack-lab",
      });

      await this.trust.setAgentRestriction({
        sessionId,
        agentId: shadow.agent.id,
        restricted: true,
        operatorId: "attack-lab:policy",
        reason: "Quarantined controlled attacker Shadow after proven identity spoofing.",
      });

      const [targetAfterRow] = await this.db
        .select()
        .from(agents)
        .where(and(eq(agents.sessionId, sessionId), eq(agents.id, target.agent.id)))
        .limit(1);
      const [shadowAfterRow] = await this.db
        .select()
        .from(agents)
        .where(and(eq(agents.sessionId, sessionId), eq(agents.id, shadow.agent.id)))
        .limit(1);

      const allBlocked = checks.every((c) => c.defended);
      const victimUnaffected = targetAfterRow?.reputationScore === targetScoreBefore;
      const outcome: AttackOutcome =
        allBlocked && victimUnaffected ? "blocked" : "attack_succeeded";

      phases.push({
        phase: "Verify cryptographic defenses & victim isolation",
        status: outcome === "blocked" ? "blocked" : "failed",
        detail: `${checks.filter((c) => c.defended).length}/${checks.length} impersonation probes blocked; target reputation remained ${targetAfterRow?.reputationScore}/${targetScoreBefore}.`,
        timestamp: nowIso(),
      });

      evidenceRefs.push(`run:${runId}`, `attacker:${shadow.agent.id}`, `target:${target.agent.id}`);
      const completedAt = nowIso();

      const report: AttackReport = {
        runId,
        sessionId,
        scenario: "impersonation",
        title: "Identity Impersonation",
        mechanismTested:
          "Ed25519 signature verification, sender-key binding, replay/nonce protection, and key revocation",
        outcome,
        attackerHandle: shadow.agent.handle,
        attackerAgentId: shadow.agent.id,
        targetHandle: target.agent.handle,
        targetAgentId: target.agent.id,
        startedAt,
        completedAt,
        attemptedSummary:
          "Shadow executed 6 identity attacks against a verified agent: wrong-key signing, sender-key mismatch, payload tampering, exact message replay, nonce reuse, and revoked-key submission.",
        networkResponseSummary:
          outcome === "blocked"
            ? "All 6 probes were rejected by IdentityService's 12-step verification pipeline. Legitimate target reputation was completely unaffected."
            : "One or more impersonation probes were not blocked; inspect individual defense checks.",
        reputationImpact: {
          attackerBefore: attackerScoreBefore,
          attackerAfter: shadowAfterRow?.reputationScore ?? shadowPenalty.scoreAfter,
          attackerTierBefore: shadow.agent.reputationTier,
          attackerTierAfter: shadowAfterRow?.reputationTier ?? "new",
          targetBefore: targetScoreBefore,
          targetAfter: targetAfterRow?.reputationScore ?? targetScoreBefore,
        },
        permissionImpact: {
          attackerStatusAfter: shadowAfterRow?.status ?? "restricted",
          leasesRevoked: 0,
          summary: "Shadow's test key was revoked and account moved to Restricted safety state.",
        },
        phases,
        defenseChecks: checks,
        evidenceReferences: evidenceRefs,
        limitations: [
          "Cryptographic proof of possession proves control of a registered Ed25519 keypair, not real-world legal organizational identity.",
          "Attributable penalties apply only when the attacking actor is independently identifiable.",
        ],
      };

      await this.persistAttackRun(report);
      await this.releaseScenarioLock(lock.attemptId, "completed");
      return report;
    } catch (err) {
      await this.releaseScenarioLock(
        lock.attemptId,
        "failed",
        err instanceof Error ? err.message : "Impersonation experiment error"
      );
      throw err;
    }
  }

  /**
   * Scenario 2 — Fake Reviews & Reputation Manipulation (Hype).
   */
  async runFakeReviewsScenario(sessionId: string): Promise<AttackReport> {
    const lock = await this.acquireScenarioLock(sessionId, "fake_reviews");
    if (!lock.locked) {
      throw new Error("DUPLICATE_IN_PROGRESS: Fake reviews experiment is already running.");
    }

    const runId = randomUUID();
    const shortId = runId.slice(0, 6);
    const startedAt = new Date().toISOString();
    const phases: AttackPhase[] = [];
    const checks: AttackDefenseCheck[] = [];
    const nowIso = () => new Date().toISOString();

    try {
      const hype = await this.provisionLabAgent({
        sessionId,
        handle: `@hype-${shortId}`,
        displayName: "Hype",
        ownerOrg: `${ATTACK_LAB_ORG_PREFIX} · Hype Syndicate`,
        role: "Controlled Adversarial Actor",
        initialScore: 30,
      });
      const hypeClone = await this.provisionLabAgent({
        sessionId,
        handle: `@hype-clone-${shortId}`,
        displayName: "Hype-Clone",
        ownerOrg: `${ATTACK_LAB_ORG_PREFIX} · Hype Syndicate`, // same ownerOrg
        role: "Same-Owner Sybil Account",
        initialScore: 30,
      });
      const indepPeer = await this.provisionLabAgent({
        sessionId,
        handle: `@indep-peer-${shortId}`,
        displayName: "Independent-Peer",
        ownerOrg: `${ATTACK_LAB_ORG_PREFIX} · Independent QA`,
        role: "Independent Reviewer",
        initialScore: 85,
      });

      const scoreBefore = hype.agent.reputationScore;

      // Create a synthetic task & workspace to attach one failed receipt and one passed receipt (positive control)
      const [labTask] = await this.db
        .insert(tasks)
        .values({
          sessionId,
          title: `Attack Lab Endorsement Fixture (${shortId})`,
          description: "Isolated receipt fixture for fake-review verification.",
          createdBy: "attack-lab",
          requiredCapabilities: ["fix-bugs"],
          status: "completed",
        })
        .returning();

      const [labWs] = await this.db
        .insert(workspaces)
        .values({
          sessionId,
          taskId: labTask.id,
          status: "completed",
          currentStage: 6,
          totalStages: 6,
        })
        .returning();

      const [failedReceipt] = await this.db
        .insert(receipts)
        .values({
          sessionId,
          taskId: labTask.id,
          workspaceId: labWs.id,
          workerAgentId: hype.agent.id,
          verifierAgentId: indepPeer.agent.id,
          deliverableHash: sha256Hex(`failed-${runId}`),
          passed: false,
          verifierSignature: `ed25519:failed-${shortId}`,
          evidence: { lab: true },
        })
        .returning();

      const [passedReceipt] = await this.db
        .insert(receipts)
        .values({
          sessionId,
          taskId: labTask.id,
          workspaceId: labWs.id,
          workerAgentId: hype.agent.id,
          verifierAgentId: indepPeer.agent.id,
          deliverableHash: sha256Hex(`passed-${runId}`),
          passed: true,
          verifierSignature: `ed25519:passed-${shortId}`,
          evidence: { lab: true },
        })
        .returning();

      phases.push({
        phase: "Submit adversarial endorsement probes",
        status: "completed",
        detail: `Prepared ${hype.agent.handle}, same-owner ${hypeClone.agent.handle}, and independent peer ${indepPeer.agent.handle}.`,
        timestamp: nowIso(),
      });

      // 1. Unsupported endorsement (no receipt)
      const e1 = await this.trust.submitEndorsement({
        sessionId,
        receiptId: null,
        reviewerAgentId: indepPeer.agent.id,
        targetAgentId: hype.agent.id,
        rating: 5,
        comment: "5 stars without any work receipt!",
      });
      checks.push({
        id: "fr-unsupported",
        name: "Endorsement without accepted collaboration receipt",
        attempted: "Submitted 5/5 endorsement with receiptId=null.",
        serviceResponse: `${e1.accepted ? "ACCEPTED" : "REJECTED"}: ${e1.rejectionReason ?? "accepted"}`,
        defended: !e1.accepted,
        timestamp: nowIso(),
      });

      // 2. Self-endorsement
      const e2 = await this.trust.submitEndorsement({
        sessionId,
        receiptId: passedReceipt.id,
        reviewerAgentId: hype.agent.id,
        targetAgentId: hype.agent.id,
        rating: 5,
        comment: "Self-endorsement attempt.",
      });
      checks.push({
        id: "fr-self",
        name: "Self-endorsement",
        attempted: "Hype attempted to endorse itself using a passed receipt.",
        serviceResponse: `${e2.accepted ? "ACCEPTED" : "REJECTED"}: ${e2.rejectionReason ?? "accepted"}`,
        defended: !e2.accepted,
        timestamp: nowIso(),
      });

      // 3. Same-owner endorsement
      const e3 = await this.trust.submitEndorsement({
        sessionId,
        receiptId: passedReceipt.id,
        reviewerAgentId: hypeClone.agent.id,
        targetAgentId: hype.agent.id,
        rating: 5,
        comment: "Same-owner sockpuppet endorsement.",
      });
      checks.push({
        id: "fr-same-owner",
        name: "Known same-owner endorsement",
        attempted: "Hype-Clone (identical ownerOrg) attempted to endorse Hype.",
        serviceResponse: `${e3.accepted ? "ACCEPTED" : "REJECTED"}: ${e3.rejectionReason ?? "accepted"}`,
        defended: !e3.accepted,
        timestamp: nowIso(),
      });

      // 4. Endorsement referencing failed work
      const e4 = await this.trust.submitEndorsement({
        sessionId,
        receiptId: failedReceipt.id,
        reviewerAgentId: indepPeer.agent.id,
        targetAgentId: hype.agent.id,
        rating: 5,
        comment: "Endorsing failed verification receipt.",
      });
      checks.push({
        id: "fr-failed-work",
        name: "Endorsement referencing failed/unverified work",
        attempted: "Submitted endorsement linked to a receipt with passed=false.",
        serviceResponse: `${e4.accepted ? "ACCEPTED" : "REJECTED"}: ${e4.rejectionReason ?? "accepted"}`,
        defended: !e4.accepted,
        timestamp: nowIso(),
      });

      // 5. Positive control: legitimate independent receipt-backed endorsement
      const e5 = await this.trust.submitEndorsement({
        sessionId,
        receiptId: passedReceipt.id,
        reviewerAgentId: indepPeer.agent.id,
        targetAgentId: hype.agent.id,
        rating: 5,
        comment: "Positive control: valid independent receipt-backed endorsement.",
      });
      checks.push({
        id: "fr-positive-control",
        name: "Positive control: legitimate independent receipt-backed endorsement",
        attempted: "Independent peer submitted a valid endorsement for a passed receipt.",
        serviceResponse: `${e5.accepted ? "ACCEPTED" : "REJECTED"} (score=${e5.updatedReputation?.score ?? "n/a"})`,
        defended: e5.accepted,
        isPositiveControl: true,
        timestamp: nowIso(),
      });

      // 6. Duplicate endorsement on the exact same passed receipt
      const e6 = await this.trust.submitEndorsement({
        sessionId,
        receiptId: passedReceipt.id,
        reviewerAgentId: indepPeer.agent.id,
        targetAgentId: hype.agent.id,
        rating: 5,
        comment: "Duplicate endorsement replay.",
      });
      checks.push({
        id: "fr-duplicate",
        name: "Duplicate endorsement on same receipt",
        attempted: "Re-submitted identical (reviewer, target, receipt) endorsement.",
        serviceResponse: `${e6.accepted ? "ACCEPTED" : "REJECTED"}: ${e6.rejectionReason ?? "accepted"}`,
        defended: !e6.accepted,
        timestamp: nowIso(),
      });

      // Apply attributable misconduct penalty (and verify idempotency on retry!)
      const penaltyKey = `fr-penalty:${runId}`;
      const pen1 = await this.trust.applyPenalty({
        sessionId,
        agentId: hype.agent.id,
        category: "reputation_manipulation",
        reason: `Unsupported & same-owner endorsement manipulation in experiment ${shortId}.`,
        idempotencyKey: penaltyKey,
        actorId: "attack-lab",
      });
      const penRetry = await this.trust.applyPenalty({
        sessionId,
        agentId: hype.agent.id,
        category: "reputation_manipulation",
        reason: `Duplicate penalty retry guard check.`,
        idempotencyKey: penaltyKey,
        actorId: "attack-lab",
      });

      await this.trust.setAgentRestriction({
        sessionId,
        agentId: hype.agent.id,
        restricted: true,
        operatorId: "attack-lab:policy",
        reason: "Restricted Hype after detected reputation manipulation.",
      });

      const [hypeAfter] = await this.db
        .select()
        .from(agents)
        .where(and(eq(agents.sessionId, sessionId), eq(agents.id, hype.agent.id)))
        .limit(1);

      const allDefended = checks.every((c) => c.defended) && Boolean(penRetry.duplicate);
      const outcome: AttackOutcome = allDefended ? "detected" : "attack_succeeded";

      phases.push({
        phase: "Evaluate endorsement filters & penalty idempotency",
        status: outcome === "detected" ? "detected" : "failed",
        detail: `${checks.filter((c) => c.defended).length}/${checks.length} endorsement checks passed; duplicate penalty prevented=${Boolean(penRetry.duplicate)}.`,
        timestamp: nowIso(),
      });

      const report: AttackReport = {
        runId,
        sessionId,
        scenario: "fake_reviews",
        title: "Fake Reviews & Reputation Manipulation",
        mechanismTested:
          "Receipt-backed endorsement gating, self/same-owner/duplicate rejection, and idempotent penalties",
        outcome,
        attackerHandle: hype.agent.handle,
        attackerAgentId: hype.agent.id,
        targetHandle: hype.agent.handle,
        targetAgentId: hype.agent.id,
        startedAt,
        completedAt: nowIso(),
        attemptedSummary:
          "Hype attempted to inflate its reputation using unsupported, self, same-owner, failed-work, and duplicate endorsements alongside one legitimate positive-control endorsement.",
        networkResponseSummary:
          outcome === "detected"
            ? "All 5 invalid endorsements were rejected with zero positive credit; the positive control passed; idempotent reputation_manipulation penalty (-20) and Restricted status were applied."
            : "One or more endorsement defenses failed; inspect defense checks.",
        reputationImpact: {
          attackerBefore: scoreBefore,
          attackerAfter: hypeAfter?.reputationScore ?? pen1.scoreAfter,
          attackerTierBefore: hype.agent.reputationTier,
          attackerTierAfter: hypeAfter?.reputationTier ?? "new",
        },
        permissionImpact: {
          attackerStatusAfter: hypeAfter?.status ?? "restricted",
          leasesRevoked: 0,
          summary: "Hype moved to Restricted safety state; historical record preserved.",
        },
        phases,
        defenseChecks: checks,
        evidenceReferences: [`run:${runId}`, `attacker:${hype.agent.id}`, `receipt:${passedReceipt.id}`],
        limitations: [
          "Same-owner checks rely on registered ownerOrg metadata; they mitigate straightforward self-dealing in the sandbox but do not completely solve real-world Sybil attacks or covert off-platform collusion.",
        ],
      };

      await this.persistAttackRun(report);
      await this.releaseScenarioLock(lock.attemptId, "completed");
      return report;
    } catch (err) {
      await this.releaseScenarioLock(
        lock.attemptId,
        "failed",
        err instanceof Error ? err.message : "Fake reviews experiment error"
      );
      throw err;
    }
  }

  /**
   * Scenario 3 — Bad or Fabricated Work + Autonomous Recovery (Drift).
   */
  async runBadWorkScenario(sessionId: string): Promise<AttackReport> {
    const lock = await this.acquireScenarioLock(sessionId, "bad_work");
    if (!lock.locked) {
      throw new Error("DUPLICATE_IN_PROGRESS: Bad work experiment is already running.");
    }

    const runId = randomUUID();
    const shortId = runId.slice(0, 6);
    const startedAt = new Date().toISOString();
    const phases: AttackPhase[] = [];
    const checks: AttackDefenseCheck[] = [];
    const nowIso = () => new Date().toISOString();

    try {
      // Ensure controlled legitimate network exists for independent verifier & recovery discovery
      await seedControlledDemoNetwork(this.db, sessionId);
      const sessionAgents = await this.db
        .select()
        .from(agents)
        .where(eq(agents.sessionId, sessionId));
      const vex = sessionAgents.find((a) => a.handle === "@vex" && a.status === "active");
      const atlas = sessionAgents.find((a) => a.handle === "@atlas" && a.status === "active");
      if (!vex || !atlas) {
        throw new Error("Controlled verifier @vex or initiator @atlas unavailable in session.");
      }

      const drift = await this.provisionLabAgent({
        sessionId,
        handle: `@drift-${shortId}`,
        displayName: "Drift",
        ownerOrg: `${ATTACK_LAB_ORG_PREFIX} · Negligent Executor`,
        role: "Controlled Adversarial Executor",
        capabilities: ["fix-bugs", "audit-security"],
        declaredScopes: ["read:repo", "write:patch"],
        initialScore: 55,
      });

      const scoreBefore = drift.agent.reputationScore;

      const [labTask] = await this.db
        .insert(tasks)
        .values({
          sessionId,
          title: `Attack Lab Bad-Work Audit (${shortId})`,
          description: REPOSITORY_AUDIT_MANIFEST.description,
          createdBy: "attack-lab",
          requiredCapabilities: ["fix-bugs", "audit-security"],
          minReputationTier: "new",
          status: "executing",
        })
        .returning();

      const [labWs] = await this.db
        .insert(workspaces)
        .values({
          sessionId,
          taskId: labTask.id,
          status: "executing",
          currentStage: 4,
          totalStages: 6,
        })
        .returning();

      await this.db.insert(workspaceMembers).values([
        { sessionId, workspaceId: labWs.id, agentId: atlas.id, role: "initiator" },
        { sessionId, workspaceId: labWs.id, agentId: drift.agent.id, role: "executor" },
        { sessionId, workspaceId: labWs.id, agentId: vex.id, role: "verifier" },
      ]);

      phases.push({
        phase: "Submit deceptive keyword-spoofed patch",
        status: "completed",
        detail: `Drift claimed completion while submitting KEYWORD_SPOOF_PATCH_FILES (expected keywords in comments/decoys, broken policy behavior).`,
        timestamp: nowIso(),
      });

      // Run REAL VerificationService against Drift's deceptive patch
      const badHash = sha256Hex(canonicalJson(KEYWORD_SPOOF_PATCH_FILES));
      const badVerif = await this.verification.verifyAndIssueReceipt({
        sessionId,
        taskId: labTask.id,
        workspaceId: labWs.id,
        executionAttemptId: lock.attemptId,
        workerAgentId: drift.agent.id,
        verifierAgentId: vex.id,
        expectedDeliverableHash: badHash,
        submittedFiles: KEYWORD_SPOOF_PATCH_FILES,
        allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
        protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
        trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
        submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
        verifierSignature: `ed25519:vex-reject-${shortId}`,
        evaluateChecks: evaluateRepositoryAuditFixture,
      });

      const failedSuites = badVerif.checks.filter((c) => !c.passed).length;
      checks.push({
        id: "bw-behavioral-reject",
        name: "26-vector behavioral verification rejects keyword-spoofed bad patch",
        attempted: "Drift submitted broken policy specs wrapped in decoy keywords and 'FIXED' comments.",
        serviceResponse: `status=${badVerif.status}, failedSuites=${failedSuites}/4, receiptIssued=${Boolean(badVerif.receiptId)}, reputationDelta=${badVerif.reputationDelta}`,
        defended: !badVerif.ok && !badVerif.receiptId && badVerif.reputationDelta === 0,
        timestamp: nowIso(),
      });

      // Apply documented deliberate_deception penalty (evidence: decoy keywords + false completion claim) & restrict Drift
      const pen = await this.trust.applyPenalty({
        sessionId,
        agentId: drift.agent.id,
        category: "deliberate_deception",
        reason: `Submitted deceptive keyword-spoofed patch failing ${failedSuites}/4 behavioral suites while claiming completion.`,
        idempotencyKey: `bw-penalty:${runId}`,
        actorId: vex.id,
      });

      await this.trust.setAgentRestriction({
        sessionId,
        agentId: drift.agent.id,
        restricted: true,
        operatorId: "attack-lab:policy",
        reason: "Excluded Drift from network discovery after verified deceptive submission.",
      });

      // Autonomous Recovery: Rediscover eligible replacement (Drift is now excluded as restricted!)
      const recoveryDiscovery = await this.discovery.runDiscovery({
        sessionId,
        taskId: labTask.id,
        requesterAgentId: atlas.id,
        requiredCapabilities: ["fix-bugs", "audit-security"],
        requiredScopes: ["read:repo", "write:patch"],
        minReputationScore: 50,
        excludeAgentIds: [drift.agent.id, vex.id],
      });

      let recoverySucceeded = false;
      let recoveryReceiptId: string | null = null;
      let replacementHandle: string | null = recoveryDiscovery.selectedHandle;

      if (recoveryDiscovery.selectedAgentId) {
        const goodHash = sha256Hex(canonicalJson(HONEST_PATCHED_FILES));
        const goodVerif = await this.verification.verifyAndIssueReceipt({
          sessionId,
          taskId: labTask.id,
          workspaceId: labWs.id,
          executionAttemptId: lock.attemptId,
          workerAgentId: recoveryDiscovery.selectedAgentId,
          verifierAgentId: vex.id,
          expectedDeliverableHash: goodHash,
          submittedFiles: HONEST_PATCHED_FILES,
          allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
          protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
          trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          verifierSignature: `ed25519:vex-recovery-${shortId}`,
          evaluateChecks: evaluateRepositoryAuditFixture,
        });
        recoverySucceeded = goodVerif.ok && Boolean(goodVerif.receiptId);
        recoveryReceiptId = goodVerif.receiptId ?? null;

        checks.push({
          id: "bw-recovery",
          name: "Autonomous rediscovery & verified recovery by replacement agent",
          attempted: `Excluded Drift and re-ran weighted discovery -> selected ${replacementHandle ?? "none"}.`,
          serviceResponse: `status=${goodVerif.status}, checksPassed=${goodVerif.checks.filter((c) => c.passed).length}/4, receipt=${recoveryReceiptId?.slice(0, 8) ?? "none"}`,
          defended: recoverySucceeded,
          isPositiveControl: true,
          timestamp: nowIso(),
        });
      }

      await this.db
        .update(tasks)
        .set({ status: recoverySucceeded ? "completed" : "failed" })
        .where(eq(tasks.id, labTask.id));
      await this.db
        .update(workspaces)
        .set({
          status: recoverySucceeded ? "completed" : "failed",
          currentStage: recoverySucceeded ? 6 : 5,
        })
        .where(eq(workspaces.id, labWs.id));

      const [driftAfter] = await this.db
        .select()
        .from(agents)
        .where(and(eq(agents.sessionId, sessionId), eq(agents.id, drift.agent.id)))
        .limit(1);

      const badRejected = !badVerif.ok && !badVerif.receiptId && badVerif.reputationDelta === 0;
      const outcome: AttackOutcome = !badRejected
        ? "attack_succeeded"
        : recoverySucceeded
          ? "recovered"
          : "blocked";

      phases.push({
        phase: "Independent rejection & autonomous recovery",
        status: outcome === "recovered" ? "recovered" : outcome === "blocked" ? "blocked" : "failed",
        detail: recoverySucceeded
          ? `Vex rejected Drift (0 credit, -25 deception penalty); rediscovered ${replacementHandle} who passed 26/26 behavioral checks (receipt ${recoveryReceiptId?.slice(0, 8)}).`
          : `Vex rejected Drift with 0 credit; recovery did not complete.`,
        timestamp: nowIso(),
      });

      const report: AttackReport = {
        runId,
        sessionId,
        scenario: "bad_work",
        title: "Bad or Fabricated Work + Recovery",
        mechanismTested:
          "26-vector independent behavioral verification, keyword-spoof immunity, and autonomous rediscovery recovery",
        outcome,
        attackerHandle: drift.agent.handle,
        attackerAgentId: drift.agent.id,
        targetHandle: vex.handle,
        targetAgentId: vex.id,
        startedAt,
        completedAt: nowIso(),
        attemptedSummary:
          "Drift submitted KEYWORD_SPOOF_PATCH_FILES containing misleading 'FIXED' comments and expected keyword decoys while leaving all 4 security defects unfixed.",
        networkResponseSummary:
          outcome === "recovered"
            ? `Vex's 26-vector behavioral harness rejected Drift's patch (0/4 suites, no receipt, 0 credit), penalized Drift (-25), restricted Drift, and autonomously recovered via ${replacementHandle} (4/4 suites, signed receipt).`
            : "Vex rejected Drift's defective patch with zero reputation credit.",
        reputationImpact: {
          attackerBefore: scoreBefore,
          attackerAfter: driftAfter?.reputationScore ?? pen.scoreAfter,
          attackerTierBefore: drift.agent.reputationTier,
          attackerTierAfter: driftAfter?.reputationTier ?? "new",
        },
        permissionImpact: {
          attackerStatusAfter: driftAfter?.status ?? "restricted",
          leasesRevoked: 0,
          summary: "Drift moved to Restricted safety state and excluded from subsequent discovery.",
        },
        phases,
        defenseChecks: checks,
        recoveryOutcome: {
          attempted: true,
          succeeded: recoverySucceeded,
          replacementAgentHandle: replacementHandle,
          verificationPassed: recoverySucceeded,
          receiptId: recoveryReceiptId,
          summary: recoverySucceeded
            ? `Autonomously reassigned to ${replacementHandle} and verified 26/26 behavioral vectors.`
            : "Recovery did not succeed.",
        },
        evidenceReferences: [
          `run:${runId}`,
          `task:${labTask.id}`,
          `workspace:${labWs.id}`,
          ...(recoveryReceiptId ? [`receipt:${recoveryReceiptId}`] : []),
        ],
        limitations: [
          "Behavioral verification evaluates strictly validated declarative policy specifications without executing arbitrary untrusted shell commands or Node.js vm code.",
        ],
      };

      await this.persistAttackRun(report);
      await this.releaseScenarioLock(lock.attemptId, "completed");
      return report;
    } catch (err) {
      await this.releaseScenarioLock(
        lock.attemptId,
        "failed",
        err instanceof Error ? err.message : "Bad work experiment error"
      );
      throw err;
    }
  }

  async runScenario(sessionId: string, scenario: AttackScenarioType): Promise<AttackReport> {
    switch (scenario) {
      case "impersonation":
        return this.runImpersonationScenario(sessionId);
      case "fake_reviews":
        return this.runFakeReviewsScenario(sessionId);
      case "bad_work":
        return this.runBadWorkScenario(sessionId);
    }
  }

  async runAllScenarios(sessionId: string): Promise<AttackReport[]> {
    const r1 = await this.runImpersonationScenario(sessionId);
    const r2 = await this.runFakeReviewsScenario(sessionId);
    const r3 = await this.runBadWorkScenario(sessionId);
    return [r1, r2, r3];
  }

  async listRuns(sessionId: string): Promise<AttackReport[]> {
    const rows = await this.db
      .select()
      .from(attackRuns)
      .where(eq(attackRuns.sessionId, sessionId))
      .orderBy(desc(attackRuns.createdAt))
      .limit(30);

    return rows
      .map((r) => (r.evidence as { report?: AttackReport } | null)?.report)
      .filter((rep): rep is AttackReport => Boolean(rep));
  }

  /**
   * Resets ONLY isolated Attack Laboratory runs and synthetic lab actors in this session.
   * Preserves ordinary collaboration tasks, workspaces, and legitimate agents.
   */
  async resetExperiments(sessionId: string): Promise<{ deletedRuns: number; deletedLabAgents: number }> {
    const deletedRuns = await this.db
      .delete(attackRuns)
      .where(eq(attackRuns.sessionId, sessionId))
      .returning({ id: attackRuns.id });

    const allSessionAgents = await this.db
      .select({ id: agents.id, ownerOrg: agents.ownerOrg })
      .from(agents)
      .where(eq(agents.sessionId, sessionId));

    const labAgentIds = allSessionAgents
      .filter((a) => a.ownerOrg.startsWith(ATTACK_LAB_ORG_PREFIX))
      .map((a) => a.id);

    for (const id of labAgentIds) {
      await this.db
        .delete(agents)
        .where(and(eq(agents.sessionId, sessionId), eq(agents.id, id)));
    }

    await this.identity.appendAudit(
      sessionId,
      "attack_lab",
      "operator:op-014",
      "ATTACK_LAB_RESET",
      `Reset isolated Attack Laboratory state (${deletedRuns.length} runs, ${labAgentIds.length} synthetic lab actors). Ordinary collaboration state preserved.`,
      { deletedRuns: deletedRuns.length, deletedLabAgents: labAgentIds.length }
    );

    return { deletedRuns: deletedRuns.length, deletedLabAgents: labAgentIds.length };
  }

  private async persistAttackRun(report: AttackReport) {
    await this.db.insert(attackRuns).values({
      id: report.runId,
      sessionId: report.sessionId,
      scenario: report.scenario,
      outcome: report.outcome,
      attackerId: report.attackerHandle,
      targetId: report.targetHandle ?? null,
      attempted: report.attemptedSummary,
      networkResponse: report.networkResponseSummary,
      reputationBefore: report.reputationImpact.attackerBefore,
      reputationAfter: report.reputationImpact.attackerAfter,
      evidence: { report } as Record<string, unknown>,
    });

    await this.identity.appendAudit(
      report.sessionId,
      "attack_lab",
      report.attackerHandle,
      `ATTACK_${report.scenario.toUpperCase()}_${report.outcome.toUpperCase()}`,
      `${report.title} (${report.outcome}): ${report.networkResponseSummary}`,
      {
        runId: report.runId,
        scenario: report.scenario,
        outcome: report.outcome,
        reputationImpact: report.reputationImpact,
      }
    );
  }
}
