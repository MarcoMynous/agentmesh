import type { ExecutionAttemptStatus } from "@agentmesh/protocol";

export interface ExecutionAttemptRecord {
  id: string;
  sessionId: string;
  taskId?: string;
  kind: string;
  status: ExecutionAttemptStatus;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  errorMessage?: string;
  result?: Record<string, unknown>;
}

/**
 * Documented interface for isolated execution runners.
 * SECURITY INVARIANT: Never use Node.js `vm` as an untrusted-code security boundary.
 * Untrusted arbitrary execution must run in an OS/container-isolated runner with strict timeouts,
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
 * In-process attempt registry with cooperative AbortController cancellation
 * and duplicate-task execution protection.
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

  hasActiveForTask(sessionId: string, taskId: string): ExecutionAttemptRecord | null {
    for (const [id, record] of this.attempts.entries()) {
      if (
        this.controllers.has(id) &&
        record.sessionId === sessionId &&
        record.taskId === taskId &&
        record.status === "running"
      ) {
        return record;
      }
    }
    return null;
  }

  complete(
    attemptId: string,
    status: ExecutionAttemptStatus,
    result?: Record<string, unknown>,
    errorMessage?: string
  ): void {
    const record = this.attempts.get(attemptId);
    if (!record) return;
    record.status = status;
    record.finishedAt = new Date().toISOString();
    if (result) record.result = result;
    if (errorMessage) record.errorMessage = errorMessage;
    this.controllers.delete(attemptId);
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
