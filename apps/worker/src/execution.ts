import type { ExecutionAttemptStatus } from "@agentmesh/protocol";

export interface ExecutionAttemptRecord {
  id: string;
  sessionId: string;
  kind: string;
  status: ExecutionAttemptStatus;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  errorMessage?: string;
}

/**
 * Documented interface for the future dedicated isolated runner (Phase 1+).
 * SECURITY INVARIANT: Never use Node.js `vm` as an untrusted-code security boundary.
 * Untrusted execution must run in an OS/container-isolated runner with strict timeouts,
 * zero network egress, and explicit cancellation propagation.
 */
export interface IsolatedRunnerBoundary {
  readonly runnerName: string;
  run(input: {
    attemptId: string;
    sessionId: string;
    signal: AbortSignal;
    timeoutMs: number;
  }): Promise<{ ok: boolean; summary: string }>;
}

/**
 * In-process attempt registry with cooperative AbortController cancellation.
 * Arbitrary code execution is intentionally NOT implemented in Phase 0.
 */
export class ExecutionAttemptManager {
  private readonly attempts = new Map<string, ExecutionAttemptRecord>();
  private readonly controllers = new Map<string, AbortController>();

  register(attempt: ExecutionAttemptRecord): AbortController {
    const controller = new AbortController();
    this.attempts.set(attempt.id, attempt);
    this.controllers.set(attempt.id, controller);
    return controller;
  }

  get(attemptId: string): ExecutionAttemptRecord | null {
    return this.attempts.get(attemptId) ?? null;
  }

  cancel(attemptId: string, reason: string = "Cancelled by operator"): boolean {
    const record = this.attempts.get(attemptId);
    const controller = this.controllers.get(attemptId);
    if (!record || !controller) return false;
    controller.abort(reason);
    record.status = "cancelled";
    record.finishedAt = new Date().toISOString();
    record.errorMessage = reason;
    this.controllers.delete(attemptId);
    return true;
  }

  cancelAll(reason: string = "Worker shutting down"): number {
    let count = 0;
    for (const id of Array.from(this.controllers.keys())) {
      if (this.cancel(id, reason)) count++;
    }
    return count;
  }

  activeCount(): number {
    return this.controllers.size;
  }
}
