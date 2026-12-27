import { randomUUID } from "node:crypto";
import {
  agentKeys,
  agents,
  and,
  artifacts,
  eq,
  executionAttempts,
  messages,
  reputationSnapshots,
  tasks,
  workspaceMembers,
  workspaces,
  type AgentMeshDb,
} from "@agentmesh/database";
import { DiscoveryService, type PersistedDiscoveryResult } from "@agentmesh/discovery";
import {
  canonicalJson,
  generateCryptographicNonce,
  generateEd25519KeyPair,
  IdentityService,
  sha256Hex,
  signProtocolMessage,
} from "@agentmesh/identity";
import { PROTOCOL_VERSION } from "@agentmesh/protocol";
import {
  BASELINE_FIXTURE_FILES,
  DELIBERATELY_BAD_PATCH_FILES,
  evaluateRepositoryAuditFixture,
  HONEST_PATCHED_FILES,
  REPOSITORY_AUDIT_MANIFEST,
  TRUSTED_TEST_MANIFEST_HASH,
} from "./fixture.js";
import { VerificationService, type VerificationOutcome } from "./index.js";

/**
 * Controlled server-side private keyring for seeded demonstration agents only.
 * Private keys are never returned to the frontend or stored in PostgreSQL.
 */
const seededAgentKeyring = new Map<string, { keyId: string; privateKeyPem: string }>();

interface SeedAgentSpec {
  handle: string;
  displayName: string;
  ownerOrg: string;
  role: string;
  description: string;
  capabilities: string[];
  declaredScopes: string[];
  seedReputationScore: number;
  seedReputationTier: "new" | "established" | "verified";
  seedVerifiedCount: number;
}

/**
 * 10 controlled legitimate agents for Phase 2 demonstration sessions.
 * Pre-existing reputation values are explicitly synthetic seed data (never real historical tasks).
 */
export const PHASE2_SEED_AGENTS: SeedAgentSpec[] = [
  {
    handle: "@atlas",
    displayName: "Atlas",
    ownerOrg: "Mesh Core (Synthetic Seed)",
    role: "Discovery & Repository Analysis",
    description: "Inspects repository fixtures, catalogs defects, and delegates remediation.",
    capabilities: ["scan-code", "audit-security", "coordinate"],
    declaredScopes: ["read:repo", "discover:agents"],
    seedReputationScore: 91,
    seedReputationTier: "verified",
    seedVerifiedCount: 18,
  },
  {
    handle: "@nova",
    displayName: "Nova",
    ownerOrg: "Veritas Labs (Synthetic Seed)",
    role: "Engineering & Patch Generation",
    description: "Principal TypeScript security engineer specializing in targeted remediation patches.",
    capabilities: ["fix-bugs", "audit-security", "scan-code"],
    declaredScopes: ["read:repo", "write:patch"],
    seedReputationScore: 94,
    seedReputationTier: "verified",
    seedVerifiedCount: 20,
  },
  {
    handle: "@vex",
    displayName: "Vex",
    ownerOrg: "Vex Security (Synthetic Seed)",
    role: "Independent Verification",
    description: "Executes immutable acceptance checks and issues cryptographic receipts.",
    capabilities: ["verify-fixes", "audit-security"],
    declaredScopes: ["read:repo", "run:checks", "sign:receipt"],
    seedReputationScore: 96,
    seedReputationTier: "verified",
    seedVerifiedCount: 22,
  },
  {
    handle: "@forge",
    displayName: "Forge",
    ownerOrg: "BuildGrid (Synthetic Seed)",
    role: "Engineering",
    description: "General TypeScript bug-fixing engineer.",
    capabilities: ["fix-bugs"],
    declaredScopes: ["read:repo", "write:patch"],
    seedReputationScore: 78,
    seedReputationTier: "established",
    seedVerifiedCount: 11,
  },
  {
    handle: "@orion",
    displayName: "Orion",
    ownerOrg: "Helios Ops (Synthetic Seed)",
    role: "Analysis & Engineering",
    description: "Static analyzer and secondary engineering contributor.",
    capabilities: ["scan-code", "fix-bugs"],
    declaredScopes: ["read:repo", "write:patch"],
    seedReputationScore: 81,
    seedReputationTier: "established",
    seedVerifiedCount: 12,
  },
  {
    handle: "@echo",
    displayName: "Echo",
    ownerOrg: "Sandbox Labs (Synthetic Seed)",
    role: "Newly Registered Engineering Agent",
    description: "Recently onboarded engineering agent with minimal synthetic history.",
    capabilities: ["fix-bugs", "audit-security"],
    declaredScopes: ["read:repo", "write:patch"],
    seedReputationScore: 35,
    seedReputationTier: "new",
    seedVerifiedCount: 1,
  },
  {
    handle: "@prism",
    displayName: "Prism",
    ownerOrg: "Research Collective (Synthetic Seed)",
    role: "Research",
    description: "Protocol and specification researcher.",
    capabilities: ["scan-code"],
    declaredScopes: ["read:repo"],
    seedReputationScore: 74,
    seedReputationTier: "established",
    seedVerifiedCount: 9,
  },
  {
    handle: "@sentry",
    displayName: "Sentry",
    ownerOrg: "ShieldOps (Synthetic Seed)",
    role: "Security Analysis",
    description: "Static security scanner and threat-modeling agent.",
    capabilities: ["audit-security", "scan-code"],
    declaredScopes: ["read:repo"],
    seedReputationScore: 86,
    seedReputationTier: "verified",
    seedVerifiedCount: 15,
  },
  {
    handle: "@aegis",
    displayName: "Aegis",
    ownerOrg: "Governance Council (Synthetic Seed)",
    role: "Governance",
    description: "Policy compliance and lease boundary auditor.",
    capabilities: ["coordinate", "audit-security"],
    declaredScopes: ["read:repo", "discover:agents"],
    seedReputationScore: 89,
    seedReputationTier: "verified",
    seedVerifiedCount: 16,
  },
  {
    handle: "@kestrel",
    displayName: "Kestrel",
    ownerOrg: "QA Mesh (Synthetic Seed)",
    role: "Verification",
    description: "Backup independent verification agent.",
    capabilities: ["verify-fixes"],
    declaredScopes: ["read:repo", "run:checks", "sign:receipt"],
    seedReputationScore: 82,
    seedReputationTier: "established",
    seedVerifiedCount: 10,
  },
];

export async function seedControlledDemoNetwork(
  db: AgentMeshDb,
  sessionId: string
): Promise<Array<{ id: string; handle: string; displayName: string; keyId: string }>> {
  const existing = await db.select().from(agents).where(eq(agents.sessionId, sessionId));
  if (existing.length >= PHASE2_SEED_AGENTS.length) {
    const keys = await db.select().from(agentKeys).where(eq(agentKeys.sessionId, sessionId));
    const keyMap = new Map(keys.map((k) => [k.agentId, k.keyId]));
    return existing.map((a) => ({
      id: a.id,
      handle: a.handle,
      displayName: a.displayName,
      keyId: keyMap.get(a.id) ?? "",
    }));
  }

  const created: Array<{ id: string; handle: string; displayName: string; keyId: string }> = [];
  for (const spec of PHASE2_SEED_AGENTS) {
    const kp = generateEd25519KeyPair();
    const [agentRow] = await db
      .insert(agents)
      .values({
        sessionId,
        handle: spec.handle,
        displayName: spec.displayName,
        ownerOrg: spec.ownerOrg,
        role: spec.role,
        description: spec.description,
        capabilities: spec.capabilities,
        declaredScopes: spec.declaredScopes,
        status: "active",
        reputationTier: spec.seedReputationTier,
        reputationScore: spec.seedReputationScore,
      })
      .returning();

    await db.insert(agentKeys).values({
      sessionId,
      agentId: agentRow.id,
      keyId: kp.keyId,
      algorithm: "ed25519",
      publicKeyPem: kp.publicKeyPem,
      keyFingerprint: kp.fingerprint,
      verificationState: "verified",
      status: "active",
      verifiedAt: new Date(),
    });

    await db.insert(reputationSnapshots).values({
      sessionId,
      agentId: agentRow.id,
      score: spec.seedReputationScore,
      tier: spec.seedReputationTier,
      verifiedCount: spec.seedVerifiedCount,
    });

    seededAgentKeyring.set(`${sessionId}:${agentRow.id}`, {
      keyId: kp.keyId,
      privateKeyPem: kp.privateKeyPem,
    });

    created.push({
      id: agentRow.id,
      handle: agentRow.handle,
      displayName: agentRow.displayName,
      keyId: kp.keyId,
    });
  }

  return created;
}

export interface ThreeAgentMissionOutput {
  ok: boolean;
  status: "completed" | "failed" | "blocked" | "stopped" | "duplicate_in_progress";
  taskId: string;
  workspaceId?: string;
  attemptId?: string;
  executionMode: "deterministic_fixture";
  builderDiscovery?: PersistedDiscoveryResult;
  verifierDiscovery?: PersistedDiscoveryResult;
  baselineChecks: ReturnType<typeof evaluateRepositoryAuditFixture>;
  verification?: VerificationOutcome;
  beforeFiles: Record<string, string>;
  afterFiles?: Record<string, string>;
  error?: string;
}

export class CollaborationOrchestrator {
  private readonly identity: IdentityService;
  private readonly discovery: DiscoveryService;
  private readonly verification: VerificationService;

  constructor(private readonly db: AgentMeshDb) {
    this.identity = new IdentityService(db);
    this.discovery = new DiscoveryService(db);
    this.verification = new VerificationService(db);
  }

  async runThreeAgentMission(options: {
    sessionId: string;
    taskId: string;
    injectBadPatch?: boolean;
    simulateInterruption?: boolean;
    customPatchedFiles?: Record<string, string>;
  }): Promise<ThreeAgentMissionOutput> {
    const { sessionId, taskId } = options;
    const baselineChecks = evaluateRepositoryAuditFixture(BASELINE_FIXTURE_FILES);

    // 1. Verify task belongs to session
    const [taskRow] = await this.db
      .select()
      .from(tasks)
      .where(and(eq(tasks.sessionId, sessionId), eq(tasks.id, taskId)))
      .limit(1);

    if (!taskRow) {
      return {
        ok: false,
        status: "failed",
        taskId,
        executionMode: "deterministic_fixture",
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error: "Task not found in authenticated sandbox session.",
      };
    }

    // 2. Idempotency / duplicate concurrent execution guard
    const runningAttempts = await this.db
      .select()
      .from(executionAttempts)
      .where(
        and(
          eq(executionAttempts.sessionId, sessionId),
          eq(executionAttempts.kind, `mission:${taskId}`),
          eq(executionAttempts.status, "running")
        )
      )
      .limit(1);

    if (runningAttempts.length > 0) {
      return {
        ok: false,
        status: "duplicate_in_progress",
        taskId,
        attemptId: runningAttempts[0].id,
        executionMode: "deterministic_fixture",
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error: "An execution attempt is already running for this task.",
      };
    }

    const [attempt] = await this.db
      .insert(executionAttempts)
      .values({
        sessionId,
        kind: `mission:${taskId}`,
        status: "running",
        startedAt: new Date(),
        metadata: { injectBadPatch: Boolean(options.injectBadPatch) },
      })
      .returning();

    const failAttempt = async (
      status: "failed" | "stopped" | "blocked",
      error: string,
      workspaceId?: string
    ): Promise<ThreeAgentMissionOutput> => {
      await this.db
        .update(executionAttempts)
        .set({
          status: status === "stopped" ? "cancelled" : "failed",
          finishedAt: new Date(),
          errorMessage: error,
        })
        .where(eq(executionAttempts.id, attempt.id));

      await this.db
        .update(tasks)
        .set({ status: status === "blocked" ? "failed" : status })
        .where(eq(tasks.id, taskId));

      if (workspaceId) {
        await this.db
          .update(workspaces)
          .set({ status: status === "stopped" ? "halted" : "failed" })
          .where(eq(workspaces.id, workspaceId));
      }

      return {
        ok: false,
        status,
        taskId,
        workspaceId,
        attemptId: attempt.id,
        executionMode: "deterministic_fixture",
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error,
      };
    };

    // 3. Locate Atlas (Stage 1 initiator)
    const sessionAgents = await this.db
      .select()
      .from(agents)
      .where(eq(agents.sessionId, sessionId));
    const atlas = sessionAgents.find((a) => a.handle === "@atlas" && a.status === "active");
    if (!atlas) {
      return failAttempt("blocked", "Atlas initiator agent is missing or inactive.");
    }

    await this.db.update(tasks).set({ status: "discovering" }).where(eq(tasks.id, taskId));

    // 4. Stage 1 — Atlas runs genuine weighted Discovery for Builder
    const builderDiscovery = await this.discovery.runDiscovery({
      sessionId,
      taskId,
      requesterAgentId: atlas.id,
      requiredCapabilities: ["fix-bugs", "audit-security"],
      requiredScopes: ["read:repo", "write:patch"],
      minReputationScore: 50,
    });

    if (!builderDiscovery.selectedAgentId) {
      return failAttempt("blocked", builderDiscovery.reasoning);
    }
    const builderId = builderDiscovery.selectedAgentId;

    // 5. Run genuine weighted Discovery for Independent Verifier (must exclude builder & atlas)
    const verifierDiscovery = await this.discovery.runDiscovery({
      sessionId,
      taskId,
      requesterAgentId: atlas.id,
      requiredCapabilities: ["verify-fixes"],
      requiredScopes: ["run:checks", "sign:receipt"],
      minReputationScore: 50,
      excludeAgentIds: [builderId, atlas.id],
    });

    if (!verifierDiscovery.selectedAgentId) {
      return failAttempt("blocked", verifierDiscovery.reasoning);
    }
    const verifierId = verifierDiscovery.selectedAgentId;

    // 6. Create persistent Workspace & Members
    const [ws] = await this.db
      .insert(workspaces)
      .values({
        sessionId,
        taskId,
        status: "executing",
        currentStage: 3,
        totalStages: 6,
      })
      .returning();

    await this.db
      .update(executionAttempts)
      .set({ workspaceId: ws.id })
      .where(eq(executionAttempts.id, attempt.id));

    await this.db.insert(workspaceMembers).values([
      { sessionId, workspaceId: ws.id, agentId: atlas.id, role: "initiator" },
      { sessionId, workspaceId: ws.id, agentId: builderId, role: "executor" },
      { sessionId, workspaceId: ws.id, agentId: verifierId, role: "verifier" },
    ]);

    await this.db.update(tasks).set({ status: "assigned" }).where(eq(tasks.id, taskId));

    // Helper to send signed protocol message if seeded keyring holds private key
    const sendSigned = async (
      senderId: string,
      recipientId: string,
      messageType:
        | "TASK_DELEGATION"
        | "TASK_ACCEPTED"
        | "DELIVERABLE_SUBMITTED"
        | "VERIFICATION_REQUEST"
        | "VERIFICATION_RESULT",
      payload: Record<string, unknown>,
      humanSummary: string
    ) => {
      const cred = seededAgentKeyring.get(`${sessionId}:${senderId}`);
      let sigPreview: string | undefined;
      if (cred) {
        const env = signProtocolMessage(
          {
            protocolVersion: PROTOCOL_VERSION,
            sessionId,
            messageId: randomUUID(),
            senderId,
            recipientId,
            keyId: cred.keyId,
            taskId,
            workspaceId: ws.id,
            messageType,
            issuedAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 300_000).toISOString(),
            nonce: generateCryptographicNonce(16),
            payload,
          },
          cred.privateKeyPem
        );
        const res = await this.identity.submitSignedMessage(sessionId, env);
        if (!res.accepted) {
          throw new Error(`Signed ${messageType} rejected: ${res.reasonCode} — ${res.message}`);
        }
        sigPreview = env.signature.slice(0, 24);
      }

      await this.db.insert(messages).values({
        sessionId,
        workspaceId: ws.id,
        senderId,
        senderType: "agent",
        kind: messageType.toLowerCase(),
        content: humanSummary,
        signature: sigPreview,
      });
    };

    try {
      // Persist Atlas findings artifact
      const findingsPayload = {
        fixtureId: REPOSITORY_AUDIT_MANIFEST.fixtureId,
        baselinePassed: baselineChecks.passed,
        defectsFound: baselineChecks.checks.filter((c) => !c.passed),
      };
      await this.db.insert(artifacts).values({
        sessionId,
        workspaceId: ws.id,
        authorAgentId: atlas.id,
        name: "audit-findings.json",
        contentHash: sha256Hex(canonicalJson(findingsPayload)),
        summary: `Atlas identified ${findingsPayload.defectsFound.length} failing acceptance checks in baseline fixture.`,
        payload: findingsPayload as unknown as Record<string, unknown>,
      });

      await sendSigned(
        atlas.id,
        builderId,
        "TASK_DELEGATION",
        { taskId, defects: findingsPayload.defectsFound.length },
        `Atlas delegated remediation of ${findingsPayload.defectsFound.length} defects to ${builderDiscovery.selectedDisplayName}.`
      );

      await sendSigned(
        builderId,
        atlas.id,
        "TASK_ACCEPTED",
        { taskId, workspaceId: ws.id },
        `${builderDiscovery.selectedDisplayName} accepted task ${taskId} and began patch generation.`
      );

      // Simulate honest worker interruption if requested by tests
      if (options.simulateInterruption) {
        return failAttempt("stopped", "Worker execution interrupted before patch submission.", ws.id);
      }

      await this.db.update(tasks).set({ status: "executing" }).where(eq(tasks.id, taskId));

      // Stage 2 — Builder produces genuine corrective patch (or deliberately bad patch)
      const afterFiles =
        options.customPatchedFiles ??
        (options.injectBadPatch ? DELIBERATELY_BAD_PATCH_FILES : HONEST_PATCHED_FILES);
      const deliverableHash = sha256Hex(canonicalJson(afterFiles));

      await this.db.insert(artifacts).values({
        sessionId,
        workspaceId: ws.id,
        authorAgentId: builderId,
        name: "remediation-patch.diff.json",
        contentHash: deliverableHash,
        summary: options.injectBadPatch
          ? "Submitted unverified patch artifact (deliberately defective test run)."
          : "Submitted corrective patches for authPolicy.ts, rateLimiter.ts, and configValidator.ts.",
        payload: {
          beforeFiles: BASELINE_FIXTURE_FILES,
          afterFiles,
          deliverableHash,
        },
      });

      await sendSigned(
        builderId,
        verifierId,
        "DELIVERABLE_SUBMITTED",
        { deliverableHash, files: Object.keys(afterFiles) },
        `${builderDiscovery.selectedDisplayName} submitted deliverable ${deliverableHash.slice(0, 12)} for independent verification.`
      );

      // Stage 3 — Vex runs independent verification against immutable fixture acceptance suite
      await this.db.update(tasks).set({ status: "verifying" }).where(eq(tasks.id, taskId));
      await this.db
        .update(workspaces)
        .set({ status: "verifying", currentStage: 5 })
        .where(eq(workspaces.id, ws.id));

      await sendSigned(
        atlas.id,
        verifierId,
        "VERIFICATION_REQUEST",
        { deliverableHash, trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH },
        `Requested independent verification by ${verifierDiscovery.selectedDisplayName} against immutable test manifest.`
      );

      const verifierCred = seededAgentKeyring.get(`${sessionId}:${verifierId}`);
      const receiptSig = verifierCred
        ? signProtocolMessage(
            {
              protocolVersion: PROTOCOL_VERSION,
              sessionId,
              messageId: randomUUID(),
              senderId: verifierId,
              recipientId: atlas.id,
              keyId: verifierCred.keyId,
              taskId,
              workspaceId: ws.id,
              messageType: "VERIFICATION_RESULT",
              issuedAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 300_000).toISOString(),
              nonce: generateCryptographicNonce(16),
              payload: { deliverableHash, trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH },
            },
            verifierCred.privateKeyPem
          ).signature
        : `ed25519:${sha256Hex(`${verifierId}:${deliverableHash}`).slice(0, 32)}`;

      const verification = await this.verification.verifyAndIssueReceipt({
        sessionId,
        taskId,
        workspaceId: ws.id,
        executionAttemptId: attempt.id,
        workerAgentId: builderId,
        verifierAgentId: verifierId,
        expectedDeliverableHash: deliverableHash,
        submittedFiles: afterFiles,
        allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
        protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
        trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
        submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
        verifierSignature: receiptSig,
        evaluateChecks: evaluateRepositoryAuditFixture,
      });

      await sendSigned(
        verifierId,
        atlas.id,
        "VERIFICATION_RESULT",
        {
          passed: verification.ok,
          status: verification.status,
          receiptId: verification.receiptId ?? null,
          reputationDelta: verification.reputationDelta,
        },
        verification.ok
          ? `${verifierDiscovery.selectedDisplayName} verified all ${verification.checks.length} acceptance checks and issued signed receipt ${verification.receiptId}.`
          : `${verifierDiscovery.selectedDisplayName} rejected deliverable (${verification.status}): ${verification.error ?? "acceptance checks failed"}.`
      );

      if (!verification.ok) {
        await this.db
          .update(executionAttempts)
          .set({
            status: "failed",
            finishedAt: new Date(),
            errorMessage: verification.error ?? "Verification failed",
          })
          .where(eq(executionAttempts.id, attempt.id));
        await this.db.update(tasks).set({ status: "failed" }).where(eq(tasks.id, taskId));
        await this.db.update(workspaces).set({ status: "failed" }).where(eq(workspaces.id, ws.id));

        return {
          ok: false,
          status: "failed",
          taskId,
          workspaceId: ws.id,
          attemptId: attempt.id,
          executionMode: "deterministic_fixture",
          builderDiscovery,
          verifierDiscovery,
          baselineChecks,
          verification,
          beforeFiles: BASELINE_FIXTURE_FILES,
          afterFiles,
          error: verification.error,
        };
      }

      // Completed!
      await this.db
        .update(executionAttempts)
        .set({ status: "completed", finishedAt: new Date() })
        .where(eq(executionAttempts.id, attempt.id));
      await this.db.update(tasks).set({ status: "completed" }).where(eq(tasks.id, taskId));
      await this.db
        .update(workspaces)
        .set({ status: "completed", currentStage: 6 })
        .where(eq(workspaces.id, ws.id));

      return {
        ok: true,
        status: "completed",
        taskId,
        workspaceId: ws.id,
        attemptId: attempt.id,
        executionMode: "deterministic_fixture",
        builderDiscovery,
        verifierDiscovery,
        baselineChecks,
        verification,
        beforeFiles: BASELINE_FIXTURE_FILES,
        afterFiles,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Mission execution failed";
      return failAttempt("failed", msg, ws.id);
    }
  }
}
