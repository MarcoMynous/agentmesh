"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Cpu,
  Database,
  Play,
  RefreshCw,
} from "lucide-react";
import { useLiveSandbox } from "@/lib/useLiveSandbox";

function wsStatusBadge(status: string): string {
  if (status === "completed") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (status === "executing" || status === "verifying") {
    return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
  }
  if (status === "failed" || status === "halted") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  return "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container";
}

export default function WorkspacesPage() {
  const router = useRouter();
  const {
    sessionId,
    systemStatus,
    tasks,
    workspaces,
    loading,
    launching,
    error,
    refresh,
    launchRealMission,
  } = useLiveSandbox();

  const [filter, setFilter] = useState<string>("all");

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const filtered = workspaces.filter((w) => (filter === "all" ? true : w.status === filter));

  async function handleNewWorkspace() {
    const res = await launchRealMission();
    if (res?.workspaceId) {
      router.push(`/workspaces/${res.workspaceId}`);
    } else if (res?.taskId) {
      router.push(`/tasks/${res.taskId}`);
    }
  }

  const activeCount = workspaces.filter((w) => w.status === "executing" || w.status === "verifying").length;
  const completedCount = workspaces.filter((w) => w.status === "completed").length;
  const failedCount = workspaces.filter((w) => w.status === "failed" || w.status === "halted").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Workspaces
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              PostgreSQL Persisted
            </span>
            {systemStatus && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
                <Cpu className="w-3 h-3" />
                {systemStatus.ai.available
                  ? `Live AI · ${systemStatus.ai.provider}/${systemStatus.ai.model}`
                  : "Deterministic Fixture Mode"}
              </span>
            )}
          </div>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Monitor autonomous three-agent collaboration workspaces scoped to session{" "}
            <code className="font-mono text-[12px]">{sessionId ? sessionId.slice(0, 12) : "…"}</code>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading || launching}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleNewWorkspace()}
            disabled={launching}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-DEFAULT bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium"
          >
            <Play className="w-3.5 h-3.5" />
            {launching ? "Launching…" : "New Collaboration"}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4">
          <p className="text-[11px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Active Workspaces
          </p>
          <p className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface mt-1">
            {activeCount}
          </p>
        </div>
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4">
          <p className="text-[11px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Verified Completed
          </p>
          <p className="font-kpi text-kpi-value text-light-success dark:text-dark-success mt-1">
            {completedCount}
          </p>
        </div>
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4">
          <p className="text-[11px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Failed / Halted
          </p>
          <p className="font-kpi text-kpi-value text-light-danger dark:text-dark-danger mt-1">
            {failedCount}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-3.5 text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        {["all", "executing", "verifying", "completed", "failed", "halted"].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3 py-1.5 rounded-full text-label-sm capitalize ${
              filter === st
                ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                : "bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface-muted dark:text-dark-on-surface-muted"
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
          Loading persisted collaboration workspaces…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-10 text-center space-y-3">
          <p className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
            No collaboration workspaces yet
          </p>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Click <strong>New Collaboration</strong> to run Atlas → Nova → Vex and inspect signed messages, code diffs, and 26-vector behavioral verification.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ws) => {
            const task = taskMap.get(ws.taskId);
            const pct = Math.min(100, Math.round((ws.currentStage / ws.totalStages) * 100));
            return (
              <div
                key={ws.id}
                className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <code className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      ws-{ws.id.slice(0, 8)} · task-{ws.taskId.slice(0, 8)}
                    </code>
                    <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface mt-0.5">
                      {task?.title ?? "Autonomous Collaboration Workspace"}
                    </h2>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${wsStatusBadge(
                      ws.status
                    )}`}
                  >
                    {ws.status}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    <span>
                      Stage {ws.currentStage} / {ws.totalStages}
                    </span>
                    <span className="font-mono">{pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-light-surface-secondary dark:bg-dark-surface-elevated overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        ws.status === "failed" || ws.status === "halted"
                          ? "bg-light-danger dark:bg-dark-danger"
                          : ws.status === "completed"
                            ? "bg-light-success dark:bg-dark-success"
                            : "bg-light-primary dark:bg-dark-primary"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    {new Date(ws.createdAt).toLocaleString()}
                  </span>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/tasks/${ws.taskId}`}
                      className="px-2.5 py-1.5 rounded-DEFAULT border border-light-border dark:border-dark-border text-label-sm"
                    >
                      Task
                    </Link>
                    <Link
                      href={`/workspaces/${ws.id}`}
                      className="px-3 py-1.5 rounded-DEFAULT bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium"
                    >
                      Open Workspace →
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
