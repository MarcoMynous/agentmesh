import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  agents,
  and,
  createDatabaseClient,
  eq,
  isDatabaseConfigured,
  permissionLeases,
  permissionRequests,
  tasks,
} from "../packages/database/src/index.js";
import { IdentityService, canonicalJson, sha256Hex } from "../packages/identity/src/index.js";
import {
  computeWeightedReputation,
  TrustService,
} from "../packages/trust/src/index.js";
import {
  classifyActionPolicy,
  PolicyService,
} from "../packages/policy/src/index.js";
import {
  CollaborationOrchestrator,
  evaluateRepositoryAuditFixture,
  HONEST_PATCHED_FILES,
  REPOSITORY_AUDIT_MANIFEST,
  seedControlledDemoNetwork,
  TRUSTED_TEST_MANIFEST_HASH,
  VerificationService,
} from "../packages/verification/src/index.js";

const dbEnabled = isDatabaseConfigured(process.env);

describe("Phase 3 — Deterministic Weighted Reputation & Policy Classification Unit Tests", () => {
  it("computes cold-start, tier thresholds, endorsement cap, and penalties accurately", () => {
    // Cold start
    const cold = computeWeightedReputation({
      uniqueAcceptedTasks: 0,
      failedVerifications: 0,
      independentVerifierCount: 0,
      acceptedEndorsements: [],
      totalPenaltyPoints: 0,
    });
    expect(cold.score).toBe(12);
    expect(cold.earnedTier).toBe("new");

    // 2 accepted tasks: score >= 60, but < 3 unique tasks -> still "new"
    const twoTasks = computeWeightedReputation({
      uniqueAcceptedTasks: 2,
      failedVerifications: 0,
      independentVerifierCount: 1,
      acceptedEndorsements: [],
      totalPenaltyPoints: 0,
    });
    expect(twoTasks.score).toBeGreaterThanOrEqual(60);
    expect(twoTasks.earnedTier).toBe("new");

    // 3 accepted tasks -> "established"
    const threeTasks = computeWeightedReputation({
      uniqueAcceptedTasks: 3,
      failedVerifications: 0,
      independentVerifierCount: 1,
      acceptedEndorsements: [],
      totalPenaltyPoints: 0,
    });
    expect(threeTasks.score).toBeGreaterThanOrEqual(60);
    expect(threeTasks.earnedTier).toBe("established");

    // 5 accepted tasks + independent verifier + valid endorsements -> "verified"
    const fiveTasks = computeWeightedReputation({
      uniqueAcceptedTasks: 5,
      failedVerifications: 0,
      independentVerifierCount: 1,
      acceptedEndorsements: [{ rating: 5 }, { rating: 5 }],
      totalPenaltyPoints: 0,
    });
    expect(fiveTasks.score).toBeGreaterThanOrEqual(85);
    expect(fiveTasks.earnedTier).toBe("verified");
    // Endorsement contribution E is strictly capped at 100 (10 pts max)
    expect(fiveTasks.E).toBe(100);

    // Penalty reduces score cleanly and never underflows below 0
    const penalized = computeWeightedReputation({
      uniqueAcceptedTasks: 3,
      failedVerifications: 1,
      independentVerifierCount: 1,
      acceptedEndorsements: [],
      totalPenaltyPoints: 30,
    });
    expect(penalized.score).toBeLessThan(threeTasks.score);
    expect(penalized.score).toBeGreaterThanOrEqual(0);
  });

  it("classifies actions into allowed_auto, requires_approval, and restricted (deny-by-default)", () => {
    expect(classifyActionPolicy("read:repo")).toBe("allowed_auto");
    expect(classifyActionPolicy("discover:agents")).toBe("allowed_auto");
    expect(classifyActionPolicy("write:patch")).toBe("requires_approval");
    expect(classifyActionPolicy("exec:shell")).toBe("restricted");
    expect(classifyActionPolicy("net:egress")).toBe("restricted");
    expect(classifyActionPolicy("modify:reputation")).toBe("restricted");
    expect(classifyActionPolicy("unknown:arbitrary")).toBe("restricted");
  });
});

describe("Phase 3 — Live Neon End-to-End Reputation, Endorsements, JIT Leases & Emergency Controls", () => {
  it.skipIf(!dbEnabled)(
    "executes full Phase 3 verification gate: approval flow, denial flow, endorsements, penalties, and emergency stop fencing",
    async () => {
      const db = createDatabaseClient();
      const identity = new IdentityService(db);
      const trust = new TrustService(db);
      const policy = new PolicyService(db);
      const orchestrator = new CollaborationOrchestrator(db);
      const verifierSvc = new VerificationService(db);

      const s1 = await identity.createSession();
      const s2 = await identity.createSession();
      const s1Id = s1.id;
      const s2Id = s2.id;

      await seedControlledDemoNetwork(db, s1Id);
      const s1Agents = await db.select().from(agents).where(eq(agents.sessionId, s1Id));
      const nova = s1Agents.find((a) => a.handle === "@nova")!;
      const vex = s1Agents.find((a) => a.handle === "@vex")!;
      const forge = s1Agents.find((a) => a.handle === "@forge")!;

      // ================================================================
      // FLOW A: Human Approval Gate -> Approve -> Execute -> Auto-Revoke
      // ================================================================
      const [taskA] = await db
        .insert(tasks)
        .values({
          sessionId: s1Id,
          title: "Phase 3 Approved JIT Lease Mission",
          description: "Repository audit requiring operator JIT lease approval.",
          createdBy: "operator:op-014",
          requiredCapabilities: ["fix-bugs", "audit-security"],
          minReputationTier: "established",
          status: "open",
        })
        .returning();

      const paused = await orchestrator.runThreeAgentMission({
        sessionId: s1Id,
        taskId: taskA.id,
        requestedMode: "deterministic_fixture",
        requireHumanApproval: true,
      });

      expect(paused.ok).toBe(true);
      expect(paused.status).toBe("awaiting_approval");
      expect(paused.workspaceId).toBeTruthy();
      expect(paused.permissionRequestId).toBeTruthy();

      // Unauthorized continuation BEFORE approval must be BLOCKED!
      const blockedBeforeApproval = await orchestrator.continueAfterApproval({
        sessionId: s1Id,
        workspaceId: paused.workspaceId!,
        executionGeneration: paused.executionGeneration,
      });
      expect(blockedBeforeApproval.ok).toBe(false);
      expect(blockedBeforeApproval.status).toBe("blocked");

      // Cross-session approval attempt from s2 must be REJECTED!
      const crossApprove = await policy.decidePermissionRequest({
        sessionId: s2Id,
        requestId: paused.permissionRequestId!,
        decision: "approve",
        operatorId: "attacker:s2",
      });
      expect(crossApprove.ok).toBe(false);
      expect(crossApprove.status).toBe("not_found");

      // Authorized approval in s1 succeeds and issues active JIT lease
      const approved = await policy.decidePermissionRequest({
        sessionId: s1Id,
        requestId: paused.permissionRequestId!,
        decision: "approve",
        operatorId: "operator:op-014",
      });
      expect(approved.ok).toBe(true);
      expect(approved.status).toBe("granted");
      expect(approved.lease?.status).toBe("active");

      // Duplicate approval attempt must be REJECTED!
      const dupApprove = await policy.decidePermissionRequest({
        sessionId: s1Id,
        requestId: paused.permissionRequestId!,
        decision: "approve",
        operatorId: "operator:op-014",
      });
      expect(dupApprove.ok).toBe(false);
      expect(dupApprove.status).toBe("already_decided");

      // Out-of-scope action check against the active lease must be DENIED!
      const outOfScope = await policy.authorizeAction({
        sessionId: s1Id,
        agentId: nova.id,
        workspaceId: paused.workspaceId!,
        action: "write:patch",
        resourceScope: "etc/passwd",
        executionGeneration: paused.executionGeneration,
      });
      expect(outOfScope.allowed).toBe(false);
      expect(outOfScope.reasonCode).toBe("DENIED_OUT_OF_SCOPE");

      // Now authorized continuation succeeds, updates weighted reputation, and auto-revokes lease!
      const completed = await orchestrator.continueAfterApproval({
        sessionId: s1Id,
        workspaceId: paused.workspaceId!,
        executionGeneration: paused.executionGeneration,
      });
      expect(completed.ok).toBe(true);
      expect(completed.status).toBe("completed");
      expect(completed.verification?.receiptId).toBeTruthy();

      // Confirm temporary JIT lease was automatically revoked on task completion
      const [leaseAfter] = await db
        .select()
        .from(permissionLeases)
        .where(eq(permissionLeases.id, approved.lease!.id))
        .limit(1);
      expect(leaseAfter.status).toBe("revoked");

      // ================================================================
      // ENDORSEMENTS & PENALTIES
      // ================================================================
      const receiptId = completed.verification!.receiptId!;

      // 1. Valid independent receipt-backed endorsement -> ACCEPTED
      const validEndorse = await trust.submitEndorsement({
        sessionId: s1Id,
        receiptId,
        reviewerAgentId: vex.id,
        targetAgentId: nova.id,
        rating: 5,
        comment: "Clean 26/26 behavioral verification.",
      });
      expect(validEndorse.accepted).toBe(true);

      // 2. Duplicate endorsement on same receipt -> REJECTED
      const dupEndorse = await trust.submitEndorsement({
        sessionId: s1Id,
        receiptId,
        reviewerAgentId: vex.id,
        targetAgentId: nova.id,
        rating: 5,
      });
      expect(dupEndorse.accepted).toBe(false);

      // 3. Self-endorsement -> REJECTED
      const selfEndorse = await trust.submitEndorsement({
        sessionId: s1Id,
        receiptId,
        reviewerAgentId: nova.id,
        targetAgentId: nova.id,
        rating: 5,
      });
      expect(selfEndorse.accepted).toBe(false);

      // 4. Unsupported endorsement (no receipt) -> REJECTED
      const unsupportedEndorse = await trust.submitEndorsement({
        sessionId: s1Id,
        receiptId: null,
        reviewerAgentId: forge.id,
        targetAgentId: nova.id,
        rating: 5,
      });
      expect(unsupportedEndorse.accepted).toBe(false);

      // 5. Same-owner endorsement -> REJECTED
      const [sameOwnerPeer] = await db
        .insert(agents)
        .values({
          sessionId: s1Id,
          handle: "@nova-sibling",
          displayName: "Nova Sibling",
          ownerOrg: nova.ownerOrg,
          role: "Engineering",
          status: "active",
        })
        .returning();
      const sameOwnerEndorse = await trust.submitEndorsement({
        sessionId: s1Id,
        receiptId,
        reviewerAgentId: sameOwnerPeer.id,
        targetAgentId: nova.id,
        rating: 5,
      });
      expect(sameOwnerEndorse.accepted).toBe(false);

      // 6. Impersonation victim protection -> score unchanged
      const victimRes = await trust.applyPenalty({
        sessionId: s1Id,
        agentId: nova.id,
        category: "identity_abuse",
        reason: "Attacker attempted to spoof Nova",
        idempotencyKey: `victim:${randomUUID()}`,
        actorId: "system",
        isImpersonationVictim: true,
      });
      expect(victimRes.applied).toBe(false);

      // 7. Attributable penalty + idempotency on Forge
      const penKey = `pen:${randomUUID()}`;
      const pen1 = await trust.applyPenalty({
        sessionId: s1Id,
        agentId: forge.id,
        category: "rejected_deliverable",
        reason: "Independently rejected deliverable",
        idempotencyKey: penKey,
        actorId: vex.id,
      });
      expect(pen1.applied).toBe(true);
      expect(pen1.scoreAfter).toBeLessThan(pen1.scoreBefore);

      const pen2 = await trust.applyPenalty({
        sessionId: s1Id,
        agentId: forge.id,
        category: "rejected_deliverable",
        reason: "Independently rejected deliverable",
        idempotencyKey: penKey,
        actorId: vex.id,
      });
      expect(pen2.applied).toBe(false);
      expect(pen2.duplicate).toBe(true);

      // 8. Restricted safety state preserves historical score
      const restrictedRes = await trust.setAgentRestriction({
        sessionId: s1Id,
        agentId: forge.id,
        restricted: true,
        operatorId: "operator:op-014",
        reason: "Governance review hold",
      });
      expect(restrictedRes.status).toBe("restricted");
      expect(restrictedRes.historicalScorePreserved).toBe(pen1.scoreAfter);

      // ================================================================
      // FLOW B: Denied Permission Request + Expired Approval
      // ================================================================
      const [taskB] = await db
        .insert(tasks)
        .values({
          sessionId: s1Id,
          title: "Phase 3 Denied Permission Mission",
          description: "Operator denies temporary write lease.",
          createdBy: "operator:op-014",
          requiredCapabilities: ["fix-bugs", "audit-security"],
          minReputationTier: "established",
          status: "open",
        })
        .returning();

      const pausedB = await orchestrator.runThreeAgentMission({
        sessionId: s1Id,
        taskId: taskB.id,
        requestedMode: "deterministic_fixture",
        requireHumanApproval: true,
      });
      expect(pausedB.status).toBe("awaiting_approval");

      const deniedB = await policy.decidePermissionRequest({
        sessionId: s1Id,
        requestId: pausedB.permissionRequestId!,
        decision: "deny",
        operatorId: "operator:op-014",
        reason: "Insufficient justification for patch window.",
      });
      expect(deniedB.ok).toBe(true);
      expect(deniedB.status).toBe("denied");

      // Protected operation cannot proceed after denial
      const afterDeny = await orchestrator.continueAfterApproval({
        sessionId: s1Id,
        workspaceId: pausedB.workspaceId!,
        executionGeneration: pausedB.executionGeneration,
      });
      expect(afterDeny.ok).toBe(false);
      expect(afterDeny.status).toBe("blocked");

      // Expired approval request rejection
      const [expiredReqRow] = await db
        .insert(permissionRequests)
        .values({
          sessionId: s1Id,
          taskId: taskB.id,
          workspaceId: pausedB.workspaceId!,
          agentId: nova.id,
          action: "write:patch",
          resourceScope: "fixtures/repository-audit",
          scopes: ["write:patch"],
          reason: "Expired request test",
          ttlSeconds: 60,
          status: "pending",
          expiresAt: new Date(Date.now() - 10_000),
        })
        .returning();
      const expDecision = await policy.decidePermissionRequest({
        sessionId: s1Id,
        requestId: expiredReqRow.id,
        decision: "approve",
        operatorId: "operator:op-014",
      });
      expect(expDecision.ok).toBe(false);
      expect(expDecision.status).toBe("expired");

      // ================================================================
      // FLOW C: Emergency Stop (Session & Stale Generation Fencing) + Resume
      // ================================================================
      const staleGen = pausedB.executionGeneration ?? 0;
      const stopRes = await policy.emergencyStopSession(
        s1Id,
        "operator:op-014",
        "Emergency stop test"
      );
      expect(stopRes.ok).toBe(true);
      expect(stopRes.stopGeneration).toBe(staleGen + 1);

      // Late/stale receipt from pre-stop generation MUST be rejected with 0 reputation credit!
      const deliverableHash = sha256Hex(canonicalJson(HONEST_PATCHED_FILES));
      const staleReceiptAttempt = await verifierSvc.verifyAndIssueReceipt({
        sessionId: s1Id,
        taskId: taskB.id,
        workspaceId: pausedB.workspaceId!,
        executionAttemptId: randomUUID(),
        workerAgentId: nova.id,
        verifierAgentId: vex.id,
        expectedDeliverableHash: deliverableHash,
        submittedFiles: HONEST_PATCHED_FILES,
        allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
        protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
        trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
        submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
        verifierSignature: "ed25519:stale-sig",
        executionGeneration: staleGen,
        evaluateChecks: evaluateRepositoryAuditFixture,
      });
      expect(staleReceiptAttempt.ok).toBe(false);
      expect(staleReceiptAttempt.status).toBe("rejected");
      expect(staleReceiptAttempt.reputationDelta).toBe(0);

      // Explicit authorized resumption clears emergencyStop while keeping stopGeneration incremented
      const resumeRes = await policy.resumeSession(
        s1Id,
        "operator:op-014",
        "Authorized post-incident resume"
      );
      expect(resumeRes.ok).toBe(true);
      expect(resumeRes.emergencyStop).toBe(false);
      expect(resumeRes.stopGeneration).toBe(staleGen + 1);

      // Even AFTER resume, a stale pre-stop executionGeneration is STILL rejected!
      const stillStale = await verifierSvc.verifyAndIssueReceipt({
        sessionId: s1Id,
        taskId: taskB.id,
        workspaceId: pausedB.workspaceId!,
        executionAttemptId: randomUUID(),
        workerAgentId: nova.id,
        verifierAgentId: vex.id,
        expectedDeliverableHash: deliverableHash,
        submittedFiles: HONEST_PATCHED_FILES,
        allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
        protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
        trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
        submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
        verifierSignature: "ed25519:stale-sig-after-resume",
        executionGeneration: staleGen,
        evaluateChecks: evaluateRepositoryAuditFixture,
      });
      expect(stillStale.ok).toBe(false);
      expect(stillStale.status).toBe("rejected");

      // Individual agent stop (Scope 1)
      const agentStop = await policy.stopAgent(
        s1Id,
        nova.id,
        "operator:op-014",
        "Individual agent stop verification"
      );
      expect(agentStop.ok).toBe(true);
      const [novaAfter] = await db
        .select()
        .from(agents)
        .where(and(eq(agents.sessionId, s1Id), eq(agents.id, nova.id)))
        .limit(1);
      expect(novaAfter.status).toBe("stopped");
    },
    180_000
  );
});
