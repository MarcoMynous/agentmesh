"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
} from "lucide-react";
import type { AgentProfile, Capability, PermissionScope } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";
import { TopologyGraph, getAgentTier } from "@/components/TopologyGraph";
import { OverviewLiveBanner } from "@/components/OverviewLiveBanner";
import { ensureSandboxSession } from "@/lib/useLiveSandbox";

interface DbAgent {
  id: string;
  handle: string;
  displayName: string;
  ownerOrg: string;
  role: string;
  description: string;
  capabilities: string[];
  declaredScopes: string[];
  status: string;
  reputationScore: number;
  reputationTier: string;
  createdAt: string;
}

interface DbWorkspace {
  id: string;
  taskId: string;
  status: string;
  currentStage: number;
  totalStages: number;
  createdAt: string;
  taskTitle?: string;
}

interface DbAuditEvent {
  id: string;
  blockIndex?: number;
  category?: string;
  action?: string;
  reason?: string;
  createdAt: string;
}

interface DbPendingRequest {
  id: string;
  workspaceId: string;
  agentId: string;
  action: string;
  resourceScope: string;
  reason: string;
  status: string;
  ttlSeconds: number;
}

interface DbGovernanceOverview {
  session?: {
    id: string;
    status: string;
    emergencyStop: boolean;
    stopGeneration: number;
  } | null;
  summary?: {
    totalAgents?: number;
    activeLeases?: number;
    pendingApprovals?: number;
  };
  permissionRequests?: DbPendingRequest[];
  permissionLeases?: Array<{ id: string; status: string }>;
  auditEvents?: DbAuditEvent[];
  attackRuns?: Array<{ id: string; scenario: string; outcome: string }>;
}

const VALID_CAPS = new Set<string>([
  "scan-code",
  "fix-bugs",
  "verify-fixes",
  "audit-security",
  "coordinate",
]);

const VALID_SCOPES = new Set<string>([
  "read:repo",
  "write:patch",
  "run:checks",
  "discover:agents",
  "sign:receipt",
]);

function mapDbAgentToGraphProfile(a: DbAgent): AgentProfile {
  const status: AgentProfile["status"] =
    a.status === "active"
      ? "active"
      : a.status === "suspended"
        ? "paused"
        : a.status === "revoked" || a.status === "restricted" || a.status === "stopped"
          ? "revoked"
          : "active";

  return {
    id: a.id,
    name: a.displayName,
    role: a.role,
    description: a.description,
    owner: a.ownerOrg,
    capabilities: a.capabilities.filter((c): c is Capability => VALID_CAPS.has(c)),
    permissions: a.declaredScopes.filter((s): s is PermissionScope => VALID_SCOPES.has(s)),
    publicKeyPem: "",
    keyFingerprint: a.handle,
    trustScore: a.reputationScore,
    stakedTrust: 0,
    status,
    tasksCompleted: a.reputationTier === "verified" ? 5 : a.reputationTier === "established" ? 3 : 0,
    tasksFailed: 0,
    createdAt: a.createdAt,
    isAdversarial: a.status === "restricted" || a.reputationScore < 20,
    trustHistory: [
      {
        timestamp: a.createdAt,
        delta: 0,
        score: a.reputationScore,
        reason: `Persisted PostgreSQL reputation (${a.reputationTier})`,
      },
    ],
  };
}

export default function OverviewPage() {
  const router = useRouter();
  const { theme } = useNetwork();

  const [dbAgents, setDbAgents] = useState<DbAgent[]>([]);
  const [dbWorkspaces, setDbWorkspaces] = useState<DbWorkspace[]>([]);
  const [dbAudit, setDbAudit] = useState<DbAuditEvent[]>([]);
  const [dbReceiptsCount, setDbReceiptsCount] = useState<number>(0);
  const [trustOverview, setTrustOverview] = useState<DbGovernanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [tableTab, setTableTab] = useState<"collaborations" | "agents">("collaborations");

  const loadLiveOverview = useCallback(async () => {
    try {
      await ensureSandboxSession();
      const [agentsRes, wsRes, govRes, actRes] = await Promise.all([
        fetch("/api/v1/agents", { credentials: "include", cache: "no-store" }),
        fetch("/api/v1/workspaces", { credentials: "include", cache: "no-store" }),
        fetch("/api/v1/governance/overview", { credentials: "include", cache: "no-store" }),
        fetch("/api/v1/activity", { credentials: "include", cache: "no-store" }),
      ]);
      if (agentsRes.ok) {
        const d = (await agentsRes.json()) as { agents?: DbAgent[] };
        setDbAgents(d.agents ?? []);
      }
      if (wsRes.ok) {
        const d = (await wsRes.json()) as { workspaces?: DbWorkspace[] };
        setDbWorkspaces(d.workspaces ?? []);
      }
      if (govRes.ok) {
        const d = (await govRes.json()) as DbGovernanceOverview;
        setTrustOverview(d);
      }
      if (actRes.ok) {
        const d = (await actRes.json()) as {
          auditEvents?: DbAuditEvent[];
          receipts?: Array<{ id: string }>;
        };
        setDbAudit(d.auditEvents ?? []);
        setDbReceiptsCount(d.receipts?.length ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLiveOverview();
  }, [loadLiveOverview]);

  const graphAgents = useMemo(() => dbAgents.map(mapDbAgentToGraphProfile), [dbAgents]);
  const agentNameById = useMemo(
    () => new Map(dbAgents.map((a) => [a.id, `${a.displayName} (${a.handle})`])),
    [dbAgents]
  );

  const activeAgentsCount = dbAgents.filter((a) => a.status === "active").length;
  const completedWorkspaces = dbWorkspaces.filter((w) => w.status === "completed");
  const activeLeasesCount =
    trustOverview?.summary?.activeLeases ??
    trustOverview?.permissionLeases?.filter((l) => l.status === "active").length ??
    0;
  const verifiedWorkCount = dbReceiptsCount > 0 ? dbReceiptsCount : completedWorkspaces.length;
  const pendingRequests = (trustOverview?.permissionRequests ?? []).filter(
    (r) => r.status === "pending"
  );
  const attackRuns = trustOverview?.attackRuns ?? [];
  const securityIncidentCount = attackRuns.length;
  const emergencyStopped = Boolean(trustOverview?.session?.emergencyStop);
  const latestAttack = attackRuns[0] ?? null;

  async function handleSeedNetwork() {
    setBusy(true);
    try {
      await fetch("/api/v1/sessions/seed", { method: "POST", credentials: "include" });
      await loadLiveOverview();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAgentStop(agent: AgentProfile) {
    setBusy(true);
    try {
      const targetStatus = agent.status === "active" ? "stopped" : "active";
      await fetch(`/api/v1/agents/${agent.id}/stop`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: targetStatus === "stopped" ? "stop" : "resume",
          reason:
            targetStatus === "stopped"
              ? "Paused from Overview console."
              : "Resumed from Overview console.",
        }),
      });
      await loadLiveOverview();
    } finally {
      setBusy(false);
    }
  }

  async function handleDecidePending(requestId: string, decision: "approve" | "deny") {
    setBusy(true);
    try {
      await fetch(`/api/v1/permissions/requests/${requestId}/decide`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, autoContinue: decision === "approve" }),
      });
      await loadLiveOverview();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleEmergencyStop() {
    setBusy(true);
    try {
      const endpoint = emergencyStopped
        ? "/api/v1/governance/resume"
        : "/api/v1/governance/emergency-stop";
      await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: !emergencyStopped
            ? "Operator activated session emergency stop from Overview."
            : "Operator resumed session from Overview.",
        }),
      });
      await loadLiveOverview();
    } finally {
      setBusy(false);
    }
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
            href="/agents/new"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>Register agent</span>
          </Link>
          <Link
            href="/tasks/new"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Create task</span>
          </Link>
        </div>
      </section>

      {/* Live Database-Backed Collaboration & Execution Mode Banner */}
      <OverviewLiveBanner />

      {/* Empty Workspace Banner */}
      {!loading && dbAgents.length === 0 && (
        <section className="rounded-[8px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Clean sandbox session (0 agents registered)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted mt-0.5">
              Seed the 10 controlled PostgreSQL agents (Atlas, Nova, Vex, Forge, Orion, Echo, Prism,
              Sentry, Aegis, Kestrel) with real Ed25519 keys, or register your first agent manually.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSeedNetwork()}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 shrink-0 disabled:opacity-50"
          >
            <Database className="w-4 h-4" />
            <span>{busy ? "Seeding…" : "Seed 10 Controlled Agents"}</span>
          </button>
        </section>
      )}

      {/* 4 Compact KPI Cards (Live Neon PostgreSQL) */}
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
              {dbAgents.length} total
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
              {activeLeasesCount}
            </span>
            <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container tabular-nums">
              {pendingRequests.length} pending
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
              {verifiedWorkCount}
            </span>
            <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container tabular-nums">
              Ed25519 signed
            </span>
          </div>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Security experiments
            </span>
            <ShieldAlert className="w-4 h-4 text-light-on-surface-muted dark:text-dark-on-surface-muted" />
          </header>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {securityIncidentCount}
            </span>
            <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container tabular-nums">
              {securityIncidentCount > 0 ? "defended" : "ready"}
            </span>
          </div>
        </article>
      </section>

      {/* Focal Point: Network Topology (8 cols) + Live Activity Stream (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 flex flex-col">
          <TopologyGraph
            agents={graphAgents}
            receipts={[]}
            theme={theme}
            selectedAgentId={selectedAgentId}
            onSelectAgent={setSelectedAgentId}
            onInspectAgent={(id) => router.push(`/agents/${id}`)}
            onToggleKillSwitch={(agent) => void handleToggleAgentStop(agent)}
            busy={busy}
          />
        </div>

        {/* Live Activity Stream (PostgreSQL Hash-Chained Audit Ledger) */}
        <div className="lg:col-span-4 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col max-h-[435px]">
          <header className="shrink-0 px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2">
            <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Live activity
            </h2>
            <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
              SHA-256 ledger
            </span>
          </header>
          {dbAudit.length === 0 ? (
            <div className="p-6 text-center text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              {loading ? "Loading session ledger…" : "No audit events recorded in this session yet."}
            </div>
          ) : (
            <ol className="flex-1 overflow-y-auto custom-scroll divide-y divide-light-border dark:divide-dark-border">
              {dbAudit.slice(0, 20).map((entry) => {
                const actionLabel = (entry.action ?? entry.category ?? "event").toString();
                const evt = `${entry.category ?? ""} ${actionLabel}`.toLowerCase();
                const dotColor =
                  evt.includes("attack") || evt.includes("rejected") || evt.includes("revoke") || evt.includes("stop")
                    ? "bg-light-danger dark:bg-dark-danger"
                    : evt.includes("lease") || evt.includes("permission")
                      ? "bg-light-warning dark:bg-dark-warning"
                      : evt.includes("receipt") || evt.includes("verified") || evt.includes("reputation")
                        ? "bg-light-success dark:bg-dark-success"
                        : "bg-light-established dark:bg-dark-established";

                return (
                  <li key={entry.id} className="px-4 py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`} />
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                          {actionLabel.replace(/[._]/g, " ")}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted line-clamp-2">
                          {entry.reason ?? "Recorded in tamper-evident SHA-256 audit ledger."}
                        </span>
                      </div>
                    </div>
                    <time className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums shrink-0">
                      {new Date(entry.createdAt).toLocaleTimeString([], {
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
          )}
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
                Workspaces ({dbWorkspaces.length})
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
                All agents ({dbAgents.length})
              </button>
            </div>
            <Link
              href="/activity"
              className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
            >
              View audit ledger
            </Link>
          </header>

          <div className="w-full overflow-x-auto max-h-[340px] overflow-y-auto custom-scroll">
            {tableTab === "collaborations" ? (
              dbWorkspaces.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    No persisted collaboration workspaces yet. Click <strong>Launch Real 3-Agent Mission</strong> above or open{" "}
                    <Link href="/tasks" className="text-light-primary dark:text-dark-primary underline">
                      Tasks
                    </Link>
                    .
                  </p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-elevated">
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                        Workspace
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
                    {dbWorkspaces.map((ws) => {
                      const pct = Math.round((ws.currentStage / Math.max(ws.totalStages, 1)) * 100);
                      return (
                        <tr
                          key={ws.id}
                          onClick={() => router.push(`/workspaces/${ws.id}`)}
                          className="hover:bg-light-canvas dark:hover:bg-dark-surface-elevated transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-3">
                            <div className="flex flex-col">
                              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                                {ws.taskTitle ?? "Repository Security & Boundary Audit"}
                              </span>
                              <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                                ws-{ws.id.slice(0, 8)}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            {ws.currentStage} / {ws.totalStages}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="w-16 h-1.5 rounded-full bg-light-surface-secondary dark:bg-dark-surface-elevated overflow-hidden">
                                <div
                                  className="h-full bg-light-success dark:bg-dark-success rounded-full"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="font-mono text-mono-xs tabular-nums">{pct}%</span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] capitalize bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-sm whitespace-nowrap">
                              {ws.status.replace("_", " ")}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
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
                  {[...graphAgents]
                    .sort((a, b) => b.trustScore - a.trustScore)
                    .map((a) => {
                      const tier = getAgentTier(a);
                      return (
                        <tr
                          key={a.id}
                          onClick={() => router.push(`/agents/${a.id}`)}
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
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleToggleAgentStop(a);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-light-border dark:border-dark-border font-label text-label-sm hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated disabled:opacity-50"
                            >
                              <Power className="w-3 h-3" />
                              {a.status === "active" ? "Stop" : "Resume"}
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
          {/* Live Human Oversight Queue (PostgreSQL Pending JIT Requests) */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col">
            <header className="px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Human oversight
                </h2>
                <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container tabular-nums">
                  {pendingRequests.length} pending
                </span>
              </div>
              <Link
                href="/trust"
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                Governance
              </Link>
            </header>

            {pendingRequests.length > 0 ? (
              <div className="divide-y divide-light-border dark:divide-dark-border">
                {pendingRequests.map((req) => (
                  <article key={req.id} className="p-4 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {req.action} · {req.resourceScope}
                      </span>
                      <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted shrink-0">
                        {agentNameById.get(req.agentId) ?? req.agentId.slice(0, 8)}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {req.reason}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDecidePending(req.id, "approve")}
                        className="px-3 py-1 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDecidePending(req.id, "deny")}
                        className="px-3 py-1 rounded-full bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-sm hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated disabled:opacity-50"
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
                  All autonomous workflows are operating within authorized JIT policy bounds.
                </p>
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
                stopGen:{trustOverview?.session?.stopGeneration ?? 0}
              </span>
            </header>

            <div className="p-3 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface capitalize">
                  {latestAttack
                    ? `${latestAttack.scenario.replace(/_/g, " ")}: ${latestAttack.outcome}`
                    : "Attack defense ready"}
                </span>
                <Link
                  href="/trust/lab"
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                >
                  Attack Lab
                </Link>
              </div>
              <span className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                {latestAttack
                  ? `Latest live defense experiment (${latestAttack.scenario.replace(/_/g, " ")}) finished with outcome: ${latestAttack.outcome}.`
                  : "Run Impersonation, Fake Reviews, or Bad Work against live PostgreSQL defenses."}
              </span>
            </div>

            <div className="pt-2 border-t border-light-border dark:border-dark-border flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Emergency controls
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleEmergencyStop()}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-50 ${
                  emergencyStopped
                    ? "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container border-light-success dark:border-dark-success"
                    : "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border-light-danger dark:border-dark-danger"
                }`}
              >
                <ShieldOff className="w-3.5 h-3.5" />
                <span>{emergencyStopped ? "Resume session" : "Emergency stop"}</span>
              </button>
            </div>
          </section>
        </div>
      </section>
    </>
  );
}
