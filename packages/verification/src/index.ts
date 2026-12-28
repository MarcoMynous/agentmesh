import {
  agents,
  and,
  eq,
  receipts,
  sandboxSessions,
  verificationRuns,
  workspaces,
  type AgentMeshDb,
} from "@agentmesh/database";
import { canonicalJson, sha256Hex } from "@agentmesh/identity";
import { TrustService, type WeightedReputationBreakdown } from "@agentmesh/trust";

export interface AcceptanceCheckItem {
  id: string;
  name: string;
  file: string;
  passed: boolean;
  detail: string;
}

export interface VerificationSubmission {
  sessionId: string;
  taskId: string;
  workspaceId: string;
  executionAttemptId: string;
  workerAgentId: string;
  verifierAgentId: string;
  expectedDeliverableHash: string;
  submittedFiles: Record<string, string>;
  allowedWritePaths: string[];
  protectedPaths: string[];
  trustedTestManifestHash: string;
  submittedTestManifestHash: string;
  verifierSignature: string;
  executionGeneration?: number;
  evaluateChecks: (files: Record<string, string>) => {
    passed: boolean;
    checks: AcceptanceCheckItem[];
  };
}

export interface VerificationOutcome {
  ok: boolean;
  status: "passed" | "failed" | "rejected" | "duplicate_receipt";
  verificationRunId?: string;
  receiptId?: string;
  deliverableHash: string;
  checks: AcceptanceCheckItem[];
  reputationDelta: number;
  reputationBreakdown?: WeightedReputationBreakdown;
  error?: string;
}

function getPgCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}

/**
 * Independent Verification & Signed Receipt Engine (Phase 2 -> Phase 3 Hardened).
 * Enforces:
 *  - Verifier independence (verifierAgentId !== workerAgentId)
 *  - Session emergency stop & stop_generation fencing (rejects late results from stopped runs)
 *  - Workspace active state (halted workspaces cannot receive completion credit)
 *  - Protected test manifest integrity (hash match)
 *  - Allowed write-path scope boundaries
 *  - Artifact hash integrity (computed hash === expectedDeliverableHash)
 *  - Worker active status (stopped/suspended/restricted workers cannot receive completion credit)
 *  - Duplicate receipt uniqueness (atomic DB constraint)
 *  - Authoritative weighted reputation calculation via @agentmesh/trust (zero positive credit on failure)
 */
export class VerificationService {
  private readonly trust: TrustService;

  constructor(private readonly db: AgentMeshDb) {
    this.trust = new TrustService(db);
  }

  async verifyAndIssueReceipt(input: VerificationSubmission): Promise<VerificationOutcome> {
    const computedHash = sha256Hex(canonicalJson(input.submittedFiles));

    // 0. Session emergency stop & stop_generation fencing (Phase 3 concurrency safety)
    const [session] = await this.db
      .select()
      .from(sandboxSessions)
      .where(eq(sandboxSessions.id, input.sessionId))
      .limit(1);

    if (!session || session.status !== "active") {
      return {
        ok: false,
        status: "rejected",
        deliverableHash: computedHash,
        checks: [],
        reputationDelta: 0,
        error: "Rejected: sandbox session is missing or inactive.",
      };
    }

    if (session.emergencyStop) {
      return {
        ok: false,
        status: "rejected",
        deliverableHash: computedHash,
        checks: [],
        reputationDelta: 0,
        error: "Rejected: session emergency stop is active; completion receipts are blocked.",
      };
    }

    if (
      typeof input.executionGeneration === "number" &&
      input.executionGeneration < session.stopGeneration
    ) {
      return {
        ok: false,
        status: "rejected",
        deliverableHash: computedHash,
        checks: [],
        reputationDelta: 0,
        error: `Rejected: stale execution generation (${input.executionGeneration} < ${session.stopGeneration}); cannot issue receipt for stopped execution.`,
      };
    }

    const [ws] = await this.db
      .select()
      .from(workspaces)
      .where(and(eq(workspaces.sessionId, input.sessionId), eq(workspaces.id, input.workspaceId)))
      .limit(1);

    if (ws && ws.status === "halted") {
      return {
        ok: false,
        status: "rejected",
        deliverableHash: computedHash,
        checks: [],
        reputationDelta: 0,
        error: "Rejected: workspace was halted; no completion receipt or reputation credit issued.",
      };
    }

    // 1. Verifier independence (Invariant 4)
    if (input.workerAgentId === input.verifierAgentId) {
      return {
        ok: false,
        status: "rejected",
        deliverableHash: computedHash,
        checks: [],
        reputationDelta: 0,
        error: "Forbidden: executing agent cannot independently verify its own work.",
      };
    }

    // 2. Protected test manifest integrity
    if (input.submittedTestManifestHash !== input.trustedTestManifestHash) {
      return {
        ok: false,
        status: "rejected",
        deliverableHash: computedHash,
        checks: [],
        reputationDelta: 0,
        error: "Forbidden: trusted acceptance test manifest hash mismatch (tampering detected).",
      };
    }

    // 3. Scope check: reject any protected or out-of-scope file paths
    const submittedPaths = Object.keys(input.submittedFiles);
    for (const p of submittedPaths) {
      if (input.protectedPaths.includes(p)) {
        return {
          ok: false,
          status: "rejected",
          deliverableHash: computedHash,
          checks: [],
          reputationDelta: 0,
          error: `Forbidden: executor attempted to modify protected path "${p}".`,
        };
      }
      if (!input.allowedWritePaths.includes(p)) {
        return {
          ok: false,
          status: "rejected",
          deliverableHash: computedHash,
          checks: [],
          reputationDelta: 0,
          error: `Forbidden: out-of-scope file modification attempted on "${p}".`,
        };
      }
    }

    // 4. Artifact hash integrity
    if (computedHash !== input.expectedDeliverableHash) {
      return {
        ok: false,
        status: "rejected",
        deliverableHash: computedHash,
        checks: [],
        reputationDelta: 0,
        error: "Rejected: submitted artifact hash does not match expected deliverable hash.",
      };
    }

    // 5. Verify worker & verifier belong to session and are active
    const [worker] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, input.sessionId), eq(agents.id, input.workerAgentId)))
      .limit(1);

    if (!worker || worker.status !== "active") {
      return {
        ok: false,
        status: "rejected",
        deliverableHash: computedHash,
        checks: [],
        reputationDelta: 0,
        error: `Rejected: worker agent is "${worker?.status ?? "missing"}" and cannot earn completion credit.`,
      };
    }

    const [verifier] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.sessionId, input.sessionId), eq(agents.id, input.verifierAgentId)))
      .limit(1);

    if (!verifier || verifier.status !== "active") {
      return {
        ok: false,
        status: "rejected",
        deliverableHash: computedHash,
        checks: [],
        reputationDelta: 0,
        error: `Rejected: verifier agent is "${verifier?.status ?? "missing"}".`,
      };
    }

    // 6. Execute trusted deterministic behavioral acceptance checks
    const evalResult = input.evaluateChecks(input.submittedFiles);

    const [runRow] = await this.db
      .insert(verificationRuns)
      .values({
        sessionId: input.sessionId,
        workspaceId: input.workspaceId,
        verifierAgentId: input.verifierAgentId,
        passed: evalResult.passed,
        checks: evalResult.checks as unknown as Record<string, unknown>[],
      })
      .returning();

    // 7. If checks failed, record failure and award ZERO positive reputation credit
    if (!evalResult.passed) {
      return {
        ok: false,
        status: "failed",
        verificationRunId: runRow.id,
        deliverableHash: computedHash,
        checks: evalResult.checks,
        reputationDelta: 0,
        error: "Independent verification failed acceptance criteria; no completion receipt issued.",
      };
    }

    // 8. Re-check session emergency stop right before committing receipt (stop-vs-receipt race fence)
    const [latestSession] = await this.db
      .select()
      .from(sandboxSessions)
      .where(eq(sandboxSessions.id, input.sessionId))
      .limit(1);

    if (
      !latestSession ||
      latestSession.emergencyStop ||
      (typeof input.executionGeneration === "number" &&
        input.executionGeneration < latestSession.stopGeneration)
    ) {
      return {
        ok: false,
        status: "rejected",
        verificationRunId: runRow.id,
        deliverableHash: computedHash,
        checks: evalResult.checks,
        reputationDelta: 0,
        error: "Rejected: session stop occurred before receipt issuance; zero reputation credit awarded.",
      };
    }

    // 9. Issue persistent signed receipt (atomic duplicate-credit prevention via DB unique index)
    let receiptRow: typeof receipts.$inferSelect;
    try {
      const [inserted] = await this.db
        .insert(receipts)
        .values({
          sessionId: input.sessionId,
          taskId: input.taskId,
          workspaceId: input.workspaceId,
          workerAgentId: input.workerAgentId,
          verifierAgentId: input.verifierAgentId,
          deliverableHash: computedHash,
          passed: true,
          verifierSignature: input.verifierSignature,
          evidence: {
            executionAttemptId: input.executionAttemptId,
            verificationRunId: runRow.id,
            trustedTestManifestHash: input.trustedTestManifestHash,
            checksPassed: evalResult.checks.length,
            executionGeneration: input.executionGeneration ?? latestSession.stopGeneration,
          },
        })
        .returning();
      receiptRow = inserted;
    } catch (err) {
      if (getPgCode(err) === "23505") {
        return {
          ok: false,
          status: "duplicate_receipt",
          verificationRunId: runRow.id,
          deliverableHash: computedHash,
          checks: evalResult.checks,
          reputationDelta: 0,
          error: "Duplicate receipt rejected: reputation credit already issued for this deliverable.",
        };
      }
      throw err;
    }

    // 10. Authoritative weighted reputation update via @agentmesh/trust
    const repUpdate = await this.trust.recordEvidenceUpdate({
      sessionId: input.sessionId,
      agentId: worker.id,
      eventType: "receipt_credit",
      idempotencyKey: `receipt:${receiptRow.id}`,
      reason: `Verified deliverable ${computedHash.slice(0, 12)} signed by independent verifier ${verifier.handle}.`,
      actorId: verifier.id,
      receiptId: receiptRow.id,
    });

    return {
      ok: true,
      status: "passed",
      verificationRunId: runRow.id,
      receiptId: receiptRow.id,
      deliverableHash: computedHash,
      checks: evalResult.checks,
      reputationDelta: repUpdate.scoreAfter - repUpdate.scoreBefore,
      reputationBreakdown: repUpdate.breakdown,
    };
  }
}

export * from "./fixture.js";
export * from "./orchestrator.js";
export * from "./attacks.js";
