import { describe, it, expect, beforeAll } from "vitest";
import { z } from "zod";
import {
  createDatabaseClient,
  executionAttempts,
  eq,
  isDatabaseConfigured,
  tasks,
} from "../packages/database/src/index.js";
import { IdentityService } from "../packages/identity/src/index.js";
import { PolicyService } from "../packages/policy/src/index.js";
import {
  AgentMeshAIAdapter,
  type AIConfigurationStatus,
  type StructuredProposalRequest,
  type StructuredProposalResult,
} from "../packages/ai/src/index.js";
import {
  CollaborationOrchestrator,
  seedControlledDemoNetwork,
} from "../packages/verification/src/index.js";

class StubLiveAIAdapter extends AgentMeshAIAdapter {
  public calls = 0;
  public available = true;
  public failProposal = false;

  constructor() {
    super({});
  }

  override getStatus(): AIConfigurationStatus {
    return this.available
      ? { available: true, provider: "google", model: "gemini-2.5-flash" }
      : {
          available: false,
          provider: null,
          model: null,
          reason: "Simulated provider outage after approval.",
        };
  }

  override async generateStructuredProposal<TSchema extends z.ZodTypeAny>(
    req: StructuredProposalRequest<TSchema>
  ): Promise<StructuredProposalResult<z.infer<TSchema>>> {
    if (!this.available) {
      return {
        ok: false,
        status: "configuration_unavailable",
        executionMode: "unconfigured",
        error: "Simulated provider outage after approval.",
      };
    }
    this.calls += 1;
    if (this.failProposal) {
      return {
        ok: false,
        status: "error",
        executionMode: "live_llm",
        attempts: (req.maxRetries ?? 2) + 1,
        error: "No object generated: response did not match schema.",
      };
    }

    const isAtlas = req.system.includes("Atlas");
    const candidate = isAtlas
      ? {
          summary: "Detected 4 security policy defects across auth, rate limiter, and config.",
          defects: [
            {
              file: "src/authPolicy.ts",
              severity: "critical",
              issue: "Guest role allowed and missing session isolation.",
            },
          ],
          recommendedCapabilities: ["fix-bugs", "audit-security"],
        }
      : {
          rationale: "Hardened authPolicy, rateLimiter, and configValidator to pass all 26 vectors.",
          policySpec: {
            authPolicy: {
              requireSessionMatch: true,
              blockSuspended: true,
              rejectEmptySessionIds: true,
              allowedRoles: ["admin", "operator"],
            },
            rateLimiter: {
              rejectNonPositiveLimit: true,
              rejectNegativeCount: true,
              allowAtLimit: false,
            },
            configValidator: {
              minPort: 1,
              maxPort: 65535,
              requireIntegerPort: true,
              minSecretLength: 32,
              requireTls: true,
            },
          },
        };

    const parsed = req.schema.safeParse(candidate);
    if (!parsed.success) {
      return {
        ok: false,
        status: "error",
        executionMode: "live_llm",
        attempts: 1,
        error: "Stub schema mismatch",
      };
    }

    return {
      ok: true,
      status: "succeeded",
      executionMode: "live_llm",
      data: parsed.data,
      usage: { promptTokens: 120, completionTokens: 80, totalTokens: 200 },
      attempts: 1,
    };
  }
}

describe.skipIf(!isDatabaseConfigured())(
  "Phase 6 Final Live AI Approval Continuation & Retry Integrity",
  () => {
    let db: ReturnType<typeof createDatabaseClient>;
    let identity: IdentityService;
    let policy: PolicyService;
    let sharedSessionId: string;

    beforeAll(async () => {
      expect(process.env.DATABASE_URL).toBeTruthy();
      db = createDatabaseClient();
      identity = new IdentityService(db);
      policy = new PolicyService(db);
      const session = await identity.createSession();
      sharedSessionId = session.id;
      await seedControlledDemoNetwork(db, sharedSessionId);
    }, 60_000);

    async function createSeededTask(title: string) {
      const [task] = await db
        .insert(tasks)
        .values({
          sessionId: sharedSessionId,
          title,
          description: "Live AI approval continuation regression test.",
          createdBy: "operator:op-014",
          requiredCapabilities: ["fix-bugs", "audit-security"],
          minReputationTier: "established",
          status: "open",
        })
        .returning();
      return { sessionId: sharedSessionId, taskId: task.id };
    }

    it("preserves live_ai mode, telemetry, and prevents duplicate resume calls after human approval", async () => {
      const { sessionId, taskId } = await createSeededTask("Live AI Approval Preservation");
      const ai = new StubLiveAIAdapter();
      const orchestrator = new CollaborationOrchestrator(db, ai);

      // 1. Start mission in live_ai mode with human approval gate
      const paused = await orchestrator.runThreeAgentMission({
        sessionId,
        taskId,
        requestedMode: "live_ai",
        requireHumanApproval: true,
      });

      expect(paused.ok).toBe(true);
      expect(paused.status).toBe("awaiting_approval");
      expect(paused.executionMode).toBe("live_ai");
      expect(paused.permissionRequestId).toBeTruthy();
      expect(paused.workspaceId).toBeTruthy();
      expect(ai.calls).toBe(1); // Atlas live_ai call

      // 2. Approve JIT permission lease
      const decision = await policy.decidePermissionRequest({
        sessionId,
        requestId: paused.permissionRequestId!,
        decision: "approve",
        operatorId: "operator:op-014",
        reason: "Approved for live_ai continuation test",
      });
      expect(decision.ok).toBe(true);
      expect(decision.status).toBe("granted");

      // 3. Resume after approval — must stay live_ai and call Nova via Gemini adapter
      const resumed = await orchestrator.continueAfterApproval({
        sessionId,
        workspaceId: paused.workspaceId!,
        executionGeneration: decision.lease?.executionGeneration,
      });

      expect(resumed.ok).toBe(true);
      expect(resumed.status).toBe("completed");
      expect(resumed.executionMode).toBe("live_ai");
      expect(resumed.aiTelemetry?.provider).toBe("google");
      expect(resumed.aiTelemetry?.model).toBe("gemini-2.5-flash");
      expect(resumed.aiTelemetry?.calls).toBe(2); // Atlas + Nova
      expect(resumed.aiTelemetry?.totalTokens).toBe(400);
      expect(resumed.verification?.ok).toBe(true);
      expect(resumed.verification?.receiptId).toBeTruthy();
      expect(ai.calls).toBe(2);

      // Verify persisted resume attempt preserves executionMode and parentAttemptId
      const [resumeAttempt] = await db
        .select()
        .from(executionAttempts)
        .where(eq(executionAttempts.id, resumed.attemptId!))
        .limit(1);
      const meta = (resumeAttempt?.metadata ?? {}) as Record<string, unknown>;
      expect(meta.executionMode).toBe("live_ai");
      expect(meta.parentAttemptId).toBe(paused.attemptId);

      // 4. Retrying approval continuation must NOT make duplicate provider calls or issue duplicate receipts
      const duplicate = await orchestrator.continueAfterApproval({
        sessionId,
        workspaceId: paused.workspaceId!,
        executionGeneration: decision.lease?.executionGeneration,
      });
      expect(duplicate.ok).toBe(false);
      expect(duplicate.status).toBe("duplicate_in_progress");
      expect(duplicate.executionMode).toBe("live_ai");
      expect(ai.calls).toBe(2); // Zero duplicate LLM calls
    }, 90_000);

    it("fails closed truthfully (no silent deterministic fallback) if live_ai provider is unavailable on resume", async () => {
      const { sessionId, taskId } = await createSeededTask("Live AI Provider Outage Fail-Closed");
      const ai = new StubLiveAIAdapter();
      const orchestrator = new CollaborationOrchestrator(db, ai);

      const paused = await orchestrator.runThreeAgentMission({
        sessionId,
        taskId,
        requestedMode: "live_ai",
        requireHumanApproval: true,
      });
      expect(paused.status).toBe("awaiting_approval");

      const decision = await policy.decidePermissionRequest({
        sessionId,
        requestId: paused.permissionRequestId!,
        decision: "approve",
        operatorId: "operator:op-014",
      });
      expect(decision.ok).toBe(true);

      // Simulate live AI provider outage before continuation
      ai.available = false;

      const resumed = await orchestrator.continueAfterApproval({
        sessionId,
        workspaceId: paused.workspaceId!,
        executionGeneration: decision.lease?.executionGeneration,
      });

      expect(resumed.ok).toBe(false);
      expect(resumed.status).toBe("failed");
      expect(resumed.executionMode).toBe("live_ai");
      expect(resumed.error).toContain("Refusing to silently fall back");
    }, 90_000);

    it("fails closed when Nova structured-output proposal violates schema after retries", async () => {
      const { sessionId, taskId } = await createSeededTask("Live AI Schema Violation Fail-Closed");
      const ai = new StubLiveAIAdapter();
      const orchestrator = new CollaborationOrchestrator(db, ai);

      const paused = await orchestrator.runThreeAgentMission({
        sessionId,
        taskId,
        requestedMode: "live_ai",
        requireHumanApproval: true,
      });
      expect(paused.status).toBe("awaiting_approval");

      const decision = await policy.decidePermissionRequest({
        sessionId,
        requestId: paused.permissionRequestId!,
        decision: "approve",
        operatorId: "operator:op-014",
      });
      expect(decision.ok).toBe(true);

      // Simulate malformed schema response from model on Nova's step
      ai.failProposal = true;

      const resumed = await orchestrator.continueAfterApproval({
        sessionId,
        workspaceId: paused.workspaceId!,
        executionGeneration: decision.lease?.executionGeneration,
      });

      expect(resumed.ok).toBe(false);
      expect(resumed.status).toBe("failed");
      expect(resumed.executionMode).toBe("live_ai");
      expect(resumed.error).toContain("did not match schema");
    }, 90_000);
  }
);
