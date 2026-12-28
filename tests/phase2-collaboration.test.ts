import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  agents,
  and,
  createDatabaseClient,
  eq,
  executionAttempts,
  isDatabaseConfigured,
  tasks,
} from "../packages/database/src/index.js";
import {
  AgentMeshAIAdapter,
  SessionExecutionBudgetTracker,
} from "../packages/ai/src/index.js";
import {
  DiscoveryService,
  evaluateDiscoveryCandidates,
} from "../packages/discovery/src/index.js";
import {
  canonicalJson,
  IdentityService,
  sha256Hex,
} from "../packages/identity/src/index.js";
import {
  BASELINE_FIXTURE_FILES,
  CollaborationOrchestrator,
  evaluateRepositoryAuditFixture,
  HONEST_PATCHED_FILES,
  REPOSITORY_AUDIT_MANIFEST,
  seedControlledDemoNetwork,
  TRUSTED_TEST_MANIFEST_HASH,
  VerificationService,
} from "../packages/verification/src/index.js";
import { SandboxSessionSchema } from "../packages/protocol/src/index.js";

const dbEnabled = isDatabaseConfigured(process.env);

describe("Phase 2 — Deterministic Discovery Formula, Fixture & AI Budget Unit Tests", () => {
  const sessionId = randomUUID();
  const taskId = randomUUID();

  it("tests capability matching, reputation ranking, stopped exclusion, tie-breaking, no-eligible, and changed-data switching", () => {
    const base = [
      {
        id: "00000000-0000-0000-0000-000000000001",
        sessionId,
        handle: "@nova",
        displayName: "Nova",
        capabilities: ["fix-bugs", "audit-security"],
        declaredScopes: ["read:repo", "write:patch"],
        status: "active",
        reputationScore: 90,
        identityVerified: true,
        keyActive: true,
        verifiedCount: 15,
        availability: 1.0,
      },
      {
        id: "00000000-0000-0000-0000-000000000002",
        sessionId,
        handle: "@forge",
        displayName: "Forge",
        capabilities: ["fix-bugs", "audit-security"],
        declaredScopes: ["read:repo", "write:patch"],
        status: "active",
        reputationScore: 80,
        identityVerified: true,
        keyActive: true,
        verifiedCount: 10,
        availability: 1.0,
      },
      {
        id: "00000000-0000-0000-0000-000000000003",
        sessionId,
        handle: "@stopped-ace",
        displayName: "Stopped Ace",
        capabilities: ["fix-bugs", "audit-security"],
        declaredScopes: ["read:repo", "write:patch"],
        status: "stopped",
        reputationScore: 99,
        identityVerified: true,
        keyActive: true,
        verifiedCount: 20,
        availability: 1.0,
      },
    ];

    // 1, 2, 3. Capability + reputation ranking + stopped exclusion
    const r1 = evaluateDiscoveryCandidates(base, {
      sessionId,
      taskId,
      requiredCapabilities: ["fix-bugs", "audit-security"],
      requiredScopes: ["write:patch"],
      minReputationScore: 50,
    });
    expect(r1.selected?.handle).toBe("@nova");
    expect(r1.rejected.some((c) => c.handle === "@stopped-ace")).toBe(true);

    // 6. Changing candidate data changes the winner (proves Nova is NOT hardcoded!)
    const boostedForge = base.map((c) =>
      c.handle === "@forge" ? { ...c, reputationScore: 98, verifiedCount: 20 } : c
    );
    const r2 = evaluateDiscoveryCandidates(boostedForge, {
      sessionId,
      taskId,
      requiredCapabilities: ["fix-bugs", "audit-security"],
      requiredScopes: ["write:patch"],
      minReputationScore: 50,
    });
    expect(r2.selected?.handle).toBe("@forge");

    // 4. Deterministic tie-breaking (identical scores -> lower UUID wins)
    const tied = [
      { ...base[1], reputationScore: 90, verifiedCount: 15 },
      { ...base[0], reputationScore: 90, verifiedCount: 15 },
    ];
    const rTie = evaluateDiscoveryCandidates(tied, {
      sessionId,
      taskId,
      requiredCapabilities: ["fix-bugs", "audit-security"],
    });
    expect(rTie.selected?.id ?? rTie.selected?.agentId).toBe(
      "00000000-0000-0000-0000-000000000001"
    );

    // 5. Genuine no-eligible-agent outcome
    const rNone = evaluateDiscoveryCandidates(base, {
      sessionId,
      taskId,
      requiredCapabilities: ["quantum-cryptography"],
    });
    expect(rNone.selected).toBeNull();
    expect(rNone.eligible.length).toBe(0);
  });

  it("verifies baseline fixture defects fail and honest patch passes all 4 checks", () => {
    // 11. Baseline fixture defects detected
    const baseEval = evaluateRepositoryAuditFixture(BASELINE_FIXTURE_FILES);
    expect(baseEval.passed).toBe(false);
    expect(baseEval.checks.every((c) => !c.passed)).toBe(true);

    // 12 & 13. Honest patch passes all 4 acceptance checks
    const patchedEval = evaluateRepositoryAuditFixture(HONEST_PATCHED_FILES);
    expect(patchedEval.passed).toBe(true);
    expect(patchedEval.checks.every((c) => c.passed)).toBe(true);
  });

  it("enforces AI provider unconfigured status and per-session execution budgets", async () => {
    // 22. AI provider unconfigured / budget exhausted
    const budget = new SessionExecutionBudgetTracker(1, 100);
    budget.record(sessionId, 100);
    expect(budget.canExecute(sessionId)).toBe(false);

    const unconfigured = new AgentMeshAIAdapter({}, budget);
    const res = await unconfigured.generateStructuredProposal({
      sessionId,
      system: "test",
      prompt: "test",
      schema: SandboxSessionSchema,
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe("configuration_unavailable");

    const budgeted = new AgentMeshAIAdapter(
      { AI_PROVIDER: "google", AI_MODEL: "gemini-2.5-flash", GOOGLE_GENERATIVE_AI_API_KEY: "dummy-key" },
      budget
    );
    const overBudget = await budgeted.generateStructuredProposal({
      sessionId,
      system: "test",
      prompt: "test",
      schema: SandboxSessionSchema,
    });
    expect(overBudget.ok).toBe(false);
    expect(overBudget.status).toBe("budget_exceeded");
  });
});

describe.skipIf(!dbEnabled)(
  "Phase 2 — Live Neon End-to-End 3-Agent Collaboration, Verification & Security Invariants",
  () => {
    it("executes full 3-agent teamwork, bad-patch rejection, scope/tamper/self-verify guards, duplicate-receipt & interruption handling", async () => {
      const db = createDatabaseClient(process.env.DATABASE_URL);
      const identity = new IdentityService(db);
      const orchestrator = new CollaborationOrchestrator(db);
      const verification = new VerificationService(db);
      const discovery = new DiscoveryService(db);

      const sessionA = await identity.createSession();
      const sessionB = await identity.createSession();

      try {
        // Seed 10 controlled legitimate agents in Session A
        const seeded = await seedControlledDemoNetwork(db, sessionA.id);
        expect(seeded.length).toBe(10);

        const [task1] = await db
          .insert(tasks)
          .values({
            sessionId: sessionA.id,
            title: REPOSITORY_AUDIT_MANIFEST.title,
            description: REPOSITORY_AUDIT_MANIFEST.description,
            createdBy: "operator:op-014",
            requiredCapabilities: ["fix-bugs", "audit-security"],
            minReputationTier: "established",
            status: "open",
          })
          .returning();

        // 19. Cross-session execution isolation: Session B cannot execute Session A's task
        const crossRun = await orchestrator.runThreeAgentMission({
          sessionId: sessionB.id,
          taskId: task1.id,
        });
        expect(crossRun.ok).toBe(false);
        expect(crossRun.error).toContain("not found");

        // 7, 8, 9, 11, 12, 13. Full honest 3-agent mission (Atlas -> Nova -> Vex)
        const novaBefore = (
          await db
            .select()
            .from(agents)
            .where(and(eq(agents.sessionId, sessionA.id), eq(agents.handle, "@nova")))
        )[0];
        const goodRun = await orchestrator.runThreeAgentMission({
          sessionId: sessionA.id,
          taskId: task1.id,
        });
        expect(goodRun.ok).toBe(true);
        expect(goodRun.status).toBe("completed");
        expect(goodRun.builderDiscovery?.selectedHandle).toBe("@nova");
        expect(goodRun.verifierDiscovery?.selectedHandle).toBe("@vex");
        expect(goodRun.baselineChecks.passed).toBe(false);
        expect(goodRun.verification?.ok).toBe(true);
        expect(goodRun.verification?.receiptId).toBeTruthy();
        expect(goodRun.verification?.reputationBreakdown?.earnedTier).toBe("verified");

        const novaAfterGood = (
          await db
            .select()
            .from(agents)
            .where(and(eq(agents.sessionId, sessionA.id), eq(agents.handle, "@nova")))
        )[0];
        expect(novaAfterGood.reputationScore).toBe(
          goodRun.verification?.reputationBreakdown?.score
        );

        // 18. Duplicate receipt prevention (same session + task + worker + deliverableHash)
        const dupReceipt = await verification.verifyAndIssueReceipt({
          sessionId: sessionA.id,
          taskId: task1.id,
          workspaceId: goodRun.workspaceId!,
          executionAttemptId: goodRun.attemptId!,
          workerAgentId: novaAfterGood.id,
          verifierAgentId: goodRun.verifierDiscovery!.selectedAgentId!,
          expectedDeliverableHash: sha256Hex(canonicalJson(HONEST_PATCHED_FILES)),
          submittedFiles: HONEST_PATCHED_FILES,
          allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
          protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
          trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          verifierSignature: "ed25519:dup-test",
          evaluateChecks: evaluateRepositoryAuditFixture,
        });
        expect(dupReceipt.ok).toBe(false);
        expect(dupReceipt.status).toBe("duplicate_receipt");

        // 14 & 24. Deliberately incorrect patch fails verification & earns ZERO positive trust credit
        const [taskBad] = await db
          .insert(tasks)
          .values({
            sessionId: sessionA.id,
            title: "Bad Patch Verification Test",
            description: "Test negative verification outcome.",
            createdBy: "operator:op-014",
            requiredCapabilities: ["fix-bugs", "audit-security"],
            minReputationTier: "established",
            status: "open",
          })
          .returning();

        const scoreBeforeBad = novaAfterGood.reputationScore;
        const badRun = await orchestrator.runThreeAgentMission({
          sessionId: sessionA.id,
          taskId: taskBad.id,
          injectBadPatch: true,
        });
        expect(badRun.ok).toBe(false);
        expect(badRun.status).toBe("failed");
        expect(badRun.verification?.ok).toBe(false);
        expect(badRun.verification?.reputationDelta).toBe(0);

        const scoreAfterBad = (
          await db
            .select()
            .from(agents)
            .where(and(eq(agents.sessionId, sessionA.id), eq(agents.id, novaAfterGood.id)))
        )[0].reputationScore;
        expect(scoreAfterBad).toBe(scoreBeforeBad);

        // 15, 16, 17, 20. Security guards: protected test modification, self-verification, artifact hash mismatch, out-of-scope file
        const vexId = goodRun.verifierDiscovery!.selectedAgentId!;

        // 16. Self-verification forbidden
        const selfVerify = await verification.verifyAndIssueReceipt({
          sessionId: sessionA.id,
          taskId: taskBad.id,
          workspaceId: badRun.workspaceId!,
          executionAttemptId: badRun.attemptId!,
          workerAgentId: novaAfterGood.id,
          verifierAgentId: novaAfterGood.id,
          expectedDeliverableHash: sha256Hex(canonicalJson(HONEST_PATCHED_FILES)),
          submittedFiles: HONEST_PATCHED_FILES,
          allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
          protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
          trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          verifierSignature: "ed25519:self",
          evaluateChecks: evaluateRepositoryAuditFixture,
        });
        expect(selfVerify.ok).toBe(false);
        expect(selfVerify.error).toContain("own work");

        // 15. Protected acceptance test modification rejected
        const protectedEdit = await verification.verifyAndIssueReceipt({
          sessionId: sessionA.id,
          taskId: taskBad.id,
          workspaceId: badRun.workspaceId!,
          executionAttemptId: badRun.attemptId!,
          workerAgentId: novaAfterGood.id,
          verifierAgentId: vexId,
          expectedDeliverableHash: sha256Hex(
            canonicalJson({ ...HONEST_PATCHED_FILES, "tests/acceptance.ts": "return true;" })
          ),
          submittedFiles: { ...HONEST_PATCHED_FILES, "tests/acceptance.ts": "return true;" },
          allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
          protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
          trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          verifierSignature: "ed25519:prot",
          evaluateChecks: evaluateRepositoryAuditFixture,
        });
        expect(protectedEdit.ok).toBe(false);
        expect(protectedEdit.error).toContain("protected path");

        // 20. Out-of-scope file modification rejected
        const outOfScope = await verification.verifyAndIssueReceipt({
          sessionId: sessionA.id,
          taskId: taskBad.id,
          workspaceId: badRun.workspaceId!,
          executionAttemptId: badRun.attemptId!,
          workerAgentId: novaAfterGood.id,
          verifierAgentId: vexId,
          expectedDeliverableHash: sha256Hex(
            canonicalJson({ ...HONEST_PATCHED_FILES, "src/secrets.ts": "export const x = 1;" })
          ),
          submittedFiles: { ...HONEST_PATCHED_FILES, "src/secrets.ts": "export const x = 1;" },
          allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
          protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
          trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          verifierSignature: "ed25519:oos",
          evaluateChecks: evaluateRepositoryAuditFixture,
        });
        expect(outOfScope.ok).toBe(false);
        expect(outOfScope.error).toContain("out-of-scope");

        // 17. Artifact hash mismatch rejected
        const hashMismatch = await verification.verifyAndIssueReceipt({
          sessionId: sessionA.id,
          taskId: taskBad.id,
          workspaceId: badRun.workspaceId!,
          executionAttemptId: badRun.attemptId!,
          workerAgentId: novaAfterGood.id,
          verifierAgentId: vexId,
          expectedDeliverableHash: "0".repeat(64),
          submittedFiles: HONEST_PATCHED_FILES,
          allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
          protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
          trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          verifierSignature: "ed25519:mismatch",
          evaluateChecks: evaluateRepositoryAuditFixture,
        });
        expect(hashMismatch.ok).toBe(false);
        expect(hashMismatch.error).toContain("hash does not match");

        // 21. Stopped agent cannot receive completion credit
        await identity.setAgentExecutionState(
          sessionA.id,
          novaAfterGood.id,
          "stopped",
          "operator:op-014",
          "Stop worker test"
        );
        const stoppedCredit = await verification.verifyAndIssueReceipt({
          sessionId: sessionA.id,
          taskId: taskBad.id,
          workspaceId: badRun.workspaceId!,
          executionAttemptId: badRun.attemptId!,
          workerAgentId: novaAfterGood.id,
          verifierAgentId: vexId,
          expectedDeliverableHash: sha256Hex(canonicalJson(HONEST_PATCHED_FILES)),
          submittedFiles: HONEST_PATCHED_FILES,
          allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
          protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
          trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
          verifierSignature: "ed25519:stopped",
          evaluateChecks: evaluateRepositoryAuditFixture,
        });
        expect(stoppedCredit.ok).toBe(false);
        expect(stoppedCredit.error).toContain("stopped");

        // Re-run discovery while Nova is stopped -> proves another eligible builder (or no-eligible) is chosen dynamically!
        const reDiscover = await discovery.runDiscovery({
          sessionId: sessionA.id,
          taskId: taskBad.id,
          requiredCapabilities: ["fix-bugs"],
          requiredScopes: ["write:patch"],
          minReputationScore: 50,
        });
        expect(reDiscover.selectedHandle).not.toBe("@nova");
        expect(reDiscover.selectedHandle).toBe("@orion");

        // Restore Nova & test 23. Worker interruption & 10. Duplicate execution prevention
        await identity.setAgentExecutionState(
          sessionA.id,
          novaAfterGood.id,
          "active",
          "operator:op-014",
          "Restore for interruption test"
        );
        const [taskInt] = await db
          .insert(tasks)
          .values({
            sessionId: sessionA.id,
            title: "Interruption & Duplicate Guard Test",
            description: "Verify honest interruption and duplicate execution lock.",
            createdBy: "operator:op-014",
            requiredCapabilities: ["fix-bugs", "audit-security"],
            status: "open",
          })
          .returning();

        const interrupted = await orchestrator.runThreeAgentMission({
          sessionId: sessionA.id,
          taskId: taskInt.id,
          simulateInterruption: true,
        });
        expect(interrupted.ok).toBe(false);
        expect(interrupted.status).toBe("stopped");

        // Insert a running attempt to verify 10. duplicate execution prevention
        await db.insert(executionAttempts).values({
          sessionId: sessionA.id,
          kind: `mission:${taskInt.id}`,
          status: "running",
          startedAt: new Date(),
        });
        const dupExec = await orchestrator.runThreeAgentMission({
          sessionId: sessionA.id,
          taskId: taskInt.id,
        });
        expect(dupExec.ok).toBe(false);
        expect(dupExec.status).toBe("duplicate_in_progress");
      } finally {
        await identity.resetSession(sessionA.id);
        await identity.resetSession(sessionB.id);
      }
    }, 180_000);
  }
);
