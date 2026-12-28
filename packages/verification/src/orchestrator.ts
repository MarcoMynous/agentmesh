import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AgentMeshAIAdapter } from "@agentmesh/ai";
import {
  agentKeys,
  agents,
  and,
  artifacts,
  desc,
  eq,
  executionAttempts,
  messages,
  reputationSnapshots,
  sandboxSessions,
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
import { PolicyService } from "@agentmesh/policy";
import { PROTOCOL_VERSION } from "@agentmesh/protocol";
import {
  BASELINE_FIXTURE_FILES,
  DELIBERATELY_BAD_PATCH_FILES,
  evaluateRepositoryAuditFixture,
  HONEST_PATCHED_FILES,
  renderRepositoryAuditFiles,
  REPOSITORY_AUDIT_MANIFEST,
  RepositoryAuditPolicySpecSchema,
  TRUSTED_TEST_MANIFEST_HASH,
} from "./fixture.js";
import { VerificationService, type VerificationOutcome } from "./index.js";

/**
 * Controlled server-side private keyring for seeded demonstration agents only.
 * Private keys are never returned to the frontend or stored in PostgreSQL.
 */
const seededAgentKeyring = new Map<string, { keyId: string; privateKeyPem: string }>();

export const STALE_EXECUTION_TIMEOUT_MS = 120_000;

const AtlasFindingsSchema = z.object({
  summary: z.string().min(10).max(500),
  defects: z.array(
    z.object({
      file: z.enum(["src/authPolicy.ts", "src/rateLimiter.ts", "src/configValidator.ts"]),
      issue: z.string().min(5).max(300),
      severity: z.enum(["high", "critical", "medium"]),
    })
  ).min(1).max(10),
  recommendedCapabilities: z.array(z.string()).min(1).max(5),
});

const EngineeringPatchProposalSchema = z.object({
  rationale: z.string().min(10).max(500),
  policySpec: RepositoryAuditPolicySpecSchema,
});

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

export interface AIExecutionTelemetry {
  provider: string | null;
  model: string | null;
  calls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ThreeAgentMissionOutput {
  ok: boolean;
  status:
    | "completed"
    | "awaiting_approval"
    | "failed"
    | "blocked"
    | "stopped"
    | "duplicate_in_progress";
  taskId: string;
  workspaceId?: string;
  attemptId?: string;
  permissionRequestId?: string;
  executionGeneration?: number;
  executionMode: "live_ai" | "deterministic_fixture";
  aiTelemetry?: AIExecutionTelemetry;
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
  private readonly policy: PolicyService;
  private readonly aiAdapter: AgentMeshAIAdapter;

  constructor(
    private readonly db: AgentMeshDb,
    aiAdapter: AgentMeshAIAdapter = new AgentMeshAIAdapter()
  ) {
    this.identity = new IdentityService(db);
    this.discovery = new DiscoveryService(db);
    this.verification = new VerificationService(db);
    this.policy = new PolicyService(db);
    this.aiAdapter = aiAdapter;
  }

  /**
   * Sweeps stale `running` execution attempts older than `staleMs` so crashed or orphaned
   * workers never permanently block a task.
   */
  async sweepStaleAttempts(
    sessionId: string,
    taskId: string,
    staleMs: number = STALE_EXECUTION_TIMEOUT_MS
  ): Promise<number> {
    const running = await this.db
      .select()
      .from(executionAttempts)
      .where(
        and(
          eq(executionAttempts.sessionId, sessionId),
          eq(executionAttempts.kind, `mission:${taskId}`),
          eq(executionAttempts.status, "running")
        )
      );

    const cutoff = Date.now() - staleMs;
    let swept = 0;
    for (const row of running) {
      const started = row.startedAt ? new Date(row.startedAt).getTime() : new Date(row.createdAt).getTime();
      if (started < cutoff) {
        await this.db
          .update(executionAttempts)
          .set({
            status: "timed_out",
            finishedAt: new Date(),
            errorMessage: `Marked stale after exceeding ${staleMs}ms without completion.`,
          })
          .where(eq(executionAttempts.id, row.id));
        swept++;
      }
    }
    return swept;
  }

  async runThreeAgentMission(options: {
    sessionId: string;
    taskId: string;
    requestedMode?: "auto" | "live_ai" | "deterministic_fixture";
    requireHumanApproval?: boolean;
    injectBadPatch?: boolean;
    simulateInterruption?: boolean;
    customPatchedFiles?: Record<string, string>;
    signal?: AbortSignal;
    attemptId?: string;
    staleThresholdMs?: number;
  }): Promise<ThreeAgentMissionOutput> {
    const { sessionId, taskId } = options;
    const baselineChecks = evaluateRepositoryAuditFixture(BASELINE_FIXTURE_FILES);
    const aiStatus = this.aiAdapter.getStatus();
    const requestedMode = options.requestedMode ?? "auto";

    // Enforce session-wide emergency stop at the very start of orchestration
    const [sessionRow] = await this.db
      .select()
      .from(sandboxSessions)
      .where(eq(sandboxSessions.id, sessionId))
      .limit(1);

    if (!sessionRow || sessionRow.status !== "active") {
      return {
        ok: false,
        status: "blocked",
        taskId,
        executionMode: "deterministic_fixture",
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error: "Sandbox session is missing or inactive.",
      };
    }

    if (sessionRow.emergencyStop) {
      return {
        ok: false,
        status: "stopped",
        taskId,
        executionGeneration: sessionRow.stopGeneration,
        executionMode: "deterministic_fixture",
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error: "Session-wide emergency stop is active; new task delegations are blocked.",
      };
    }

    const executionGeneration = sessionRow.stopGeneration;

    if (requestedMode === "live_ai" && !aiStatus.available) {
      return {
        ok: false,
        status: "blocked",
        taskId,
        executionMode: "deterministic_fixture",
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error: aiStatus.reason ?? "Live AI execution requested, but no AI provider credentials are configured.",
      };
    }

    const executionMode: "live_ai" | "deterministic_fixture" =
      requestedMode === "deterministic_fixture"
        ? "deterministic_fixture"
        : aiStatus.available
          ? "live_ai"
          : "deterministic_fixture";

    const aiTelemetry: AIExecutionTelemetry = {
      provider: executionMode === "live_ai" ? aiStatus.provider : null,
      model: executionMode === "live_ai" ? aiStatus.model : null,
      calls: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };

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
        executionMode,
        aiTelemetry,
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error: "Task not found in authenticated sandbox session.",
      };
    }

    // 2. Sweep stale attempts, then enforce duplicate concurrent execution guard
    await this.sweepStaleAttempts(sessionId, taskId, options.staleThresholdMs ?? STALE_EXECUTION_TIMEOUT_MS);

    let attempt: typeof executionAttempts.$inferSelect;
    if (options.attemptId) {
      const [existingAttempt] = await this.db
        .select()
        .from(executionAttempts)
        .where(
          and(
            eq(executionAttempts.sessionId, sessionId),
            eq(executionAttempts.id, options.attemptId)
          )
        )
        .limit(1);
      if (!existingAttempt) {
        return {
          ok: false,
          status: "failed",
          taskId,
          executionMode,
          aiTelemetry,
          baselineChecks,
          beforeFiles: BASELINE_FIXTURE_FILES,
          error: "Provided execution attempt not found in session.",
        };
      }
      attempt = existingAttempt;
    } else {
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
          executionMode,
          aiTelemetry,
          baselineChecks,
          beforeFiles: BASELINE_FIXTURE_FILES,
          error: "An execution attempt is already running for this task.",
        };
      }

      const [inserted] = await this.db
        .insert(executionAttempts)
        .values({
          sessionId,
          kind: `mission:${taskId}`,
          status: "running",
          startedAt: new Date(),
          metadata: {
            executionMode,
            aiProvider: aiTelemetry.provider,
            aiModel: aiTelemetry.model,
            injectBadPatch: Boolean(options.injectBadPatch),
          },
        })
        .returning();
      attempt = inserted;
    }

    const isCancelled = (): boolean => Boolean(options.signal?.aborted);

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
          metadata: {
            executionMode,
            aiTelemetry,
            injectBadPatch: Boolean(options.injectBadPatch),
          },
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
        executionMode,
        aiTelemetry,
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error,
      };
    };

    if (isCancelled()) {
      return failAttempt("stopped", "Execution attempt cancelled before start.");
    }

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

    const sendSigned = async (
      senderId: string,
      recipientId: string,
      messageType:
        | "TASK_DELEGATION"
        | "TASK_ACCEPTED"
        | "PERMISSION_REQUEST"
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
      // Stage 1B — Atlas generates structured findings (live AI when enabled, else deterministic)
      let atlasSummary = `Atlas identified ${baselineChecks.checks.filter((c) => !c.passed).length} failing behavioral acceptance suites in baseline fixture.`;
      let atlasStructuredFindings: Record<string, unknown> = {
        fixtureId: REPOSITORY_AUDIT_MANIFEST.fixtureId,
        executionMode,
        baselinePassed: baselineChecks.passed,
        defectsFound: baselineChecks.checks.filter((c) => !c.passed),
      };

      if (executionMode === "live_ai") {
        const atlasProposal = await this.aiAdapter.generateStructuredProposal({
          sessionId,
          system:
            "You are Atlas, an autonomous security analysis agent on AgentMesh. Inspect the provided TypeScript policy fixture and failing acceptance checks, and return concise structured findings.",
          prompt: `Baseline fixture files:\n${JSON.stringify(BASELINE_FIXTURE_FILES, null, 2)}\n\nBaseline behavioral checks:\n${JSON.stringify(baselineChecks.checks, null, 2)}`,
          schema: AtlasFindingsSchema,
          signal: options.signal,
        });

        if (!atlasProposal.ok || !atlasProposal.data) {
          return failAttempt(
            atlasProposal.status === "cancelled" ? "stopped" : "failed",
            `Atlas live AI proposal failed (${atlasProposal.status}): ${atlasProposal.error ?? "unknown error"}`,
            ws.id
          );
        }

        aiTelemetry.calls += 1;
        aiTelemetry.promptTokens += atlasProposal.usage?.promptTokens ?? 0;
        aiTelemetry.completionTokens += atlasProposal.usage?.completionTokens ?? 0;
        aiTelemetry.totalTokens += atlasProposal.usage?.totalTokens ?? 0;
        atlasSummary = `[Live AI · ${aiTelemetry.provider}/${aiTelemetry.model}] ${atlasProposal.data.summary}`;
        atlasStructuredFindings = {
          ...atlasStructuredFindings,
          aiProposal: atlasProposal.data,
          usage: atlasProposal.usage,
        };
      }

      await this.db.insert(artifacts).values({
        sessionId,
        workspaceId: ws.id,
        authorAgentId: atlas.id,
        name: "audit-findings.json",
        contentHash: sha256Hex(canonicalJson(atlasStructuredFindings)),
        summary: atlasSummary,
        payload: atlasStructuredFindings,
      });

      await sendSigned(
        atlas.id,
        builderId,
        "TASK_DELEGATION",
        { taskId, executionMode, defects: baselineChecks.checks.filter((c) => !c.passed).length },
        `Atlas delegated remediation (${executionMode}) to ${builderDiscovery.selectedDisplayName}.`
      );

      await sendSigned(
        builderId,
        atlas.id,
        "TASK_ACCEPTED",
        { taskId, workspaceId: ws.id, executionMode },
        `${builderDiscovery.selectedDisplayName} accepted task ${taskId} and began patch generation.`
      );

      if (options.simulateInterruption || isCancelled()) {
        return failAttempt("stopped", "Worker execution interrupted before patch submission.", ws.id);
      }

      // Phase 3 Human Approval Gate: Request temporary JIT lease and pause until operator decides
      if (options.requireHumanApproval) {
        const permReq = await this.policy.requestPermissionLease({
          sessionId,
          taskId,
          workspaceId: ws.id,
          agentId: builderId,
          action: "write:patch",
          resourceScope: "fixtures/repository-audit",
          scopes: ["write:patch"],
          reason: `Apply validated security remediation patch across authPolicy.ts, rateLimiter.ts, and configValidator.ts.`,
          ttlSeconds: 900,
          approvalWindowSeconds: 900,
        });

        await sendSigned(
          builderId,
          atlas.id,
          "PERMISSION_REQUEST",
          {
            requestId: permReq.request.id,
            action: "write:patch",
            resourceScope: "fixtures/repository-audit",
            ttlSeconds: 900,
          },
          `${builderDiscovery.selectedDisplayName} requested temporary JIT write:patch lease on fixtures/repository-audit (awaiting operator approval).`
        );

        await this.db
          .update(tasks)
          .set({ status: "awaiting_approval" })
          .where(eq(tasks.id, taskId));
        await this.db
          .update(workspaces)
          .set({ status: "needs_approval", currentStage: 4 })
          .where(eq(workspaces.id, ws.id));
        await this.db
          .update(executionAttempts)
          .set({
            status: "completed",
            finishedAt: new Date(),
            metadata: {
              executionMode,
              aiTelemetry,
              executionGeneration,
              awaitingApprovalRequestId: permReq.request.id,
            },
          })
          .where(eq(executionAttempts.id, attempt.id));

        return {
          ok: true,
          status: "awaiting_approval",
          taskId,
          workspaceId: ws.id,
          attemptId: attempt.id,
          permissionRequestId: permReq.request.id,
          executionGeneration,
          executionMode,
          aiTelemetry,
          builderDiscovery,
          verifierDiscovery,
          baselineChecks,
          beforeFiles: BASELINE_FIXTURE_FILES,
        };
      }

      await this.db.update(tasks).set({ status: "executing" }).where(eq(tasks.id, taskId));

      // Stage 2 — Builder produces validated remediation patch (live AI proposal or deterministic)
      let afterFiles: Record<string, string>;
      let patchSummary: string;

      if (options.customPatchedFiles) {
        afterFiles = options.customPatchedFiles;
        patchSummary = "Submitted custom candidate patch artifact for behavioral verification.";
      } else if (options.injectBadPatch) {
        afterFiles = DELIBERATELY_BAD_PATCH_FILES;
        patchSummary = "Submitted unverified patch artifact (deliberately defective test run).";
      } else if (executionMode === "live_ai") {
        const patchProposal = await this.aiAdapter.generateStructuredProposal({
          sessionId,
          system:
            "You are Nova, a senior TypeScript security engineering agent on AgentMesh. Propose a corrected RepositoryAuditPolicySpec that passes all 4 security requirements: (1) authPolicy requires session match, blocks suspended callers, rejects empty session IDs, and allows only admin and operator (not guest); (2) rateLimiter rejects non-positive limits, rejects negative counts, and disallows requests at the limit (allowAtLimit=false); (3) configValidator enforces integer ports 1..65535, minSecretLength >= 32, and requireTls=true.",
          prompt: `Atlas findings:\n${JSON.stringify(atlasStructuredFindings, null, 2)}\n\nCurrent baseline files:\n${JSON.stringify(BASELINE_FIXTURE_FILES, null, 2)}`,
          schema: EngineeringPatchProposalSchema,
          signal: options.signal,
        });

        if (!patchProposal.ok || !patchProposal.data) {
          return failAttempt(
            patchProposal.status === "cancelled" ? "stopped" : "failed",
            `${builderDiscovery.selectedDisplayName} live AI patch proposal failed (${patchProposal.status}): ${patchProposal.error ?? "unknown error"}`,
            ws.id
          );
        }

        aiTelemetry.calls += 1;
        aiTelemetry.promptTokens += patchProposal.usage?.promptTokens ?? 0;
        aiTelemetry.completionTokens += patchProposal.usage?.completionTokens ?? 0;
        aiTelemetry.totalTokens += patchProposal.usage?.totalTokens ?? 0;

        // Strictly validated declarative transformation within allowedWritePaths
        afterFiles = renderRepositoryAuditFiles(patchProposal.data.policySpec);
        patchSummary = `[Live AI · ${aiTelemetry.provider}/${aiTelemetry.model}] ${patchProposal.data.rationale}`;
      } else {
        afterFiles = HONEST_PATCHED_FILES;
        patchSummary =
          "[Deterministic Fixture] Submitted corrective policy patches for authPolicy.ts, rateLimiter.ts, and configValidator.ts.";
      }

      if (isCancelled()) {
        return failAttempt("stopped", "Worker execution cancelled prior to deliverable submission.", ws.id);
      }

      const deliverableHash = sha256Hex(canonicalJson(afterFiles));

      await this.db.insert(artifacts).values({
        sessionId,
        workspaceId: ws.id,
        authorAgentId: builderId,
        name: "remediation-patch.diff.json",
        contentHash: deliverableHash,
        summary: patchSummary,
        payload: {
          executionMode,
          aiTelemetry,
          beforeFiles: BASELINE_FIXTURE_FILES,
          afterFiles,
          deliverableHash,
        },
      });

      await sendSigned(
        builderId,
        verifierId,
        "DELIVERABLE_SUBMITTED",
        { deliverableHash, files: Object.keys(afterFiles), executionMode },
        `${builderDiscovery.selectedDisplayName} submitted deliverable ${deliverableHash.slice(0, 12)} for independent behavioral verification.`
      );

      // Stage 3 — Vex runs independent behavioral verification against immutable 26-vector suite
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
        `Requested independent verification by ${verifierDiscovery.selectedDisplayName} against immutable 26-vector behavioral suite.`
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
        executionGeneration,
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
          ? `${verifierDiscovery.selectedDisplayName} verified all ${verification.checks.length} behavioral test suites (26 vectors) and issued signed receipt ${verification.receiptId}.`
          : `${verifierDiscovery.selectedDisplayName} rejected deliverable (${verification.status}): ${verification.error ?? "behavioral checks failed"}.`
      );

      if (!verification.ok) {
        await this.policy.revokeWorkspaceLeases(
          sessionId,
          ws.id,
          "Automatic revocation after verification failure."
        );
        await this.db
          .update(executionAttempts)
          .set({
            status: "failed",
            finishedAt: new Date(),
            errorMessage: verification.error ?? "Verification failed",
            metadata: { executionMode, aiTelemetry, executionGeneration, injectBadPatch: Boolean(options.injectBadPatch) },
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
          executionGeneration,
          executionMode,
          aiTelemetry,
          builderDiscovery,
          verifierDiscovery,
          baselineChecks,
          verification,
          beforeFiles: BASELINE_FIXTURE_FILES,
          afterFiles,
          error: verification.error,
        };
      }

      // Completed -> automatically revoke any active temporary workspace leases!
      await this.policy.revokeWorkspaceLeases(
        sessionId,
        ws.id,
        "Automatic revocation on verified task completion."
      );
      await this.db
        .update(executionAttempts)
        .set({
          status: "completed",
          finishedAt: new Date(),
          metadata: { executionMode, aiTelemetry, executionGeneration, injectBadPatch: Boolean(options.injectBadPatch) },
        })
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
        executionGeneration,
        executionMode,
        aiTelemetry,
        builderDiscovery,
        verifierDiscovery,
        baselineChecks,
        verification,
        beforeFiles: BASELINE_FIXTURE_FILES,
        afterFiles,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Mission execution failed";
      await this.policy.revokeWorkspaceLeases(sessionId, ws.id, "Automatic revocation on error.");
      return failAttempt("failed", msg, ws.id);
    }
  }

  /**
   * Continues a paused workspace after an operator approves the executor's JIT permission lease.
   * Preserves the original executionMode (`live_ai` vs `deterministic_fixture`), AI provider/model,
   * telemetry, parent attempt reference, and executionGeneration. Strictly enforces
   * PolicyService.authorizeAction(...) at the execution boundary, prevents duplicate resume runs,
   * fails closed if the live AI provider is unavailable, and automatically revokes the JIT lease.
   */
  async continueAfterApproval(options: {
    sessionId: string;
    workspaceId: string;
    executionGeneration?: number;
    injectBadPatch?: boolean;
    signal?: AbortSignal;
  }): Promise<ThreeAgentMissionOutput> {
    const { sessionId, workspaceId } = options;
    const baselineChecks = evaluateRepositoryAuditFixture(BASELINE_FIXTURE_FILES);

    const [ws] = await this.db
      .select()
      .from(workspaces)
      .where(and(eq(workspaces.sessionId, sessionId), eq(workspaces.id, workspaceId)))
      .limit(1);

    if (!ws) {
      return {
        ok: false,
        status: "failed",
        taskId: "",
        workspaceId,
        executionMode: "deterministic_fixture",
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error: "Workspace not found in sandbox session.",
      };
    }

    // Load prior execution attempts for this workspace to recover original mode, telemetry, and guard duplicates
    const priorAttempts = await this.db
      .select()
      .from(executionAttempts)
      .where(
        and(
          eq(executionAttempts.sessionId, sessionId),
          eq(executionAttempts.workspaceId, workspaceId)
        )
      )
      .orderBy(desc(executionAttempts.startedAt));

    const pausedAttempt =
      priorAttempts.find(
        (a) =>
          a.kind === `mission:${ws.taskId}` ||
          Boolean((a.metadata as Record<string, unknown> | null)?.awaitingApprovalRequestId)
      ) ?? priorAttempts[0];

    const pausedMeta = (pausedAttempt?.metadata ?? {}) as Record<string, unknown>;
    const executionMode: "live_ai" | "deterministic_fixture" =
      pausedMeta.executionMode === "live_ai" ? "live_ai" : "deterministic_fixture";

    const priorTelemetry = (pausedMeta.aiTelemetry ?? {}) as Partial<AIExecutionTelemetry>;
    const aiTelemetry: AIExecutionTelemetry = {
      provider:
        typeof priorTelemetry.provider === "string"
          ? priorTelemetry.provider
          : typeof pausedMeta.aiProvider === "string"
            ? pausedMeta.aiProvider
            : null,
      model:
        typeof priorTelemetry.model === "string"
          ? priorTelemetry.model
          : typeof pausedMeta.aiModel === "string"
            ? pausedMeta.aiModel
            : null,
      calls: typeof priorTelemetry.calls === "number" ? priorTelemetry.calls : 0,
      promptTokens:
        typeof priorTelemetry.promptTokens === "number" ? priorTelemetry.promptTokens : 0,
      completionTokens:
        typeof priorTelemetry.completionTokens === "number" ? priorTelemetry.completionTokens : 0,
      totalTokens:
        typeof priorTelemetry.totalTokens === "number" ? priorTelemetry.totalTokens : 0,
    };

    const effectiveExecutionGeneration =
      options.executionGeneration ??
      (typeof pausedMeta.executionGeneration === "number"
        ? pausedMeta.executionGeneration
        : undefined);

    // Prevent duplicate provider calls or duplicate completion receipts when approval continuation is retried
    const existingResume = priorAttempts.find(
      (a) =>
        a.kind === `mission:${ws.taskId}:resume` &&
        (a.status === "running" || a.status === "completed")
    );
    if (existingResume || ws.status === "completed") {
      return {
        ok: false,
        status: "duplicate_in_progress",
        taskId: ws.taskId,
        workspaceId,
        attemptId: existingResume?.id ?? pausedAttempt?.id,
        executionGeneration: effectiveExecutionGeneration,
        executionMode,
        aiTelemetry,
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error:
          ws.status === "completed" || existingResume?.status === "completed"
            ? "Approval continuation has already completed for this workspace."
            : "An approval continuation attempt is already running for this workspace.",
      };
    }

    const members = await this.db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.sessionId, sessionId), eq(workspaceMembers.workspaceId, workspaceId)));

    const initiator = members.find((m) => m.role === "initiator");
    const executor = members.find((m) => m.role === "executor");
    const verifier = members.find((m) => m.role === "verifier");

    if (!initiator || !executor || !verifier) {
      return {
        ok: false,
        status: "failed",
        taskId: ws.taskId,
        workspaceId,
        executionGeneration: effectiveExecutionGeneration,
        executionMode,
        aiTelemetry,
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error: "Workspace is missing required initiator, executor, or verifier assignments.",
      };
    }

    // 1. Enforce authoritative policy + JIT lease check at the execution boundary!
    const authz = await this.policy.authorizeAction({
      sessionId,
      agentId: executor.agentId,
      workspaceId,
      action: "write:patch",
      resourceScope: "fixtures/repository-audit",
      executionGeneration: effectiveExecutionGeneration,
    });

    if (!authz.allowed) {
      return {
        ok: false,
        status: "blocked",
        taskId: ws.taskId,
        workspaceId,
        executionGeneration: effectiveExecutionGeneration,
        executionMode,
        aiTelemetry,
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error: `Authorization denied (${authz.reasonCode}): ${authz.reason}`,
      };
    }

    const [attempt] = await this.db
      .insert(executionAttempts)
      .values({
        sessionId,
        workspaceId,
        kind: `mission:${ws.taskId}:resume`,
        status: "running",
        startedAt: new Date(),
        metadata: {
          executionMode,
          parentAttemptId: pausedAttempt?.id ?? null,
          aiProvider: aiTelemetry.provider,
          aiModel: aiTelemetry.model,
          aiTelemetry,
          leaseId: authz.leaseId,
          executionGeneration: effectiveExecutionGeneration,
        },
      })
      .returning();

    const failResume = async (
      status: "failed" | "stopped",
      error: string
    ): Promise<ThreeAgentMissionOutput> => {
      await this.policy.revokeWorkspaceLeases(
        sessionId,
        workspaceId,
        status === "stopped"
          ? "Automatic revocation after cancellation."
          : "Automatic revocation after continuation failure."
      );
      await this.db
        .update(executionAttempts)
        .set({
          status: status === "stopped" ? "cancelled" : "failed",
          finishedAt: new Date(),
          errorMessage: error,
          metadata: {
            executionMode,
            parentAttemptId: pausedAttempt?.id ?? null,
            aiProvider: aiTelemetry.provider,
            aiModel: aiTelemetry.model,
            aiTelemetry,
            leaseId: authz.leaseId,
            executionGeneration: effectiveExecutionGeneration,
          },
        })
        .where(eq(executionAttempts.id, attempt.id));
      await this.db
        .update(tasks)
        .set({ status: status === "stopped" ? "stopped" : "failed" })
        .where(eq(tasks.id, ws.taskId));
      await this.db
        .update(workspaces)
        .set({ status: status === "stopped" ? "halted" : "failed" })
        .where(eq(workspaces.id, workspaceId));

      return {
        ok: false,
        status,
        taskId: ws.taskId,
        workspaceId,
        attemptId: attempt.id,
        executionGeneration: effectiveExecutionGeneration,
        executionMode,
        aiTelemetry,
        baselineChecks,
        beforeFiles: BASELINE_FIXTURE_FILES,
        error,
      };
    };

    if (options.signal?.aborted) {
      return failResume("stopped", "Approval continuation cancelled before patch generation.");
    }

    await this.db.update(tasks).set({ status: "executing" }).where(eq(tasks.id, ws.taskId));
    await this.db
      .update(workspaces)
      .set({ status: "executing", currentStage: 4 })
      .where(eq(workspaces.id, workspaceId));

    // Stage 2 (resumed) — Generate remediation patch preserving original executionMode
    let afterFiles: Record<string, string>;
    let patchSummary: string;

    if (options.injectBadPatch) {
      afterFiles = DELIBERATELY_BAD_PATCH_FILES;
      patchSummary = "Submitted defective patch under approved JIT lease (verification test).";
    } else if (executionMode === "live_ai") {
      const aiStatus = this.aiAdapter.getStatus();
      if (!aiStatus.available) {
        return failResume(
          "failed",
          `Live AI continuation failed: provider unavailable (${aiStatus.reason ?? "credentials missing"}). Refusing to silently fall back to deterministic_fixture.`
        );
      }

      // Recover Atlas's persisted structured findings from before the approval pause
      const [atlasFindingsArtifact] = await this.db
        .select()
        .from(artifacts)
        .where(
          and(
            eq(artifacts.sessionId, sessionId),
            eq(artifacts.workspaceId, workspaceId),
            eq(artifacts.name, "audit-findings.json")
          )
        )
        .limit(1);

      const atlasStructuredFindings =
        (atlasFindingsArtifact?.payload as Record<string, unknown> | undefined) ?? {
          fixtureId: REPOSITORY_AUDIT_MANIFEST.fixtureId,
          executionMode,
          baselinePassed: baselineChecks.passed,
          defectsFound: baselineChecks.checks.filter((c) => !c.passed),
        };

      const patchProposal = await this.aiAdapter.generateStructuredProposal({
        sessionId,
        system:
          "You are Nova, a senior TypeScript security engineering agent on AgentMesh. Propose a corrected RepositoryAuditPolicySpec that passes all 4 security requirements: (1) authPolicy requires session match, blocks suspended callers, rejects empty session IDs, and allows only admin and operator (not guest); (2) rateLimiter rejects non-positive limits, rejects negative counts, and disallows requests at the limit (allowAtLimit=false); (3) configValidator enforces integer ports 1..65535, minSecretLength >= 32, and requireTls=true.",
        prompt: `Atlas findings:\n${JSON.stringify(atlasStructuredFindings, null, 2)}\n\nCurrent baseline files:\n${JSON.stringify(BASELINE_FIXTURE_FILES, null, 2)}`,
        schema: EngineeringPatchProposalSchema,
        maxRetries: 2,
        signal: options.signal,
      });

      if (!patchProposal.ok || !patchProposal.data) {
        return failResume(
          patchProposal.status === "cancelled" ? "stopped" : "failed",
          `Live AI patch proposal failed after approval (${patchProposal.status}): ${patchProposal.error ?? "unknown error"}`
        );
      }

      aiTelemetry.provider = aiStatus.provider;
      aiTelemetry.model = aiStatus.model;
      aiTelemetry.calls += 1;
      aiTelemetry.promptTokens += patchProposal.usage?.promptTokens ?? 0;
      aiTelemetry.completionTokens += patchProposal.usage?.completionTokens ?? 0;
      aiTelemetry.totalTokens += patchProposal.usage?.totalTokens ?? 0;

      afterFiles = renderRepositoryAuditFiles(patchProposal.data.policySpec);
      patchSummary = `[Live AI · ${aiTelemetry.provider}/${aiTelemetry.model}] ${patchProposal.data.rationale} (JIT lease ${authz.leaseId?.slice(0, 8)})`;
    } else {
      afterFiles = HONEST_PATCHED_FILES;
      patchSummary = `[Deterministic Fixture] Submitted corrective policy patches under approved JIT lease ${authz.leaseId?.slice(0, 8)}.`;
    }

    if (options.signal?.aborted) {
      return failResume("stopped", "Approval continuation cancelled prior to deliverable submission.");
    }

    const deliverableHash = sha256Hex(canonicalJson(afterFiles));

    await this.db.insert(artifacts).values({
      sessionId,
      workspaceId,
      authorAgentId: executor.agentId,
      name: "remediation-patch.diff.json",
      contentHash: deliverableHash,
      summary: patchSummary,
      payload: {
        executionMode,
        parentAttemptId: pausedAttempt?.id ?? null,
        aiTelemetry,
        leaseId: authz.leaseId,
        beforeFiles: BASELINE_FIXTURE_FILES,
        afterFiles,
        deliverableHash,
      },
    });

    await this.db.insert(messages).values({
      sessionId,
      workspaceId,
      senderId: executor.agentId,
      senderType: "agent",
      kind: "deliverable_submitted",
      content: `Applied remediation (${executionMode}) under JIT lease ${authz.leaseId?.slice(0, 8)} and submitted deliverable ${deliverableHash.slice(0, 12)}.`,
    });

    await this.db.update(tasks).set({ status: "verifying" }).where(eq(tasks.id, ws.taskId));
    await this.db
      .update(workspaces)
      .set({ status: "verifying", currentStage: 5 })
      .where(eq(workspaces.id, workspaceId));

    const verifierCred = seededAgentKeyring.get(`${sessionId}:${verifier.agentId}`);
    const receiptSig = verifierCred
      ? signProtocolMessage(
          {
            protocolVersion: PROTOCOL_VERSION,
            sessionId,
            messageId: randomUUID(),
            senderId: verifier.agentId,
            recipientId: initiator.agentId,
            keyId: verifierCred.keyId,
            taskId: ws.taskId,
            workspaceId,
            messageType: "VERIFICATION_RESULT",
            issuedAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 300_000).toISOString(),
            nonce: generateCryptographicNonce(16),
            payload: { deliverableHash, trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH },
          },
          verifierCred.privateKeyPem
        ).signature
      : `ed25519:${sha256Hex(`${verifier.agentId}:${deliverableHash}`).slice(0, 32)}`;

    const verification = await this.verification.verifyAndIssueReceipt({
      sessionId,
      taskId: ws.taskId,
      workspaceId,
      executionAttemptId: attempt.id,
      workerAgentId: executor.agentId,
      verifierAgentId: verifier.agentId,
      expectedDeliverableHash: deliverableHash,
      submittedFiles: afterFiles,
      allowedWritePaths: [...REPOSITORY_AUDIT_MANIFEST.allowedWritePaths],
      protectedPaths: [...REPOSITORY_AUDIT_MANIFEST.protectedPaths],
      trustedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
      submittedTestManifestHash: TRUSTED_TEST_MANIFEST_HASH,
      verifierSignature: receiptSig,
      executionGeneration: effectiveExecutionGeneration,
      evaluateChecks: evaluateRepositoryAuditFixture,
    });

    // Always automatically revoke the temporary JIT lease after verification!
    await this.policy.revokeWorkspaceLeases(
      sessionId,
      workspaceId,
      verification.ok
        ? "Automatic revocation on verified task completion."
        : "Automatic revocation after verification failure."
    );

    await this.db.insert(messages).values({
      sessionId,
      workspaceId,
      senderId: verifier.agentId,
      senderType: "agent",
      kind: "verification_result",
      content: verification.ok
        ? `Independent verifier confirmed 26/26 behavioral vectors and issued signed receipt ${verification.receiptId}. Temporary JIT lease automatically revoked.`
        : `Independent verification rejected deliverable (${verification.status}): ${verification.error ?? "failed"}. Temporary JIT lease revoked.`,
    });

    const finalMetadata = {
      executionMode,
      parentAttemptId: pausedAttempt?.id ?? null,
      aiProvider: aiTelemetry.provider,
      aiModel: aiTelemetry.model,
      aiTelemetry,
      leaseId: authz.leaseId,
      executionGeneration: effectiveExecutionGeneration,
    };

    if (!verification.ok) {
      await this.db
        .update(executionAttempts)
        .set({
          status: "failed",
          finishedAt: new Date(),
          errorMessage: verification.error,
          metadata: finalMetadata,
        })
        .where(eq(executionAttempts.id, attempt.id));
      await this.db.update(tasks).set({ status: "failed" }).where(eq(tasks.id, ws.taskId));
      await this.db.update(workspaces).set({ status: "failed" }).where(eq(workspaces.id, workspaceId));

      return {
        ok: false,
        status: "failed",
        taskId: ws.taskId,
        workspaceId,
        attemptId: attempt.id,
        executionGeneration: effectiveExecutionGeneration,
        executionMode,
        aiTelemetry,
        baselineChecks,
        verification,
        beforeFiles: BASELINE_FIXTURE_FILES,
        afterFiles,
        error: verification.error,
      };
    }

    await this.db
      .update(executionAttempts)
      .set({
        status: "completed",
        finishedAt: new Date(),
        metadata: finalMetadata,
      })
      .where(eq(executionAttempts.id, attempt.id));
    await this.db.update(tasks).set({ status: "completed" }).where(eq(tasks.id, ws.taskId));
    await this.db
      .update(workspaces)
      .set({ status: "completed", currentStage: 6 })
      .where(eq(workspaces.id, workspaceId));

    return {
      ok: true,
      status: "completed",
      taskId: ws.taskId,
      workspaceId,
      attemptId: attempt.id,
      executionGeneration: effectiveExecutionGeneration,
      executionMode,
      aiTelemetry,
      baselineChecks,
      verification,
      beforeFiles: BASELINE_FIXTURE_FILES,
      afterFiles,
    };
  }
}
