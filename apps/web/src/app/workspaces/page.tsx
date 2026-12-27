"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Database, History, Layers, Plus, Search } from "lucide-react";
import { useNetwork } from "@/components/NetworkProvider";

interface WorkspaceCardItem {
  id: string;
  taskId: string;
  title: string;
  objective: string;
  category: "executing" | "verifying" | "approval" | "completed" | "failed";
  statusLabel: string;
  statusType: "established" | "warning" | "success";
  completedStages: number;
  totalStages: number;
  stageLabel: string;
  agents: Array<{ id: string; initials: string; name: string; verified: boolean }>;
  recentActivity: string;
  intervention: string | null;
  primaryAction: string;
  primaryHref: string;
  secondaryAction: string;
  secondaryHref: string;
}

function badgeClass(type: WorkspaceCardItem["statusType"]) {
  if (type === "success") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (type === "warning") {
    return "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container";
  }
  return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
}

export default function WorkspacesPage() {
  const { snapshot, attackReports, busy, loadSampleData } = useNetwork();
  const [filter, setFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const agents = snapshot?.agents ?? [];
  const receipts = snapshot?.receipts ?? [];
  const leases = snapshot?.leases ?? [];

  const getAgentChip = (id: string) => {
    const a = agents.find((x) => x.id === id);
    const name = a?.name ?? id;
    return {
      id,
      name,
      initials: name.slice(0, 2).toUpperCase(),
      verified: (a?.trustScore ?? 0) >= 85,
    };
  };

  const workspaces = useMemo<WorkspaceCardItem[]>(() => {
    const items: WorkspaceCardItem[] = [];

    // Active JIT Leases -> Needs approval / Executing cards
    for (const l of leases.filter((x) => x.status === "active")) {
      const aChip = getAgentChip(l.agentId);
      items.push({
        id: `ws-${l.id.slice(-4)}`,
        taskId: l.taskId,
        title: `Active JIT Lease · ${l.scopes.join(", ")}`,
        objective: `Scoped permission lease ${l.id} active for ${aChip.name} on task ${l.taskId}.`,
        category: "approval",
        statusLabel: "Needs approval",
        statusType: "warning",
        completedStages: 3,
        totalStages: 6,
        stageLabel: "Execution · Lease active",
        agents: [getAgentChip("scout-alpha"), aChip],
        recentActivity: `Issued JIT lease ${l.id} for [${l.scopes.join(", ")}]`,
        intervention: `Active JIT permission lease: ${aChip.name} holds temporary [${l.scopes.join(", ")}] scope until task completion or human revocation.`,
        primaryAction: "Open live workspace",
        primaryHref: `/workspaces/ws-${l.id.slice(-4)}`,
        secondaryAction: "View task",
        secondaryHref: `/tasks/${l.taskId}`,
      });
    }

    // Revoked leases or Bad Work attack -> Stopped / Blocked card
    const badWork = attackReports["bad-work"];
    if (badWork) {
      items.push({
        id: "ws-badwork",
        taskId: "task-badwork",
        title: "Bad Work Defense & Auto-Recovery",
        objective:
          "Lazy-Coder submitted deceptive '// FIXED' patches leaving vulnerabilities intact; Verifier-Vex halted execution and Scout recovered.",
        category: "failed",
        statusLabel: "Stopped · Blocked",
        statusType: "warning",
        completedStages: 4,
        totalStages: 6,
        stageLabel: "Halted at Verification",
        agents: [getAgentChip(badWork.attackerId), getAgentChip("verifier-vex")],
        recentActivity: `Slashed ${badWork.attackerName} (${badWork.reputationBefore} → ${badWork.reputationAfter})`,
        intervention: badWork.howNetworkResponded,
        primaryAction: "View attack report",
        primaryHref: "/attacks",
        secondaryAction: "Audit log",
        secondaryHref: "/audit",
      });
    }

    // Verified dual-signed receipts -> Completed workspaces
    for (const r of receipts) {
      items.push({
        id: `ws-${r.id.slice(-4)}`,
        taskId: r.taskId,
        title: r.title,
        objective: `Completed multi-agent collaboration with deliverable digest ${r.deliverableHash.slice(0, 16)}…`,
        category: "completed",
        statusLabel: "Completed",
        statusType: "success",
        completedStages: 6,
        totalStages: 6,
        stageLabel: `Verified · Receipt #${r.id}`,
        agents: [
          getAgentChip(r.requesterId),
          getAgentChip(r.workerId),
          getAgentChip(r.verifierId),
        ],
        recentActivity: `Verifier co-signed receipt ${r.id}`,
        intervention: null,
        primaryAction: "Open workspace",
        primaryHref: `/workspaces/ws-${r.id.slice(-4)}`,
        secondaryAction: "View task",
        secondaryHref: `/tasks/${r.taskId}`,
      });
    }

    return items;
  }, [leases, receipts, attackReports, agents]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspaces.filter((w) => {
      if (filter !== "all" && w.category !== filter) return false;
      if (
        q &&
        !(
          w.title.toLowerCase().includes(q) ||
          w.id.toLowerCase().includes(q) ||
          w.taskId.toLowerCase().includes(q) ||
          w.agents.some((a) => a.name.toLowerCase().includes(q))
        )
      ) {
        return false;
      }
      return true;
    });
  }, [workspaces, filter, searchQuery]);

  const activeCount = workspaces.filter(
    (w) => w.category === "executing" || w.category === "verifying" || w.category === "approval"
  ).length;
  const attentionCount = workspaces.filter(
    (w) => w.category === "approval" || w.category === "failed"
  ).length;
  const completedCount = workspaces.filter((w) => w.category === "completed").length;

  return (
    <div className="flex flex-col gap-5">
      {/* Header & 3 Compact Summary Indicators */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Workspaces
            </h1>
            <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
              Monitor autonomous teams, active JIT permission leases, and verified deliverables.
            </p>
          </div>
          <Link
            href="/mission"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
          >
            <Plus className="w-4 h-4" /> New task
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-xs uppercase text-light-on-surface-muted">
                Active workspaces
              </span>
              <span className="font-kpi text-kpi-value tabular-nums">{activeCount}</span>
            </div>
            <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
              Executing &amp; Leases
            </span>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-warning dark:border-dark-warning rounded-[8px] p-4 flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-xs uppercase text-light-on-surface-muted">
                Requiring human attention
              </span>
              <span className="font-kpi text-kpi-value tabular-nums">{attentionCount}</span>
            </div>
            <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container">
              Approval / Blocked
            </span>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-xs uppercase text-light-on-surface-muted">
                Completed workspaces
              </span>
              <span className="font-kpi text-kpi-value tabular-nums">{completedCount}</span>
            </div>
            <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              Verified receipts
            </span>
          </div>
        </div>
      </section>

      {/* Filter Bar & Search */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1" role="tablist">
          {[
            ["all", `All workspaces (${workspaces.length})`],
            ["approval", "Needs approval"],
            ["completed", "Completed"],
            ["failed", "Failed or stopped"],
          ].map(([key, label]) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(key)}
                className={
                  active
                    ? "px-3 py-1 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                    : "px-3 py-1 rounded-[4px] text-light-on-surface-muted dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated font-label text-label-sm"
                }
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-[260px]">
          <Search className="w-4 h-4 text-light-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search workspace, task, or agent..."
            className="w-full pl-9 pr-3 py-1.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm"
          />
        </div>
      </section>

      {/* Two-Column Workspace Cards Grid */}
      {filtered.length === 0 ? (
        <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-10 flex flex-col items-center text-center gap-3">
          <div className="w-10 h-10 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border flex items-center justify-center text-light-on-surface-muted">
            <Layers className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md">
            <h2 className="font-headline text-title-sm">No active workspaces</h2>
            <p className="font-body text-body-sm text-light-on-surface-muted">
              {agents.length === 0
                ? 'Load the 10-agent sample dataset ("Try Sample Data") or run a 3-agent task to launch collaboration workspaces.'
                : "No collaboration workspaces match your current filter."}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {agents.length === 0 ? (
              <button
                type="button"
                disabled={busy}
                onClick={loadSampleData}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
              >
                <Database className="w-4 h-4" /> Try Sample Data (10 Agents)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setFilter("all");
                  setSearchQuery("");
                }}
                className="px-3.5 py-1.5 rounded-[6px] border border-light-border dark:border-dark-border font-label text-label-sm"
              >
                Clear filters
              </button>
            )}
            <Link
              href="/mission"
              className="px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
            >
              Run 3-agent task
            </Link>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((w) => {
            const cardBorder = w.intervention
              ? "border-light-warning dark:border-dark-warning"
              : "border-light-border dark:border-dark-border";
            const primaryBtnCls = w.intervention
              ? "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container border border-light-warning dark:border-dark-warning"
              : "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary";

            return (
              <article
                key={w.id}
                className={`bg-light-surface dark:bg-dark-surface border ${cardBorder} rounded-[8px] p-5 flex flex-col justify-between gap-4`}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-mono text-mono-xs text-light-on-surface-muted">
                        <span>{w.id}</span>
                        <span>·</span>
                        <span>{w.taskId}</span>
                      </div>
                      <h2 className="font-headline text-title-sm truncate mt-0.5">{w.title}</h2>
                    </div>
                    <span
                      className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] shrink-0 ${badgeClass(
                        w.statusType
                      )}`}
                    >
                      {w.statusLabel}
                    </span>
                  </div>

                  <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    {w.objective}
                  </p>

                  {w.intervention && (
                    <div className="p-2.5 rounded-[6px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <p className="font-body text-body-sm">{w.intervention}</p>
                    </div>
                  )}

                  {/* 6-Segment Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-xs">{w.stageLabel}</span>
                      <span className="font-mono text-mono-xs text-light-on-surface-muted tabular-nums">
                        {w.completedStages} / {w.totalStages} stages
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: w.totalStages }, (_, i) => {
                        const filled = i < w.completedStages;
                        const fillCls =
                          w.statusType === "success"
                            ? "bg-light-success dark:bg-dark-success"
                            : w.statusType === "warning" && i === w.completedStages - 1
                              ? "bg-light-warning dark:bg-dark-warning"
                              : "bg-light-primary dark:bg-dark-primary";
                        return (
                          <span
                            key={i}
                            className={`h-1.5 flex-1 rounded-[2px] ${
                              filled
                                ? fillCls
                                : "bg-light-surface-secondary dark:bg-dark-surface-elevated"
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Agent Avatar Chips */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {w.agents.map((a) => (
                        <Link
                          key={a.id}
                          href={`/agents/${a.id}`}
                          className="inline-flex items-center gap-1.5 px-1.5 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border hover:border-light-primary"
                        >
                          <span className="w-5 h-5 rounded-[3px] bg-light-surface-secondary dark:bg-dark-surface-elevated flex items-center justify-center font-mono text-[10px]">
                            {a.initials}
                          </span>
                          <span className="font-label text-label-xs">{a.name}</span>
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              a.verified
                                ? "bg-light-success dark:bg-dark-success"
                                : "bg-light-primary dark:bg-dark-primary"
                            }`}
                          />
                        </Link>
                      ))}
                    </div>
                    <span className="font-mono text-mono-xs text-light-on-surface-muted tabular-nums">
                      {w.agents.length} agents
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-light-border dark:border-dark-border flex flex-col gap-3">
                  <div className="flex items-center gap-1.5 text-light-on-surface-muted">
                    <History className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-body text-body-sm truncate">{w.recentActivity}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={w.primaryHref}
                      className={`px-3 py-1.5 rounded-[6px] font-label text-label-sm hover:opacity-90 ${primaryBtnCls}`}
                    >
                      {w.primaryAction}
                    </Link>
                    <Link
                      href={w.secondaryHref}
                      className="px-3 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm"
                    >
                      {w.secondaryAction}
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
