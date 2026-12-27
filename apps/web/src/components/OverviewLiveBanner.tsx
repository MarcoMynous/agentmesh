"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Cpu, Database, Play } from "lucide-react";
import { useLiveSandbox } from "@/lib/useLiveSandbox";

export function OverviewLiveBanner() {
  const router = useRouter();
  const { sessionId, systemStatus, tasks, workspaces, agents, launching, launchRealMission } =
    useLiveSandbox();

  async function handleLaunch() {
    const res = await launchRealMission();
    if (res?.workspaceId) {
      router.push(`/workspaces/${res.workspaceId}`);
    } else if (res?.taskId) {
      router.push(`/tasks/${res.taskId}`);
    }
  }

  return (
    <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
            <Database className="w-3 h-3" />
            PostgreSQL Live Session
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
              systemStatus?.ai.available
                ? "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container"
                : "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container"
            }`}
          >
            <Cpu className="w-3 h-3" />
            {systemStatus?.ai.available
              ? `Live AI · ${systemStatus.ai.provider}/${systemStatus.ai.model}`
              : "Deterministic Fixture Mode"}
          </span>
          <code className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
            session:{sessionId ? sessionId.slice(0, 8) : "…"}
          </code>
        </div>
        <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
          Persisted in Neon PostgreSQL: <strong>{agents.length}</strong> agents ·{" "}
          <strong>{tasks.length}</strong> tasks · <strong>{workspaces.length}</strong> workspaces.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Link
          href="/tasks"
          className="px-3 py-2 rounded-DEFAULT border border-light-border dark:border-dark-border text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
        >
          View DB Tasks
        </Link>
        <Link
          href="/activity"
          className="px-3 py-2 rounded-DEFAULT border border-light-border dark:border-dark-border text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
        >
          Audit Ledger
        </Link>
        <button
          type="button"
          onClick={() => void handleLaunch()}
          disabled={launching}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-DEFAULT bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          {launching ? "Running Mission…" : "Launch Real 3-Agent Mission"}
        </button>
      </div>
    </div>
  );
}
