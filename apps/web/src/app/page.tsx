"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bot,
  CheckCircle2,
  ClipboardList,
  Database,
  Plus,
  Power,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  X,
} from "lucide-react";
import type { AgentProfile, Capability, PermissionScope } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";
import { TopologyGraph, getAgentTier } from "@/components/TopologyGraph";
import { OverviewLiveBanner } from "@/components/OverviewLiveBanner";

const ALL_CAPABILITIES: Capability[] = [
  "scan-code",
  "fix-bugs",
  "verify-fixes",
  "audit-security",
  "coordinate",
];

const ALL_PERMISSIONS: PermissionScope[] = [
  "read:repo",
  "write:patch",
  "run:checks",
  "discover:agents",
  "sign:receipt",
];

interface ApprovalItem {
  id: string;
  title: string;
  agent: string;
  detail: string;
}

const DEFAULT_APPROVALS: ApprovalItem[] = [
  {
    id: "apr-1",
    title: "JIT write:patch lease renewal",
    agent: "Builder-Nova",
    detail: "Extend scoped write:patch lease for synthetic repo remediation.",
  },
  {
    id: "apr-2",
    title: "Cross-org verification relay",
    agent: "Verifier-Kestrel",
    detail: "Share signed compliance receipt hash with org-secops.",
  },
];

export default function OverviewPage() {
  const router = useRouter();
  const {
    snapshot,
    chainVerification,
    busy,
    theme,
    setAgentStatus,
    setEmergencyStop,
    registerAgent,
    loadSampleData,
    runMission,
  } = useNetwork();

  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [inspectAgentId, setInspectAgentId] = useState<string | null>(null);
  const [showRegister, setShowRegister] = useState(false);
  const [approvals, setApprovals] = useState<ApprovalItem[]>(DEFAULT_APPROVALS);
  const [tableTab, setTableTab] = useState<"collaborations" | "agents">("collaborations");

  // Register modal state
  const [name, setName] = useState("");
  const [role, setRole] = useState("Specialist Patch Agent");
  const [owner, setOwner] = useState("org-community");
  const [initialTrust, setInitialTrust] = useState(76);
  const [caps, setCaps] = useState<Capability[]>(["fix-bugs"]);
  const [perms, setPerms] = useState<PermissionScope[]>(["read:repo", "write:patch"]);

  const agents = snapshot?.agents ?? [];
  const receipts = snapshot?.receipts ?? [];
  const leases = snapshot?.leases ?? [];
  const auditEntries = [...(snapshot?.auditLog ?? [])].reverse();
  const emergencyStopped = snapshot?.globalEmergencyStop ?? false;

  const activeAgentsCount = agents.filter((a) => a.status === "active").length;
  const activeLeasesCount = leases.filter((l) => l.status === "active").length;
  const attackEvents = auditEntries.filter((e) => e.category === "attack");
  const latestAttack = attackEvents[0];

  const inspectedAgent: AgentProfile | null =
    agents.find((a) => a.id === inspectAgentId) ?? null;

  const toggleCap = (c: Capability) =>
    setCaps((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  const togglePerm = (p: PermissionScope) =>
    setPerms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await registerAgent({
      name: name.trim(),
      role: role.trim() || "Custom Agent",
      description: `Registered via AgentMesh console by ${owner}.`,
      owner: owner.trim() || "org-custom",
      capabilities: caps.length ? caps : ["fix-bugs"],
      permissions: perms.length ? perms : ["read:repo"],
      initialTrust,
    });
    if (ok) {
      setName("");
      setShowRegister(false);
    }
  }

  async function handleCreateTask() {
    if (agents.length === 0) {
      await loadSampleData();
    }
    await runMission();
    router.push("/mission");
  }

  return (
    <>
      {/* Page Title & Primary Actions */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-2xl">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Network overview
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Real-time topology, active multi-agent collaborations, and human oversight gates across
            the mesh.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/register"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>Register agent</span>
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={handleCreateTask}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Create task</span>
          </button>
        </div>
      </section>

      {/* Live Database-Backed Collaboration & Execution Mode Banner */}
      <OverviewLiveBanner />

      {/* Empty Workspace Banner */}
      {agents.length === 0 && (
        <section className="rounded-[8px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Clean workspace (0 agents registered)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted mt-0.5">
              Load our 10-agent sample network (2 Scouts, 3 Builders, 2 Verifiers, 2 Ops, 1 Canary)
              with real Ed25519 keys, or register your first agent manually.
            </p>
          </div>
          <button
            type="button"
            onClick={loadSampleData}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 shrink-0"
          >
            <Database className="w-4 h-4" />
            <span>Try Sample Data (10 Agents)</span>
          </button>
        </section>
      )}

      {/* 4 Compact KPI Cards */}
      <section aria-label="Network summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Active agents
            </span>
            <Bot className="w-4 h-4 text-light-on-surface-muted dark:text-dark-on-surface-muted" />
          </header>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {activeAgentsCount}
            </span>
            <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container tabular-nums">
              {agents.length} total
            </span>
          </div>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              JIT permission leases
            </span>
            <ClipboardList className="w-4 h-4 text-light-on-surface-muted dark:text-dark-on-surface-muted" />
          </header>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {leases.length}
            </span>
            <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container tabular-nums">
              {activeLeasesCount} active
            </span>
          </div>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Verified work
            </span>
            <ShieldCheck className="w-4 h-4 text-light-on-surface-muted dark:text-dark-on-surface-muted" />
          </header>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {receipts.filter((r) => r.verified).length}
            </span>
            <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container tabular-nums">
              100% signed
            </span>
          </div>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Security incidents
            </span>
            <ShieldAlert className="w-4 h-4 text-light-on-surface-muted dark:text-dark-on-surface-muted" />
          </header>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {attackEvents.length}
            </span>
            <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container tabular-nums">
              {attackEvents.length} blocked
            </span>
          </div>
        </article>
      </section>

      {/* Focal Point: Network Topology (8 cols) + Live Activity Stream (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 flex flex-col">
          <TopologyGraph
            agents={agents}
            receipts={receipts}
            theme={theme}
            selectedAgentId={selectedAgentId}
            onSelectAgent={setSelectedAgentId}
            onInspectAgent={(id) => router.push(`/agents/${id}`)}
            onToggleKillSwitch={(agent) =>
              setAgentStatus(agent.id, agent.status === "active" ? "paused" : "active")
            }
            busy={busy}
          />
        </div>

        {/* Live Activity Stream (Contained Scroll) */}
        <div className="lg:col-span-4 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col max-h-[435px]">
          <header className="shrink-0 px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2">
            <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Live activity
            </h2>
            <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
              UTC stream
            </span>
          </header>
          <ol className="flex-1 overflow-y-auto custom-scroll divide-y divide-light-border dark:divide-dark-border">
            {auditEntries.slice(0, 20).map((entry) => {
              const dotColor =
                entry.category === "attack"
                  ? "bg-light-danger dark:bg-dark-danger"
                  : entry.category === "human_control" || entry.category === "lease"
                    ? "bg-light-warning dark:bg-dark-warning"
                    : entry.category === "teamwork" || entry.category === "trust"
                      ? "bg-light-success dark:bg-dark-success"
                      : entry.category === "discovery"
                        ? "bg-light-established dark:bg-dark-established"
                        : "bg-light-neutral-badge dark:bg-dark-neutral-badge";

              return (
                <li key={entry.id} className="px-4 py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`} />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                        {entry.action.replace(/_/g, " ")}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted line-clamp-2">
                        {entry.reason}
                      </span>
                    </div>
                  </div>
                  <time className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums shrink-0">
                    {new Date(entry.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: false,
                    })}
                  </time>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Bottom Row: Active Collaborations / Agent Table (8 cols) + Human Oversight & Security (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Table Card */}
        <div className="lg:col-span-8 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] overflow-hidden">
          <header className="px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTableTab("collaborations")}
                className={`px-2.5 py-1 rounded-[4px] font-headline text-title-sm transition-colors ${
                  tableTab === "collaborations"
                    ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                    : "text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
                }`}
              >
                Active collaborations ({receipts.length})
              </button>
              <button
                type="button"
                onClick={() => setTableTab("agents")}
                className={`px-2.5 py-1 rounded-[4px] font-headline text-title-sm transition-colors ${
                  tableTab === "agents"
                    ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                    : "text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
                }`}
              >
                All agents ({agents.length})
              </button>
            </div>
            <Link
              href="/audit"
              className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
            >
              View audit log
            </Link>
          </header>

          <div className="w-full overflow-x-auto max-h-[340px] overflow-y-auto custom-scroll">
            {tableTab === "collaborations" ? (
              receipts.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    No verified collaborations yet. Click <strong>Try Sample Data</strong> or{" "}
                    <strong>Create task</strong> to run the 3-agent audit pipeline.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-elevated">
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                        Task name
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                        Agents
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                        Stage
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                        Progress
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-border dark:divide-dark-border">
                    {receipts.map((r) => (
                      <tr
                        key={r.id}
                        onClick={() => router.push("/mission")}
                        className="hover:bg-light-canvas dark:hover:bg-dark-surface-elevated transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                              {r.title}
                            </span>
                            <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                              {r.id}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          {r.requesterId}, {r.workerId}, {r.verifierId}
                        </td>
                        <td className="px-4 py-3 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                          Verification
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-light-surface-secondary dark:bg-dark-surface-elevated overflow-hidden">
                              <div
                                className="h-full bg-light-success dark:bg-dark-success rounded-full"
                                style={{ width: "100%" }}
                              />
                            </div>
                            <span className="font-mono text-mono-xs tabular-nums">100%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-sm whitespace-nowrap">
                            Verified
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-elevated">
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Agent
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Owner
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Trust
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Status
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Control
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-border dark:divide-dark-border">
                  {[...agents]
                    .sort((a, b) => b.trustScore - a.trustScore)
                    .map((a) => {
                      const tier = getAgentTier(a);
                      return (
                        <tr
                          key={a.id}
                          onClick={() => setInspectAgentId(a.id)}
                          className="hover:bg-light-canvas dark:hover:bg-dark-surface-elevated transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-2.5">
                            <div className="flex flex-col">
                              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                                {a.name}
                              </span>
                              <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                                {a.role}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            {a.owner}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="w-16 h-1.5 rounded-full bg-light-surface-secondary dark:bg-dark-surface-elevated overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    tier === "verified"
                                      ? "bg-light-success dark:bg-dark-success"
                                      : tier === "established"
                                        ? "bg-light-primary dark:bg-dark-primary"
                                        : tier === "restricted"
                                          ? "bg-light-danger dark:bg-dark-danger"
                                          : "bg-light-neutral-badge dark:bg-dark-neutral-badge"
                                  }`}
                                  style={{ width: `${a.trustScore}%` }}
                                />
                              </div>
                              <span className="font-mono text-mono-xs tabular-nums">
                                {a.trustScore}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="font-mono text-mono-xs uppercase">{a.status}</span>
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAgentStatus(a.id, a.status === "active" ? "paused" : "active");
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-light-border dark:border-dark-border font-label text-label-sm hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                            >
                              <Power className="w-3 h-3" />
                              {a.status === "active" ? "Pause" : "Resume"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Right Column: Human Oversight + Security & Emergency Controls */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Human Oversight */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col">
            <header className="px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Human oversight
                </h2>
                <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container tabular-nums">
                  {approvals.length} pending
                </span>
              </div>
              {approvals.length > 0 && (
                <button
                  type="button"
                  onClick={() => setApprovals([])}
                  className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
                >
                  Clear all
                </button>
              )}
            </header>

            {approvals.length > 0 ? (
              <div className="divide-y divide-light-border dark:divide-dark-border">
                {approvals.map((item) => (
                  <article key={item.id} className="p-4 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {item.title}
                      </span>
                      <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted shrink-0">
                        {item.agent}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {item.detail}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setApprovals((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="px-3 py-1 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setApprovals((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="px-3 py-1 rounded-[6px] bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-sm hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                      >
                        Deny
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="p-6 flex flex-col items-center text-center gap-2">
                <CheckCircle2 className="w-6 h-6 text-light-success dark:text-dark-success" />
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  No pending approvals
                </span>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  All autonomous workflows are operating within authorized policy bounds.
                </p>
                <button
                  type="button"
                  onClick={() => setApprovals(DEFAULT_APPROVALS)}
                  className="mt-1 font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                >
                  Restore sample queue
                </button>
              </div>
            )}
          </section>

          {/* Compact Security & Emergency Controls */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Security
              </h2>
              <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container tabular-nums">
                {chainVerification?.valid ? "100% integrity" : "Checking"}
              </span>
            </header>

            <div className="p-3 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                  {latestAttack ? latestAttack.action.replace(/_/g, " ") : "Attack defense ready"}
                </span>
                <Link
                  href="/attacks"
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                >
                  Test attacks
                </Link>
              </div>
              <span className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                {latestAttack
                  ? latestAttack.reason
                  : "Run Impersonation, Fake Reviews, or Bad Work in Trust & Safety."}
              </span>
            </div>

            <div className="pt-2 border-t border-light-border dark:border-dark-border flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Emergency controls
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEmergencyStop(!emergencyStopped)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[6px] border font-label text-label-sm hover:opacity-90 transition-opacity ${
                  emergencyStopped
                    ? "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container border-light-success dark:border-dark-success"
                    : "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border-light-danger dark:border-dark-danger"
                }`}
              >
                <ShieldOff className="w-3.5 h-3.5" />
                <span>{emergencyStopped ? "Resume delegations" : "Pause delegations"}</span>
              </button>
            </div>
          </section>
        </div>
      </section>

      {/* Slide-Over Agent Inspector Drawer */}
      {inspectedAgent && (
        <div
          onClick={() => setInspectAgentId(null)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-light-surface dark:bg-dark-surface border-l border-light-border dark:border-dark-border h-full overflow-y-auto custom-scroll p-6 space-y-5"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {inspectedAgent.name}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  {inspectedAgent.role} · <span className="font-mono">{inspectedAgent.owner}</span>
                </p>
              </div>
              <button
                onClick={() => setInspectAgentId(null)}
                className="p-1 rounded-[4px] hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
              {inspectedAgent.description}
            </p>

            <div className="space-y-1.5">
              <h4 className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                Ed25519 Public Key
              </h4>
              <pre className="font-mono text-mono-xs p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border overflow-x-auto text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {inspectedAgent.publicKeyPem}
              </pre>
            </div>

            <div className="space-y-2">
              <h4 className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                Reputation History
              </h4>
              <div className="space-y-1.5">
                {[...inspectedAgent.trustHistory].reverse().map((h, i) => (
                  <div
                    key={i}
                    className="rounded-[6px] border border-light-border dark:border-dark-border p-2.5 flex items-start justify-between gap-2 bg-light-canvas dark:bg-dark-canvas text-body-sm"
                  >
                    <span>{h.reason}</span>
                    <span className="font-mono text-mono-xs font-medium shrink-0">
                      {h.delta > 0 ? `+${h.delta}` : h.delta} ({h.score})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Register Agent Modal */}
      {showRegister && (
        <div
          onClick={() => setShowRegister(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRegister}
            className="w-full max-w-md rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Register agent
              </h3>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="p-1 rounded-[4px] hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-label text-label-sm mb-1">Agent name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Builder-Turbo"
                  className="w-full rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas px-3 py-2 text-body-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm mb-1">Owner org</label>
                  <input
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas px-3 py-2 font-mono text-mono-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">
                    Starting trust ({initialTrust})
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={95}
                    value={initialTrust}
                    onChange={(e) => setInitialTrust(Number(e.target.value))}
                    className="w-full mt-2 accent-light-primary"
                  />
                </div>
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Role</label>
                <input
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas px-3 py-2 text-body-sm"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1.5">Capabilities</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_CAPABILITIES.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => toggleCap(c)}
                      className={`px-2 py-1 rounded-[4px] font-mono text-mono-xs border ${
                        caps.includes(c)
                          ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary dark:border-dark-primary text-light-on-primary-container dark:text-dark-on-primary-container"
                          : "border-light-border dark:border-dark-border text-light-on-surface-muted dark:text-dark-on-surface-muted"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1.5">Permission scopes</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_PERMISSIONS.map((p) => (
                    <button
                      type="button"
                      key={p}
                      onClick={() => togglePerm(p)}
                      className={`px-2 py-1 rounded-[4px] font-mono text-mono-xs border ${
                        perms.includes(p)
                          ? "bg-light-warning-container dark:bg-dark-warning-container border-light-warning dark:border-dark-warning text-light-on-warning-container dark:text-dark-on-warning-container"
                          : "border-light-border dark:border-dark-border text-light-on-surface-muted dark:text-dark-on-surface-muted"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="px-3.5 py-1.5 rounded-[6px] border border-light-border dark:border-dark-border font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
              >
                Generate Ed25519 Key &amp; Register
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
