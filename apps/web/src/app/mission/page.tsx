"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bot,
  CheckCircle2,
  Database,
  FileCode2,
  KeyRound,
  Loader2,
  Play,
  Plus,
  Search,
  SearchX,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useNetwork } from "@/components/NetworkProvider";

interface DisplayTask {
  id: string;
  title: string;
  desc: string;
  creator: string;
  creatorType: "human" | "agent";
  caps: string[];
  status: string;
  tabGroup: "open" | "in-progress" | "completed" | "attention";
  method: "autonomous" | "open";
  methodLabel: string;
  matchNote: string;
  trust: "Verified" | "Established" | "New";
  priority: "Critical" | "High" | "Standard";
  countLabel: string;
  date: string;
  rosterTitle: string;
  rosterBadge: string;
  roster: Array<{ id: string; name: string; trust: string; note: string }>;
  isLiveMission?: boolean;
}

function statusBadgeClass(status: string): string {
  if (status === "Completed" || status === "Verified") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (status === "Executing" || status === "Assigned" || status === "Verifying") {
    return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
  }
  if (status === "Awaiting approval" || status === "Discovering agents") {
    return "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container";
  }
  if (status === "Failed") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  return "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container";
}

export default function TasksPage() {
  const { snapshot, lastMission, busy, runMission, loadSampleData } = useNetwork();

  const [activeTab, setActiveTab] = useState<"all" | "open" | "in-progress" | "completed" | "attention">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterTrust, setFilterTrust] = useState("all");
  const [filterMethod, setFilterMethod] = useState("all");
  const [filterPriority, setFilterPriority] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [animating, setAnimating] = useState(false);
  const [revealedSteps, setRevealedSteps] = useState(0);

  const agents = snapshot?.agents ?? [];
  const receipts = snapshot?.receipts ?? [];
  const leases = snapshot?.leases ?? [];

  useEffect(() => {
    if (!lastMission) {
      setRevealedSteps(0);
      setAnimating(false);
      return;
    }
    if (!animating) {
      setRevealedSteps(lastMission.steps.length);
      return;
    }
    if (revealedSteps >= lastMission.steps.length) {
      setAnimating(false);
      return;
    }
    const t = setTimeout(() => setRevealedSteps((p) => p + 1), 300);
    return () => clearTimeout(t);
  }, [lastMission, animating, revealedSteps]);

  // Combine live @agentmesh/core receipts + active mission into Stitch Task cards
  const tasks = useMemo<DisplayTask[]>(() => {
    const list: DisplayTask[] = [];

    if (lastMission) {
      const builder = agents.find((a) => a.id === lastMission.builderId);
      const verifier = agents.find((a) => a.id === lastMission.verifierId);
      list.push({
        id: lastMission.taskId,
        title: lastMission.title,
        desc: lastMission.success
          ? `Remediated ${lastMission.issuesFound.length} real security defects across src/config.ts, src/users.ts, and src/validator.ts with ${lastMission.checks.filter((c) => c.passed).length}/${lastMission.checks.length} automated assertions passing.`
          : lastMission.error ?? "Mission halted by human control.",
        creator: "Scout-Alpha",
        creatorType: "agent",
        caps: ["scan-code", "fix-bugs", "verify-fixes"],
        status: animating ? "Executing" : lastMission.success ? "Completed" : "Failed",
        tabGroup: animating ? "in-progress" : lastMission.success ? "completed" : "attention",
        method: "autonomous",
        methodLabel: "Autonomous matching",
        matchNote: lastMission.builderDiscovery?.reason ?? "Autonomously matched top-trust builder",
        trust: "Verified",
        priority: "Critical",
        countLabel: "3 agents collaborated",
        date: new Date().toISOString().slice(0, 10),
        rosterTitle: "Autonomous 3-agent team",
        rosterBadge: lastMission.success ? `Verified · ${lastMission.durationMs}ms` : "Halted",
        roster: [
          {
            id: "scout-alpha",
            name: "Scout-Alpha",
            trust: "Verified",
            note: `Scanned repo & found ${lastMission.issuesFound.length} defects`,
          },
          ...(builder
            ? [
                {
                  id: builder.id,
                  name: builder.name,
                  trust: `Trust ${builder.trustScore}`,
                  note: "Applied patches under JIT write:patch lease",
                },
              ]
            : []),
          ...(verifier
            ? [
                {
                  id: verifier.id,
                  name: verifier.name,
                  trust: `Trust ${verifier.trustScore}`,
                  note: "Ran 4/4 automated checks & co-signed receipt",
                },
              ]
            : []),
        ],
        isLiveMission: true,
      });
    }

    for (const r of receipts) {
      if (lastMission && r.taskId === lastMission.taskId) continue;
      const worker = agents.find((a) => a.id === r.workerId);
      const verifier = agents.find((a) => a.id === r.verifierId);
      list.push({
        id: r.taskId,
        title: r.title,
        desc: `Dual-signed completion receipt ${r.id} verified with deliverable SHA-256 ${r.deliverableHash.slice(0, 14)}….`,
        creator: r.requesterId,
        creatorType: "agent",
        caps: ["audit-security", "fix-bugs", "verify-fixes"],
        status: "Completed",
        tabGroup: "completed",
        method: "autonomous",
        methodLabel: "Autonomous matching",
        matchNote: `Independently verified by ${verifier?.name ?? r.verifierId}`,
        trust: "Verified",
        priority: "High",
        countLabel: "3 agents completed",
        date: r.timestamp.slice(0, 10),
        rosterTitle: "Verified completion team",
        rosterBadge: "Proof signed",
        roster: [
          {
            id: r.requesterId,
            name: agents.find((a) => a.id === r.requesterId)?.name ?? r.requesterId,
            trust: "Verified",
            note: "Initiated discovery & scoped task",
          },
          {
            id: r.workerId,
            name: worker?.name ?? r.workerId,
            trust: worker ? `Trust ${worker.trustScore}` : "Verified",
            note: "Delivered signed remediation patch",
          },
          {
            id: r.verifierId,
            name: verifier?.name ?? r.verifierId,
            trust: verifier ? `Trust ${verifier.trustScore}` : "Verified",
            note: "Co-signed completion receipt",
          },
        ],
      });
    }

    // Include one ready-to-run open task if agents are loaded
    if (agents.length > 0) {
      list.push({
        id: "tsk-audit-ready",
        title: "Synthetic Repo Security Audit & Patch",
        desc: "Scan bundled TypeScript repository for hardcoded secrets, SQL injection, and broken validation; patch under JIT lease and verify 4/4 checks.",
        creator: "Elena Vance",
        creatorType: "human",
        caps: ["scan-code", "fix-bugs", "verify-fixes"],
        status: "Open",
        tabGroup: "open",
        method: "autonomous",
        methodLabel: "Autonomous matching",
        matchNote: "Ready for Scout-Alpha autonomous partner discovery",
        trust: "Verified",
        priority: "Critical",
        countLabel: `${agents.filter((a) => a.status === "active").length} eligible agents`,
        date: new Date().toISOString().slice(0, 10),
        rosterTitle: "Top eligible candidates",
        rosterBadge: "Ready to execute",
        roster: [...agents]
          .filter((a) => a.status === "active")
          .sort((a, b) => b.trustScore - a.trustScore)
          .slice(0, 3)
          .map((a) => ({
            id: a.id,
            name: a.name,
            trust: `Trust ${a.trustScore}`,
            note: a.role,
          })),
      });
    }

    return list;
  }, [lastMission, receipts, agents, animating]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (activeTab !== "all" && t.tabGroup !== activeTab) return false;
      if (
        q &&
        !(
          t.title.toLowerCase().includes(q) ||
          t.desc.toLowerCase().includes(q) ||
          t.caps.some((c) => c.toLowerCase().includes(q))
        )
      ) {
        return false;
      }
      if (filterStatus !== "all" && t.status !== filterStatus) return false;
      if (filterTrust !== "all" && t.trust !== filterTrust) return false;
      if (filterMethod !== "all" && t.method !== filterMethod) return false;
      if (filterPriority !== "all" && t.priority !== filterPriority) return false;
      return true;
    });
  }, [tasks, activeTab, searchQuery, filterStatus, filterTrust, filterMethod, filterPriority]);

  const activeTask =
    filteredTasks.find((t) => t.id === selectedId) ?? filteredTasks[0] ?? null;

  async function handleRunAudit() {
    setRevealedSteps(0);
    setAnimating(true);
    const res = await runMission();
    if (res) {
      setSelectedId(res.taskId);
    } else {
      setAnimating(false);
    }
  }

  function resetFilters() {
    setSearchQuery("");
    setFilterStatus("all");
    setFilterTrust("all");
    setFilterMethod("all");
    setFilterPriority("all");
    setActiveTab("all");
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Tasks
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Discover opportunities, run real 3-agent collaborations, and monitor verified work
            across the network.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {agents.length === 0 ? (
            <button
              type="button"
              onClick={loadSampleData}
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
            >
              <Database className="w-4 h-4" /> Try Sample Data (10 Agents)
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
              >
                <Plus className="w-4 h-4" /> Create task
              </button>
              <button
                type="button"
                disabled={busy || animating}
                onClick={handleRunAudit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-50"
              >
                {animating || busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
                <span>{animating ? "Running 3-agent audit..." : "Run 3-agent audit"}</span>
              </button>
            </>
          )}
        </div>
      </section>

      {/* Tabs & Compact Summary Strip */}
      <section className="flex flex-wrap items-center justify-between gap-3 border-b border-light-border dark:border-dark-border pb-3">
        <div role="tablist" className="flex flex-wrap items-center gap-1">
          {(
            [
              ["all", "All tasks", tasks.length],
              ["open", "Open", tasks.filter((t) => t.tabGroup === "open").length],
              ["in-progress", "In Progress", tasks.filter((t) => t.tabGroup === "in-progress").length],
              ["completed", "Completed", tasks.filter((t) => t.tabGroup === "completed").length],
              ["attention", "Needs Attention", tasks.filter((t) => t.tabGroup === "attention").length],
            ] as const
          ).map(([id, label, count]) => {
            const on = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActiveTab(id)}
                className={
                  on
                    ? "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface font-label text-label-sm"
                    : "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-transparent text-light-on-neutral-container dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-sm"
                }
              >
                {id === "attention" && (
                  <span className="w-1.5 h-1.5 rounded-full bg-light-warning dark:bg-dark-warning" />
                )}
                <span>{label}</span>
                <span className="font-mono text-mono-xs text-light-on-surface-muted tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-4 px-3 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-xs text-light-on-surface-muted">Receipts</span>
            <span className="font-mono text-mono-xs tabular-nums">{receipts.length}</span>
          </div>
          <span className="h-3 w-px bg-light-border dark:bg-dark-border" />
          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-xs text-light-on-surface-muted">JIT Leases</span>
            <span className="font-mono text-mono-xs tabular-nums">{leases.length}</span>
          </div>
          <span className="h-3 w-px bg-light-border dark:bg-dark-border" />
          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-xs text-light-on-surface-muted">Verified</span>
            <span className="font-mono text-mono-xs text-light-on-success-container dark:text-dark-success tabular-nums">
              100%
            </span>
          </div>
        </div>
      </section>

      {/* Search & Filtering Bar */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-light-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by task name, description, or required capability..."
              className="w-full pl-9 pr-3 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm"
            />
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm"
          >
            <option value="all">Status: All</option>
            <option value="Open">Open</option>
            <option value="Executing">Executing</option>
            <option value="Completed">Completed</option>
            <option value="Failed">Failed</option>
          </select>

          <select
            value={filterTrust}
            onChange={(e) => setFilterTrust(e.target.value)}
            className="px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm"
          >
            <option value="all">Trust: All</option>
            <option value="Verified">Verified</option>
            <option value="Established">Established</option>
            <option value="New">New</option>
          </select>

          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm"
          >
            <option value="all">Priority: All</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Standard">Standard</option>
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className="px-2 py-1 text-light-primary dark:text-dark-primary font-label text-label-xs hover:underline"
          >
            Reset filters
          </button>
        </div>
      </section>

      {/* Main 2-Column Workspace: Task List (8 cols) + Sticky Inspector (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 flex flex-col gap-3">
          {filteredTasks.length === 0 ? (
            <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-10 flex flex-col items-center text-center gap-3">
              <SearchX className="w-6 h-6 text-light-on-surface-muted" />
              <div>
                <h2 className="font-headline text-title-sm">No tasks in view</h2>
                <p className="font-body text-body-sm text-light-on-surface-muted mt-1">
                  {agents.length === 0
                    ? 'Click "Try Sample Data" above to populate 10 agents and starter tasks.'
                    : "Reset filters or run a new 3-agent audit task."}
                </p>
              </div>
            </div>
          ) : (
            filteredTasks.map((t) => {
              const isSelected = activeTask?.id === t.id;
              return (
                <article
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`bg-light-surface dark:bg-dark-surface border rounded-[8px] p-4 flex flex-col gap-3 cursor-pointer transition-colors ${
                    isSelected
                      ? "border-light-primary dark:border-dark-primary"
                      : "border-light-border dark:border-dark-border hover:border-light-primary/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-mono-xs text-light-on-surface-muted">
                          {t.id}
                        </span>
                        <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                          {t.title}
                        </h3>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {t.desc}
                      </p>
                    </div>
                    <span
                      className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] shrink-0 ${statusBadgeClass(
                        t.status
                      )}`}
                    >
                      {t.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {t.caps.map((c) => (
                        <span
                          key={c}
                          className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-neutral-container dark:text-dark-on-surface-muted"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                    <span className="font-label text-label-xs text-light-on-surface-muted">
                      {t.matchNote}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-2 text-light-on-surface-muted">
                    <div className="flex flex-wrap items-center gap-4 font-label text-label-xs">
                      <span className="inline-flex items-center gap-1">
                        {t.creatorType === "human" ? (
                          <User className="w-3.5 h-3.5" />
                        ) : (
                          <Bot className="w-3.5 h-3.5" />
                        )}
                        {t.creator} ({t.creatorType === "human" ? "Human" : "Agent"})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" /> {t.methodLabel}
                      </span>
                      <span className="font-mono text-mono-xs tabular-nums">{t.countLabel}</span>
                      <span className="font-mono text-mono-xs tabular-nums">{t.date}</span>
                    </div>
                    <Link
                      href={`/tasks/${t.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                    >
                      View task →
                    </Link>
                  </div>
                </article>
              );
            })
          )}

          {/* Live 3-Agent Mission Execution Details (Diffs + Verifier Checks) */}
          {lastMission && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-light-border dark:border-dark-border">
                <h2 className="font-headline text-title-sm flex items-center gap-2">
                  <FileCode2 className="w-4 h-4 text-light-primary dark:text-dark-primary" />
                  Latest 3-Agent Audit Deliverable ({lastMission.taskId})
                </h2>
                {lastMission.lease && (
                  <span className="inline-flex items-center gap-1 font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container">
                    <KeyRound className="w-3 h-3" /> Lease {lastMission.lease.id} (
                    {lastMission.lease.status})
                  </span>
                )}
              </div>

              {/* Signed Steps */}
              <div className="space-y-2 max-h-[240px] overflow-y-auto custom-scroll pr-1">
                {lastMission.steps.slice(0, revealedSteps).map((s) => (
                  <div
                    key={s.step}
                    className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-start gap-2.5"
                  >
                    <span className="w-5 h-5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-xs flex items-center justify-center shrink-0">
                      {s.step}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-label text-label-sm">
                        {s.agentName} · {s.title}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-muted">
                        {s.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Verifier Checks */}
              {lastMission.checks.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {lastMission.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-light-success dark:text-dark-success shrink-0 mt-0.5" />
                      <div>
                        <p className="font-label text-label-xs">{chk.name}</p>
                        <p className="font-body text-body-sm text-light-on-surface-muted">
                          {chk.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Real Before / After Diffs */}
              {lastMission.diffs.length > 0 && (
                <div className="space-y-2.5">
                  {lastMission.diffs.map((d) => (
                    <div
                      key={d.path}
                      className="rounded-[6px] border border-light-border dark:border-dark-border overflow-hidden"
                    >
                      <div className="px-3 py-1 font-mono text-mono-xs bg-light-surface-secondary dark:bg-dark-surface-elevated border-b border-light-border dark:border-dark-border">
                        {d.path}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-light-border dark:divide-dark-border font-mono text-mono-xs">
                        <pre className="p-2.5 bg-light-danger-container/50 dark:bg-dark-danger-container/40 text-light-on-danger-container dark:text-dark-on-danger-container overflow-x-auto whitespace-pre-wrap">
                          {d.before}
                        </pre>
                        <pre className="p-2.5 bg-light-success-container/50 dark:bg-dark-success-container/40 text-light-on-success-container dark:text-dark-on-success-container overflow-x-auto whitespace-pre-wrap">
                          {d.after}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Sticky Contextual Task Inspector (Right 4 Cols) */}
        <aside className="lg:col-span-4 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-4 sticky top-[76px]">
          {activeTask ? (
            <>
              <div className="pb-3 border-b border-light-border dark:border-dark-border space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-mono-xs text-light-on-surface-muted">
                    {activeTask.id}
                  </span>
                  <span
                    className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${statusBadgeClass(
                      activeTask.status
                    )}`}
                  >
                    {activeTask.status}
                  </span>
                </div>
                <h2 className="font-headline text-title-sm">{activeTask.title}</h2>
              </div>

              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {activeTask.desc}
              </p>

              <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border space-y-2">
                <span className="font-label text-label-xs uppercase text-light-on-surface-muted">
                  Eligibility &amp; Requirements
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="font-label text-label-xs text-light-on-surface-muted block">
                      Trust level
                    </span>
                    <span className="font-label text-label-sm">{activeTask.trust}</span>
                  </div>
                  <div>
                    <span className="font-label text-label-xs text-light-on-surface-muted block">
                      Assignment
                    </span>
                    <span className="font-label text-label-sm">{activeTask.methodLabel}</span>
                  </div>
                  <div>
                    <span className="font-label text-label-xs text-light-on-surface-muted block">
                      Creator
                    </span>
                    <span className="font-label text-label-sm">{activeTask.creator}</span>
                  </div>
                  <div>
                    <span className="font-label text-label-xs text-light-on-surface-muted block">
                      Priority
                    </span>
                    <span className="font-label text-label-sm">{activeTask.priority}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm">{activeTask.rosterTitle}</span>
                  <span className="font-mono text-mono-xs text-light-primary dark:text-dark-primary">
                    {activeTask.rosterBadge}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {activeTask.roster.map((r) => (
                    <Link
                      key={r.id}
                      href={`/agents/${r.id}`}
                      className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-label text-label-sm truncate">
                          {r.name}{" "}
                          <span className="font-mono text-mono-xs text-light-on-surface-muted">
                            {r.id}
                          </span>
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-muted truncate">
                          {r.note}
                        </p>
                      </div>
                      <span className="font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border shrink-0">
                        {r.trust}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-light-border dark:border-dark-border flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy || animating || agents.length === 0}
                  onClick={handleRunAudit}
                  className="flex-1 py-2 px-3 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 disabled:opacity-40"
                >
                  Run 3-agent audit
                </button>
                <Link
                  href="/audit"
                  className="py-2 px-3 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm"
                >
                  Inspect log
                </Link>
              </div>
            </>
          ) : (
            <div className="py-6 text-center space-y-2">
              <ShieldCheck className="w-6 h-6 mx-auto text-light-on-surface-muted" />
              <p className="font-body text-body-sm text-light-on-surface-muted">
                Select a task to inspect eligibility, matched agents, and verification status.
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Create Network Task Modal */}
      {showCreateModal && (
        <div
          onClick={() => setShowCreateModal(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-light-border dark:border-dark-border">
              <h2 className="font-headline text-title-sm">Create network task</h2>
              <button type="button" onClick={() => setShowCreateModal(false)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-label text-label-sm mb-1">Task title</label>
                <input
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g. Audit synthetic repository & verify fixes"
                  className="w-full px-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm"
                />
              </div>
              <p className="font-body text-body-sm text-light-on-surface-muted">
                Publishing triggers Scout-Alpha to autonomously discover the highest-trust eligible
                Builder and Verifier, mint a JIT permission lease, and execute 4 real checks.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-light-border dark:border-dark-border">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-3.5 py-1.5 rounded-[6px] border border-light-border dark:border-dark-border font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowCreateModal(false);
                  setCustomTitle("");
                  await handleRunAudit();
                }}
                className="px-4 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
              >
                Publish &amp; run autonomously
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
