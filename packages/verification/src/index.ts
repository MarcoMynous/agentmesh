import {
  agents,
  and,
  eq,
  receipts,
  reputationEvents,
  verificationRuns,
  type AgentMeshDb,
} from "@agentmesh/database";
import { canonicalJson, sha256Hex } from "@agentmesh/identity";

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
  error?: string;
}

function getPgCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}

/**
 * Independent Verification & Signed Receipt Engine (Phase 2).
 * Enforces:
 *  - Verifier independence (verifierAgentId !== workerAgentId)
 *  - Protected test manifest integrity (hash match)
 *  - Allowed write-path scope boundaries
 *  - Artifact hash integrity (computed hash === expectedDeliverableHash)
 *  - Worker active status (stopped/suspended workers cannot receive completion credit)
 *  - Duplicate receipt uniqueness (atomic DB constraint)
 *  - Zero positive reputation credit on failed verification
 */
export class VerificationService {
  constructor(private readonly db: AgentMeshDb) {}

  async verifyAndIssueReceipt(input: VerificationSubmission): Promise<VerificationOutcome> {
    const computedHash = sha256Hex(canonicalJson(input.submittedFiles));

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

    // 5. Verify worker & verifier belong to session and worker is active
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

    // 6. Execute trusted deterministic acceptance checks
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

    // 8. Issue persistent signed receipt (atomic duplicate-credit prevention via DB unique index)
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

    // 9. Receipt-backed reputation event (+3 bounded increment; never promotes tier prematurely)
    const delta = 3;
    const scoreBefore = worker.reputationScore;
    const scoreAfter = Math.min(100, scoreBefore + delta);

    await this.db.insert(reputationEvents).values({
      sessionId: input.sessionId,
      agentId: worker.id,
      receiptId: receiptRow.id,
      delta,
      scoreBefore,
      scoreAfter,
      reason: `Verified deliverable ${computedHash.slice(0, 12)} signed by independent verifier ${verifier.handle}.`,
    });

    await this.db
      .update(agents)
      .set({ reputationScore: scoreAfter })
      .where(and(eq(agents.sessionId, input.sessionId), eq(agents.id, worker.id)));

    return {
      ok: true,
      status: "passed",
      verificationRunId: runRow.id,
      receiptId: receiptRow.id,
      deliverableHash: computedHash,
      checks: evalResult.checks,
      reputationDelta: delta,
    };
  }
}

export * from "./fixture.js";
export * from "./orchestrator.js";
