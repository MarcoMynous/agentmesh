"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Database,
  FlaskConical,
  KeyRound,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  StopCircle,
} from "lucide-react";
import { ensureSandboxSession } from "@/lib/useLiveSandbox";

interface GovernanceOverviewPayload {
  session: {
    id: string;
    status: string;
    emergencyStop: boolean;
    stopGeneration: number;
    expiresAt: string;
  } | null;
  summary: {
    totalAgents: number;
    verifiedIdentities: number;
    restrictedAgents: number;
    pendingApprovals: number;
    activeLeases: number;
    tierDistribution: {
      verified: number;
      established: number;
      new: number;
      restricted: number;
    };
  };
  agents: Array<{
    id: string;
    handle: string;
    displayName: string;
    ownerOrg: string;
    role: string;
    status: string;
    reputationTier: string;
    reputationScore: number;
  }>;
  permissionRequests: Array<{
    id: string;
    workspaceId: string;
    agentId: string;
    action: string;
    resourceScope: string;
    reason: string;
    ttlSeconds: number;
    status: string;
    createdAt: string;
  }>;
  permissionLeases: Array<{
    id: string;
    workspaceId: string;
    agentId: string;
    action: string;
    resourceScope: string;
    status: string;
    expiresAt: string;
    revocationReason: string | null;
  }>;
  auditEvents: Array<{
    id: string;
    blockIndex: number;
    category: string;
    action: string;
    reason: string;
    createdAt: string;
  }>;
  attackRuns?: Array<{
    id: string;
    scenario: string;
    outcome: string;
    attackerId: string;
    targetId: string | null;
    reputationBefore: number;
    reputationAfter: number;
    createdAt: string;
  }>;
}

export default function TrustSafetyPage() {
  const [data, setData] = useState<GovernanceOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      await ensureSandboxSession();
      const res = await fetch("/api/v1/governance/overview", { credentials: "include" });
      if (!res.ok) throw new Error(`Failed to load governance overview (${res.status})`);
      setData((await res.json()) as GovernanceOverviewPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Trust & Safety data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleEmergencyStop(activate: boolean) {
    setBusy(true);
    setError(null);
    try {
      const endpoint = activate
        ? "/api/v1/governance/emergency-stop"
        : "/api/v1/governance/resume";
      await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: activate
            ? "Session-wide emergency stop activated from Trust & Safety."
            : "Explicit authorized session resumption from Trust & Safety.",
        }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleDecide(requestId: string, decision: "approve" | "deny") {
    setBusy(true);
    try {
      await fetch(`/api/v1/permissions/requests/${requestId}/decide`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, autoContinue: true }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeLease(leaseId: string) {
    setBusy(true);
    try {
      await fetch(`/api/v1/permissions/leases/${leaseId}/revoke`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Revoked from Trust & Safety console." }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleRestrictAgent(agentId: string, restricted: boolean) {
    setBusy(true);
    try {
      await fetch(`/api/v1/agents/${agentId}/restrict`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restricted,
          reason: restricted
            ? "Restricted by governance operator."
            : "Restriction lifted by governance operator.",
        }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  const emergencyActive = data?.session?.emergencyStop ?? false;
  const agentMap = new Map((data?.agents ?? []).map((a) => [a.id, a]));
  const pendingRequests = (data?.permissionRequests ?? []).filter((r) => r.status === "pending");
  const activeLeases = (data?.permissionLeases ?? []).filter((l) => l.status === "active");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Trust &amp; Safety
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              PostgreSQL Governance
            </span>
            {data?.session && (
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-surface-muted dark:text-dark-on-surface-muted">
                stopGen:{data.session.stopGeneration}
              </span>
            )}
          </div>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Monitor cryptographic identities, earned reputation levels, JIT permission leases, and session-scoped emergency controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleEmergencyStop(!emergencyActive)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-label-sm font-medium ${
              emergencyActive
                ? "bg-light-success dark:bg-dark-success text-light-on-success dark:text-dark-on-success"
                : "bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger"
            }`}
          >
            {emergencyActive ? <Play className="w-3.5 h-3.5" /> : <StopCircle className="w-3.5 h-3.5" />}
            {emergencyActive ? "Resume Session" : "Session Emergency Stop"}
          </button>
          <Link
            href="/trust/lab"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Attack Lab
          </Link>
        </div>
      </div>

      {emergencyActive && (
        <div className="rounded-lg border border-light-danger dark:border-dark-danger bg-light-danger-container dark:bg-dark-danger-container p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-light-danger dark:text-dark-danger shrink-0 mt-0.5" />
          <div>
            <p className="text-title-sm text-light-on-danger-container dark:text-dark-on-danger-container">
              Session Emergency Stop Active (Generation {data?.session?.stopGeneration})
            </p>
            <p className="text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container">
              All active leases in this visitor sandbox session have been revoked and new delegations are blocked. Other visitor sessions are unaffected.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-3.5 text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Verified Identities", value: data?.summary.verifiedIdentities ?? 0, sub: "Active Ed25519 keys" },
          { label: "Pending Approvals", value: data?.summary.pendingApprovals ?? 0, sub: "Awaiting operator" },
          { label: "Active JIT Leases", value: data?.summary.activeLeases ?? 0, sub: "Scoped TTL" },
          { label: "Restricted Agents", value: data?.summary.restrictedAgents ?? 0, sub: "Safety state" },
          { label: "Total Agents", value: data?.summary.totalAgents ?? 0, sub: "In this session" },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4"
          >
            <p className="text-[11px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
              {kpi.label}
            </p>
            <p className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface mt-1">
              {kpi.value}
            </p>
            <p className="text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
              {kpi.sub}
            </p>
          </div>
        ))}
      </div>

      {/* Pending Approvals & Active Leases */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-3">
          <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-light-warning dark:text-dark-warning" />
            Pending Human Approvals ({pendingRequests.length})
          </h2>
          {pendingRequests.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              No pending permission requests. Launch a mission with Approval Gate on{" "}
              <Link href="/tasks" className="underline">
                Tasks
              </Link>{" "}
              to test JIT approval.
            </p>
          ) : (
            pendingRequests.map((req) => {
              const ag = agentMap.get(req.agentId);
              return (
                <div
                  key={req.id}
                  className="p-3.5 rounded-DEFAULT border border-light-warning/40 bg-light-warning-container/40 dark:bg-dark-warning-container/30 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-label-sm font-semibold">
                      {ag?.displayName ?? req.agentId.slice(0, 8)} ·{" "}
                      <code className="font-mono">{req.action}</code>
                    </span>
                    <Link href={`/workspaces/${req.workspaceId}`} className="text-[12px] underline">
                      Open Workspace
                    </Link>
                  </div>
                  <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Scope: <code className="font-mono">{req.resourceScope}</code> — {req.reason}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDecide(req.id, "approve")}
                      className="px-3.5 py-1 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-medium"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDecide(req.id, "deny")}
                      className="px-3.5 py-1 rounded-full bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container text-[12px] font-medium"
                    >
                      Deny
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-3">
          <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-light-primary dark:text-dark-primary" />
            Active Permission Leases ({activeLeases.length})
          </h2>
          {activeLeases.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              No active temporary permission leases (leases automatically revoke upon task completion or stop).
            </p>
          ) : (
            activeLeases.map((lease) => {
              const ag = agentMap.get(lease.agentId);
              return (
                <div
                  key={lease.id}
                  className="p-3.5 rounded-DEFAULT border border-light-border dark:border-dark-border flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-label-sm font-medium">
                      {ag?.displayName ?? lease.agentId.slice(0, 8)} ·{" "}
                      <code className="font-mono">{lease.action}</code>
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                      {lease.resourceScope} · expires {new Date(lease.expiresAt).toLocaleTimeString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRevokeLease(lease.id)}
                    className="px-3 py-1 rounded-full bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container text-[12px] font-medium shrink-0"
                  >
                    Revoke
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Agent Reputation & Safety Governance Table */}
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-light-success dark:text-dark-success" />
            Earned Reputation Levels &amp; Safety Controls
          </h2>
          <span className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Click an agent to inspect Q/R/E/P breakdown &amp; receipts
          </span>
        </div>

        {(data?.agents ?? []).length === 0 ? (
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            No agents registered in this session yet. Seed the 10-agent network on{" "}
            <Link href="/tasks" className="underline">
              Tasks
            </Link>
            .
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-body-sm">
              <thead>
                <tr className="border-b border-light-border dark:border-dark-border text-[11px] uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  <th className="py-2 pr-3">Agent</th>
                  <th className="py-2 pr-3">Earned Level</th>
                  <th className="py-2 pr-3">Safety State</th>
                  <th className="py-2 text-right">Governance Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {(data?.agents ?? []).map((a) => {
                  const isRestricted = a.status === "restricted";
                  return (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3">
                        <Link
                          href={`/agents/${a.id}`}
                          className="font-medium text-light-on-surface dark:text-dark-on-surface hover:underline"
                        >
                          {a.displayName}{" "}
                          <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            {a.handle}
                          </span>
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
                          {a.reputationTier}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${
                            isRestricted || a.status === "stopped"
                              ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                              : "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRestrictAgent(a.id, !isRestricted)}
                          className="px-3 py-1 rounded-full border border-light-border dark:border-dark-border text-[12px] hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                        >
                          {isRestricted ? "Lift Restriction" : "Restrict"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Controlled Attack Lab Experiments (Clearly Separated from Ordinary Incidents) */}
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-light-primary dark:text-dark-primary" />
            Controlled Attack Laboratory Runs ({data?.attackRuns?.length ?? 0})
          </h2>
          <Link href="/trust/lab" className="text-[12px] underline">
            Open Attack Lab →
          </Link>
        </div>
        {(data?.attackRuns ?? []).length === 0 ? (
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            No controlled attack experiments executed in this session yet.
          </p>
        ) : (
          <div className="space-y-2">
            {(data?.attackRuns ?? []).slice(0, 6).map((run) => (
              <div
                key={run.id}
                className="p-3 rounded-DEFAULT border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-2 text-[12px]"
              >
                <div>
                  <span className="font-medium capitalize">
                    {run.scenario.replace("_", " ")}
                  </span>{" "}
                  <span className="font-mono text-light-on-surface-muted">
                    ({run.attackerId} · rep {run.reputationBefore} → {run.reputationAfter})
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
                  Synthetic Experiment · {run.outcome.replace("_", " ")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
