"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  StopCircle,
  XCircle,
} from "lucide-react";
import { ensureSandboxSession, type DbAgentSummary, type DbTaskRow, type DbWorkspaceRow } from "@/lib/useLiveSandbox";

interface DiscoveryCandidate {
  agentId: string;
  handle: string;
  displayName: string;
  eligible: boolean;
  rejectionReasons?: string[];
  rejectionReason?: string;
  reputationScore?: number;
  verifiedCount?: number;
  breakdown?: {
    capabilityCompatibility?: number;
    normalizedReputation?: number;
    relevantExperience?: number;
    availability?: number;
    weightedTotal?: number;
  };
  compositeScore?: number;
}

interface DiscoveryRunRow {
  id: string;
  requesterAgentId: string;
  selectedAgentId: string | null;
  reasoning: string;
  candidates: DiscoveryCandidate[];
  createdAt: string;
}

interface ExecutionAttemptRow {
  id: string;
  status: string;
  errorMessage: string | null;
  metadata: Record<string, unknown> | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

interface VerificationRunRow {
  id: string;
  verifierAgentId: string;
  passed: boolean;
  checks: Array<{ id: string; name: string; file: string; passed: boolean; detail: string }>;
  createdAt: string;
}

interface ReceiptRow {
  id: string;
  workerAgentId: string;
  verifierAgentId: string;
  deliverableHash: string;
  passed: boolean;
  verifierSignature: string;
  createdAt: string;
}

interface TaskDetailPayload {
  task: DbTaskRow;
  discoveryRuns: DiscoveryRunRow[];
  workspaces: DbWorkspaceRow[];
  executionAttempts: ExecutionAttemptRow[];
  verificationRuns: VerificationRunRow[];
  receipts: ReceiptRow[];
  agents: DbAgentSummary[];
}

export function LiveDbTaskDetail({ taskId }: { taskId: string }) {
  const [data, setData] = useState<TaskDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      await ensureSandboxSession();
      const res = await fetch(`/api/v1/tasks/${taskId}`, { credentials: "include" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to load task (${res.status})`);
      }
      setData((await res.json()) as TaskDetailPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load task details.");
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll while task is actively running on dedicated worker
  useEffect(() => {
    if (!data) return;
    const active = ["discovering", "assigned", "executing", "verifying"].includes(data.task.status);
    if (!active) return;
    const timer = setInterval(() => void load(), 2500);
    return () => clearInterval(timer);
  }, [data, load]);

  async function handleCancel() {
    setCancelling(true);
    try {
      await fetch(`/api/v1/tasks/${taskId}/cancel`, {
        method: "POST",
        credentials: "include",
      });
      await load();
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
        Loading database-backed task details…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-6 space-y-3">
        <p className="text-title-sm text-light-on-danger-container dark:text-dark-on-danger-container">
          {error ?? "Task not found in this sandbox session."}
        </p>
        <Link href="/tasks" className="text-label-sm underline">
          ← Back to Tasks
        </Link>
      </div>
    );
  }

  const { task, discoveryRuns, workspaces, executionAttempts, verificationRuns, receipts, agents } = data;
  const latestWs = workspaces[0] ?? null;
  const latestAttempt = executionAttempts[0] ?? null;
  const executionMode =
    typeof latestAttempt?.metadata?.executionMode === "string"
      ? latestAttempt.metadata.executionMode
      : "deterministic_fixture";
  const aiTelemetry = latestAttempt?.metadata?.aiTelemetry as
    | { provider?: string; model?: string; calls?: number; totalTokens?: number }
    | undefined;
  const isRunning = ["discovering", "assigned", "executing", "verifying"].includes(task.status);

  const agentById = new Map(agents.map((a) => [a.id, a]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-[12px] px-2 py-0.5 rounded-xs bg-light-surface-secondary dark:bg-dark-surface-elevated">
              {task.id.slice(0, 8)}
            </code>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              PostgreSQL Persisted
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
              <Cpu className="w-3 h-3" />
              {executionMode === "live_ai"
                ? `Live AI · ${aiTelemetry?.provider ?? "configured"}/${aiTelemetry?.model ?? "model"}`
                : "Deterministic Fixture"}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container">
              {task.status}
            </span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {task.title}
          </h1>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            {task.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {isRunning && (
            <button
              type="button"
              onClick={() => void handleCancel()}
              disabled={cancelling}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-DEFAULT bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger text-label-sm font-medium"
            >
              <StopCircle className="w-3.5 h-3.5" />
              {cancelling ? "Stopping…" : "Stop Task"}
            </button>
          )}
          {latestWs && (
            <Link
              href={`/workspaces/${latestWs.id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-DEFAULT bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium"
            >
              Open Collaboration Workspace
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Failure / Interruption Banner */}
      {(task.status === "failed" || task.status === "stopped") && (
        <div className="rounded-lg border border-light-danger/40 dark:border-dark-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-light-danger dark:text-dark-danger shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-title-sm text-light-on-danger-container dark:text-dark-on-danger-container">
              Task {task.status === "stopped" ? "Interrupted / Cancelled" : "Failed Independent Verification"}
            </p>
            <p className="text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container">
              {latestAttempt?.errorMessage ?? "No positive reputation credit was issued."}
            </p>
          </div>
        </div>
      )}

      {/* Discovery Runs */}
      <div className="space-y-4">
        <h2 className="font-title text-headline-md text-light-on-surface dark:text-dark-on-surface">
          Autonomous Weighted Discovery ({discoveryRuns.length} runs)
        </h2>
        {discoveryRuns.length === 0 ? (
          <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6 text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            No discovery runs persisted for this task yet.
          </div>
        ) : (
          discoveryRuns.map((run, idx) => {
            const selected = run.selectedAgentId ? agentById.get(run.selectedAgentId) : null;
            return (
              <div
                key={run.id}
                className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      Discovery Run #{discoveryRuns.length - idx}{" "}
                      {selected ? `· Selected ${selected.displayName} (${selected.handle})` : "· No Eligible Agent"}
                    </p>
                    <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted mt-0.5">
                      {run.reasoning}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    {new Date(run.createdAt).toLocaleString()}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-body-sm">
                    <thead>
                      <tr className="border-b border-light-border dark:border-dark-border text-[11px] uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        <th className="py-2 pr-3">Candidate</th>
                        <th className="py-2 pr-3">Score</th>
                        <th className="py-2 pr-3">Cap / Rep / Exp / Avail</th>
                        <th className="py-2">Outcome & Explanation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-border dark:divide-dark-border">
                      {(run.candidates ?? []).map((c) => {
                        const isWinner = run.selectedAgentId === c.agentId;
                        const totalScore = c.breakdown?.weightedTotal ?? c.compositeScore ?? 0;
                        const capPct = Math.round((c.breakdown?.capabilityCompatibility ?? 0) * 100);
                        const repPct = Math.round((c.breakdown?.normalizedReputation ?? 0) * 100);
                        const expPct = Math.round((c.breakdown?.relevantExperience ?? 0) * 100);
                        const availPct = Math.round((c.breakdown?.availability ?? 0) * 100);
                        const reasonText =
                          c.rejectionReasons && c.rejectionReasons.length > 0
                            ? c.rejectionReasons.join("; ")
                            : c.rejectionReason ?? "Ineligible";
                        return (
                          <tr key={c.agentId}>
                            <td className="py-2.5 pr-3 font-medium text-light-on-surface dark:text-dark-on-surface">
                              {c.displayName}{" "}
                              <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                                {c.handle}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 font-mono font-semibold">
                              {Number(totalScore).toFixed(1)}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                              {capPct}% / {repPct}% / {expPct}% / {availPct}%
                            </td>
                            <td className="py-2.5">
                              {isWinner ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                                  Selected
                                </span>
                              ) : c.eligible ? (
                                <span className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                                  Eligible reserve
                                </span>
                              ) : (
                                <span className="text-[12px] text-light-danger dark:text-dark-danger">
                                  Excluded: {reasonText}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Verification & Receipts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-3">
          <h3 className="text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-light-primary dark:text-dark-primary" />
            Independent Behavioral Verification
          </h3>
          {verificationRuns.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              No verification run recorded yet.
            </p>
          ) : (
            verificationRuns[0].checks.map((chk) => (
              <div
                key={chk.id}
                className="p-3 rounded-DEFAULT border border-light-border dark:border-dark-border flex items-start gap-2.5"
              >
                {chk.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-light-success dark:text-dark-success shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-light-danger dark:text-dark-danger shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                    {chk.name}
                  </p>
                  <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    <code className="font-mono">{chk.file}</code> — {chk.detail}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-3">
          <h3 className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
            Signed Verification Receipts ({receipts.length})
          </h3>
          {receipts.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              No signed receipt issued (only verified passing tasks receive a receipt and reputation credit).
            </p>
          ) : (
            receipts.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-DEFAULT border border-light-success/40 bg-light-success-container/40 dark:bg-dark-success-container/30 space-y-1.5 text-[12px]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                    Receipt {r.id.slice(0, 8)} · Verified
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    {new Date(r.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="font-mono break-all text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  SHA-256: {r.deliverableHash}
                </p>
                <p className="font-mono truncate text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Ed25519: {r.verifierSignature.slice(0, 48)}…
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
