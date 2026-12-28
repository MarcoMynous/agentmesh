"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  Play,
  RefreshCw,
  ShieldAlert,
  StopCircle,
  Users,
} from "lucide-react";
import { useLiveSandbox } from "@/lib/useLiveSandbox";

function statusBadgeClass(status: string): string {
  if (status === "completed") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (status === "executing" || status === "verifying" || status === "discovering" || status === "assigned") {
    return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
  }
  if (status === "failed" || status === "stopped") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  return "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container";
}

export default function TasksPage() {
  const router = useRouter();
  const {
    sessionId,
    systemStatus,
    tasks,
    workspaces,
    agents,
    loading,
    launching,
    error,
    refresh,
    seedNetwork,
    launchRealMission,
  } = useLiveSandbox();

  const [lastLaunchInfo, setLastLaunchInfo] = useState<{
    taskId: string;
    workspaceId?: string;
    status: string;
    dispatchedTo?: string;
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("all");

  const filteredTasks = tasks.filter((t) =>
    statusFilter === "all" ? true : t.status === statusFilter
  );

  async function handleLaunch(opts?: {
    requireHumanApproval?: boolean;
    injectBadPatch?: boolean;
    simulateInterruption?: boolean;
    requestedMode?: "auto" | "live_ai" | "deterministic_fixture";
  }) {
    const res = await launchRealMission(opts);
    if (res) {
      setLastLaunchInfo(res);
      if (res.workspaceId) {
        router.push(`/workspaces/${res.workspaceId}`);
      } else {
        router.push(`/tasks/${res.taskId}`);
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Tasks
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              PostgreSQL Session-Scoped
            </span>
            {systemStatus && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                  systemStatus.ai.available
                    ? "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container"
                    : "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container"
                }`}
              >
                <Cpu className="w-3 h-3" />
                {systemStatus.ai.available
                  ? `Live AI · ${systemStatus.ai.provider}/${systemStatus.ai.model}`
                  : "Deterministic Fixture Mode"}
              </span>
            )}
          </div>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Launch and monitor genuine database-backed three-agent collaborations (Atlas → Nova → Vex) with weighted discovery and 26-vector behavioral verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading || launching}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {agents.length < 10 && (
            <button
              type="button"
              onClick={() => void seedNetwork()}
              disabled={launching}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              Seed 10 Agents
            </button>
          )}

          <Link
            href="/tasks/new"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated transition-colors"
          >
            New Custom Task
          </Link>

          <button
            type="button"
            onClick={() => void handleLaunch({ requireHumanApproval: true })}
            disabled={launching}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-label-md font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <Play className="w-3.5 h-3.5" />
            {launching ? "Running…" : "Launch with Approval Gate"}
          </button>

          <button
            type="button"
            onClick={() => void handleLaunch()}
            disabled={launching}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <Play className="w-3.5 h-3.5" />
            {launching ? "Running Mission..." : "Launch 3-Agent Mission"}
          </button>
        </div>
      </div>

      {/* Session & Execution Control Strip */}
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-body-sm">
          <div>
            <span className="text-light-on-surface-muted dark:text-dark-on-surface-muted">Session: </span>
            <code className="font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface">
              {sessionId ? `${sessionId.slice(0, 12)}…` : "Initializing…"}
            </code>
          </div>
          <div>
            <span className="text-light-on-surface-muted dark:text-dark-on-surface-muted">Agents: </span>
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              {agents.length} registered
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-muted dark:text-dark-on-surface-muted">Tasks: </span>
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              {tasks.length} persisted
            </span>
          </div>
          <div>
            <span className="text-light-on-surface-muted dark:text-dark-on-surface-muted">Worker: </span>
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              {systemStatus?.workerConfigured ? "Dedicated Worker Configured" : "Serverless Bounded Fallback"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleLaunch({ injectBadPatch: true })}
            disabled={launching}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-light-danger/40 dark:border-dark-danger/40 bg-light-danger-container/60 dark:bg-dark-danger-container/40 text-light-on-danger-container dark:text-dark-on-danger-container text-label-sm hover:opacity-90 disabled:opacity-50"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Test Bad-Patch Rejection
          </button>
          <button
            type="button"
            onClick={() => void handleLaunch({ simulateInterruption: true })}
            disabled={launching}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-light-warning/40 dark:border-dark-warning/40 bg-light-warning-container/60 dark:bg-dark-warning-container/40 text-light-on-warning-container dark:text-dark-on-warning-container text-label-sm hover:opacity-90 disabled:opacity-50"
          >
            <StopCircle className="w-3.5 h-3.5" />
            Test Interruption
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-light-danger/40 dark:border-dark-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-3.5 text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {lastLaunchInfo && (
        <div className="rounded-lg border border-light-success/40 dark:border-dark-success/40 bg-light-success-container dark:bg-dark-success-container p-3.5 text-body-sm text-light-on-success-container dark:text-dark-on-success-container flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Mission <code className="font-mono">{lastLaunchInfo.taskId.slice(0, 8)}</code> finished with status{" "}
              <strong>{lastLaunchInfo.status}</strong> ({lastLaunchInfo.dispatchedTo ?? "worker"}).
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link href={`/tasks/${lastLaunchInfo.taskId}`} className="underline font-medium">
              View Task Details →
            </Link>
            {lastLaunchInfo.workspaceId && (
              <Link href={`/workspaces/${lastLaunchInfo.workspaceId}`} className="underline font-medium">
                Open Workspace →
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        {["all", "completed", "executing", "verifying", "failed", "stopped", "open"].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-full text-label-sm capitalize transition-colors ${
              statusFilter === st
                ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                : "bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Persisted Tasks List */}
      {loading ? (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
          Loading database-backed tasks for your isolated sandbox session…
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-10 text-center space-y-3">
          <p className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
            No database-backed tasks in this session yet
          </p>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-md mx-auto">
            Click <strong>Launch 3-Agent Mission</strong> to seed the 10 controlled agents, run deterministic weighted discovery, apply a validated repository-audit remediation, and verify all 26 behavioral test vectors.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => void handleLaunch()}
              disabled={launching}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-md font-medium"
            >
              <Play className="w-3.5 h-3.5" />
              Launch First Real Mission
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => {
            const linkedWs = workspaces.find((w) => w.taskId === task.id);
            return (
              <div
                key={task.id}
                className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-light-primary/50 dark:hover:border-dark-primary/50 transition-colors"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="font-mono text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {task.id.slice(0, 8)}
                    </code>
                    <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      {task.title}
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${statusBadgeClass(
                        task.status
                      )}`}
                    >
                      {task.status}
                    </span>
                  </div>
                  <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    {task.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    {task.requiredCapabilities.map((cap) => (
                      <span
                        key={cap}
                        className="px-2 py-0.5 rounded-xs bg-light-surface-secondary dark:bg-dark-surface-elevated font-mono text-[11px]"
                      >
                        {cap}
                      </span>
                    ))}
                    <span>• Created {new Date(task.createdAt).toLocaleString()}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    href={`/tasks/${task.id}`}
                    className="px-3.5 py-1.5 rounded-full border border-light-border dark:border-dark-border text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                  >
                    Inspect Discovery & Task
                  </Link>
                  {linkedWs && (
                    <Link
                      href={`/workspaces/${linkedWs.id}`}
                      className="px-3.5 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium"
                    >
                      Open Workspace →
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
