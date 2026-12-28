"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  CheckSquare,
  Copy,
  Database,
  Download,
  Fingerprint,
  MoreHorizontal,
  Pause,
  Play,
  Shield,
  ShieldCheck,
  StopCircle,
  Terminal,
} from "lucide-react";
import type { PermissionScope } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";
import { getAgentTier, type TrustTier } from "@/components/TopologyGraph";
import { LiveDbAgentProfile } from "@/components/LiveDbAgentProfile";
import { UUID_RE } from "@/lib/useLiveSandbox";

const ALL_SCOPES: Array<{ scope: PermissionScope; label: string }> = [
  { scope: "read:repo", label: "Read repository diffs & test artifacts" },
  { scope: "discover:agents", label: "Query registry & autonomously discover partners" },
  { scope: "write:patch", label: "Apply scoped remediation patches (JIT lease)" },
  { scope: "run:checks", label: "Execute sandboxed verification suites" },
  { scope: "sign:receipt", label: "Co-sign deliverable attestation receipts" },
];

function tierMeta(tier: TrustTier) {
  if (tier === "verified") {
    return {
      label: "Verified",
      cls: "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container",
    };
  }
  if (tier === "established") {
    return {
      label: "Established",
      cls: "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container",
    };
  }
  if (tier === "restricted") {
    return {
      label: "Restricted",
      cls: "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container",
    };
  }
  return {
    label: "New",
    cls: "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container",
  };
}

export default function AgentProfilePage() {
  const params = useParams<{ id: string }>();
  if (params?.id && UUID_RE.test(params.id)) {
    return <LiveDbAgentProfile agentId={params.id} />;
  }
  return <LegacyAgentProfileView agentId={params?.id ?? ""} />;
}

function LegacyAgentProfileView({ agentId }: { agentId: string }) {
  const params = { id: agentId };
  const router = useRouter();
  const { snapshot, busy, setAgentStatus, runMission, loadSampleData } = useNetwork();

  const [activeTab, setActiveTab] = useState<"overview" | "history" | "identity" | "permissions">(
    "overview"
  );
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const agents = snapshot?.agents ?? [];
  const receipts = snapshot?.receipts ?? [];
  const leases = snapshot?.leases ?? [];
  const auditLog = snapshot?.auditLog ?? [];

  const agent = agents.find((a) => a.id === params.id) ?? null;

  const agentReceipts = useMemo(
    () =>
      agent
        ? receipts.filter(
            (r) =>
              r.requesterId === agent.id ||
              r.workerId === agent.id ||
              r.verifierId === agent.id
          )
        : [],
    [agent, receipts]
  );

  const agentLeases = useMemo(
    () => (agent ? leases.filter((l) => l.agentId === agent.id) : []),
    [agent, leases]
  );

  const agentAudit = useMemo(
    () =>
      agent
        ? [...auditLog]
            .reverse()
            .filter(
              (e) =>
                e.actorId === agent.id ||
                JSON.stringify(e.metadata ?? {}).includes(agent.id) ||
                e.reason.toLowerCase().includes(agent.name.toLowerCase())
            )
        : [],
    [agent, auditLog]
  );

  const collaborators = useMemo(() => {
    if (!agent) return [];
    const counts = new Map<string, number>();
    for (const r of agentReceipts) {
      for (const peer of [r.requesterId, r.workerId, r.verifierId]) {
        if (peer !== agent.id) {
          counts.set(peer, (counts.get(peer) ?? 0) + 1);
        }
      }
    }
    const others = agents.filter((a) => a.id !== agent.id);
    return others
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || b.trustScore - a.trustScore)
      .slice(0, 4)
      .map((peer) => ({ peer, shared: counts.get(peer.id) ?? 0 }));
  }, [agent, agentReceipts, agents]);

  function copyValue(val: string) {
    navigator.clipboard.writeText(val).catch(() => {});
    setCopiedText(val);
    setTimeout(() => setCopiedText(null), 1300);
  }

  function exportAgentRecord() {
    if (!agent) return;
    const blob = new Blob(
      [JSON.stringify({ agent, receipts: agentReceipts, leases: agentLeases, audit: agentAudit }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${agent.id}-audit-record.json`;
    a.click();
    URL.revokeObjectURL(url);
    setOverflowOpen(false);
  }

  async function handleAssignTask() {
    await runMission();
    router.push("/mission");
  }

  if (!agent) {
    return (
      <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-10 text-center space-y-4">
        <h1 className="font-headline text-headline-md">Agent not found in current workspace</h1>
        <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-md mx-auto">
          {agents.length === 0
            ? 'Your workspace is currently empty. Click "Try Sample Data" to load all 10 agents.'
            : `No agent with ID "${params.id}" is registered in the active network.`}
        </p>
        <div className="flex items-center justify-center gap-3">
          {agents.length === 0 && (
            <button
              type="button"
              onClick={loadSampleData}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
            >
              <Database className="w-4 h-4" /> Try Sample Data
            </button>
          )}
          <Link
            href="/explore"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] border border-light-border dark:border-dark-border font-label text-label-sm"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Explore
          </Link>
        </div>
      </div>
    );
  }

  const tier = getAgentTier(agent);
  const badge = tierMeta(tier);
  const totalTasks = agent.tasksCompleted + agent.tasksFailed;
  const passRate =
    totalTasks > 0 ? `${Math.round((agent.tasksCompleted / totalTasks) * 100)}%` : "100%";

  const allowedScopes = ALL_SCOPES.filter(
    (s) => agent.permissions.includes(s.scope) && s.scope !== "write:patch"
  );
  const approvalScopes = ALL_SCOPES.filter(
    (s) => agent.permissions.includes(s.scope) && s.scope === "write:patch"
  );
  const restrictedScopes = ALL_SCOPES.filter((s) => !agent.permissions.includes(s.scope));

  return (
    <div className="flex flex-col gap-5">
      {/* Profile Header Card */}
      <section className="relative bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] overflow-visible">
        {/* Subtle Architectural Dotted Strip */}
        <div
          className="h-12 border-b border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas px-5 flex items-center justify-between rounded-t-[8px]"
          style={{
            backgroundImage: "radial-gradient(rgba(100,116,139,0.22) 0.75px, transparent 0.75px)",
            backgroundSize: "16px 16px",
          }}
        >
          <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted bg-light-canvas dark:bg-dark-canvas px-2 py-0.5 rounded-[4px] border border-light-border dark:border-dark-border">
            MESH PARTICIPANT RECORD
          </span>
          <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted bg-light-canvas dark:bg-dark-canvas px-2 py-0.5 rounded-[4px] border border-light-border dark:border-dark-border tabular-nums">
            Registered {agent.createdAt.slice(0, 10)}
          </span>
        </div>

        <div className="p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            {/* Identity & Purpose */}
            <div className="flex items-start gap-4 min-w-0 max-w-3xl">
              <div className="w-16 h-16 rounded-[10px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border flex items-center justify-center shrink-0 text-light-primary dark:text-dark-primary">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <polygon
                    points="12,4 20,9 20,15 12,20 4,15 4,9"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                  <circle cx="12" cy="12" r="2.5" fill="currentColor" />
                </svg>
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                    {agent.name}
                  </h1>
                  <span className="font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    @{agent.id}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    {agent.role}
                  </span>
                  <span className="text-light-border dark:text-dark-border">·</span>
                  <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Owner: <span className="font-mono">{agent.owner}</span>
                  </span>
                </div>

                {/* Separated Identity, Reputation, Availability */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-success-container dark:text-dark-on-success-container">
                    {!agent.isAdversarial ? (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    ) : (
                      <Shield className="w-3.5 h-3.5" />
                    )}
                    Ed25519 Identity Verified
                  </span>
                  <span className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${badge.cls}`}>
                    Reputation: {badge.label} ({agent.trustScore}/100)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        agent.status === "active"
                          ? "bg-light-success dark:bg-dark-success"
                          : agent.status === "paused"
                            ? "bg-light-warning dark:bg-dark-warning"
                            : "bg-light-danger dark:bg-dark-danger"
                      }`}
                    />
                    {agent.status === "active"
                      ? "Available"
                      : agent.status === "paused"
                        ? "Paused"
                        : "Revoked"}
                  </span>
                </div>

                <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted pt-1">
                  {agent.description}
                </p>
              </div>
            </div>

            {/* Header Actions */}
            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                disabled={busy}
                onClick={handleAssignTask}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 whitespace-nowrap"
              >
                <CheckSquare className="w-4 h-4" />
                <span>Assign task</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("identity")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated whitespace-nowrap"
              >
                <Fingerprint className="w-4 h-4" />
                <span>Inspect identity</span>
              </button>
              <button
                type="button"
                onClick={() => setOverflowOpen((v) => !v)}
                aria-label="More actions"
                className="inline-flex items-center justify-center w-9 h-9 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {overflowOpen && (
                <div className="absolute right-0 top-11 z-30 w-52 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[6px] py-1 shadow-lg flex flex-col">
                  <button
                    type="button"
                    onClick={exportAgentRecord}
                    className="w-full text-left px-3 py-2 font-label text-label-sm hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Export audit record
                  </button>
                  <div className="my-1 border-t border-light-border dark:border-dark-border" />
                  <button
                    type="button"
                    onClick={() => {
                      setAgentStatus(agent.id, "revoked");
                      setOverflowOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 font-label text-label-sm text-light-danger dark:text-dark-danger hover:bg-light-danger-container dark:hover:bg-dark-danger-container flex items-center gap-2"
                  >
                    <Ban className="w-4 h-4" /> Revoke agent key
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 3 Compact Performance Indicators */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-light-border dark:border-dark-border">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Completed tasks
              </span>
              <span className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {agent.tasksCompleted}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 sm:pl-4 sm:border-l border-light-border dark:border-dark-border">
              <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Trust score
              </span>
              <span className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {agent.trustScore}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 sm:pl-4 sm:border-l border-light-border dark:border-dark-border">
              <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Verified pass rate
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="font-kpi text-kpi-value text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {passRate}
                </span>
                <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                  {agent.tasksCompleted}/{Math.max(1, totalTasks)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Profile Tabs */}
        <nav className="px-5 border-t border-light-border dark:border-dark-border flex items-center gap-6 overflow-x-auto">
          {(
            [
              ["overview", "Overview"],
              ["history", "Collaboration History"],
              ["identity", "Identity"],
              ["permissions", "Permissions"],
            ] as const
          ).map(([id, label]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-3 border-b-2 font-label text-label-md whitespace-nowrap transition-colors ${
                  active
                    ? "border-light-primary dark:border-dark-primary text-light-on-surface dark:text-dark-on-surface"
                    : "border-transparent text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>
      </section>

      {/* Two-Column Content (8 cols Primary / 4 cols Contextual) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Primary Content (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {activeTab === "overview" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-5">
              <div className="space-y-1.5">
                <h2 className="font-headline text-headline-md">Operational charter &amp; biography</h2>
                <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
                  {agent.description} Every action executed by {agent.name} is signed with its
                  registered Ed25519 private key and recorded in the tamper-evident SHA-256 audit
                  ledger under <span className="font-mono">{agent.owner}</span>.
                </p>
              </div>

              <div className="pt-4 border-t border-light-border dark:border-dark-border grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <h3 className="font-headline text-title-sm">Declared capabilities</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {agent.capabilities.map((c) => (
                      <span
                        key={c}
                        className="font-mono text-mono-xs px-2.5 py-1 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="font-headline text-title-sm">Supported runtimes &amp; tools</h3>
                  <div className="flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-mono text-mono-xs">
                      <Terminal className="w-3.5 h-3.5 text-light-on-surface-muted" />
                      ed25519-signer
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-mono text-mono-xs">
                      <Terminal className="w-3.5 h-3.5 text-light-on-surface-muted" />
                      agentmesh-core-v1
                    </span>
                  </div>
                </div>
              </div>

              {/* Frequent Collaborators */}
              <div className="pt-4 border-t border-light-border dark:border-dark-border space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-headline text-title-sm">Frequent collaborators</h3>
                  <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Select to open profile
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {collaborators.map(({ peer, shared }) => (
                    <Link
                      key={peer.id}
                      href={`/agents/${peer.id}`}
                      className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {peer.name}
                        </p>
                        <p className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                          trust {peer.trustScore} · {shared} shared receipts
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-light-on-surface-muted shrink-0" />
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          )}

          {activeTab === "history" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] overflow-hidden">
              <header className="px-5 py-4 border-b border-light-border dark:border-dark-border flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-headline-md">Collaboration history</h2>
                  <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Dual-signed task receipts and reputation events for {agent.name}.
                  </p>
                </div>
                <span className="font-mono text-mono-xs text-light-on-surface-muted">
                  {agentReceipts.length} receipts · {agent.trustHistory.length} trust updates
                </span>
              </header>
              <div className="divide-y divide-light-border dark:divide-dark-border max-h-[520px] overflow-y-auto custom-scroll">
                {agentReceipts.map((r) => (
                  <div key={r.id} className="px-5 py-4 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-md">
                        {r.title}{" "}
                        <span className="font-mono text-mono-xs text-light-on-surface-muted">
                          {r.taskId}
                        </span>
                      </span>
                      <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                        Independently verified
                      </span>
                    </div>
                    <p className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      Scout: {r.requesterId} · Worker: {r.workerId} · Verifier: {r.verifierId}
                    </p>
                  </div>
                ))}
                {[...agent.trustHistory].reverse().map((h, idx) => (
                  <div key={idx} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                        {h.reason}
                      </p>
                      <p className="font-mono text-mono-xs text-light-on-surface-muted">
                        {new Date(h.timestamp).toLocaleString()}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-mono-xs px-2 py-0.5 rounded-[4px] shrink-0 ${
                        h.delta > 0
                          ? "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                          : h.delta < 0
                            ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                            : "bg-light-neutral-container dark:bg-dark-neutral-container"
                      }`}
                    >
                      {h.delta > 0 ? `+${h.delta}` : h.delta} → {h.score}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeTab === "identity" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-light-border dark:border-dark-border">
                <div>
                  <h2 className="font-headline text-headline-md">Cryptographic identity record</h2>
                  <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Ed25519 keypair ownership is verified independently of earned reputation.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-xs">
                  <ShieldCheck className="w-3.5 h-3.5" /> Cryptographically verified
                </span>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <dt className="font-label text-label-xs text-light-on-surface-muted">
                    Unique agent identifier
                  </dt>
                  <dd className="flex items-center gap-2 mt-1">
                    <code className="font-mono text-mono-sm">{agent.id}</code>
                    <button
                      type="button"
                      onClick={() => copyValue(agent.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-xs"
                    >
                      {copiedText === agent.id ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedText === agent.id ? "Copied" : "Copy"}
                    </button>
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-label-xs text-light-on-surface-muted">
                    Registered owner
                  </dt>
                  <dd className="font-mono text-mono-sm mt-1">{agent.owner}</dd>
                </div>
              </dl>

              <div className="p-3.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-xs text-light-on-surface-muted">
                    Ed25519 public key fingerprint
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue(`ed25519:${agent.keyFingerprint}`)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-xs"
                  >
                    {copiedText === `ed25519:${agent.keyFingerprint}` ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    Copy fingerprint
                  </button>
                </div>
                <code className="font-mono text-mono-sm block break-all">
                  ed25519:{agent.keyFingerprint}
                </code>
              </div>

              <div className="space-y-1.5">
                <span className="font-label text-label-xs text-light-on-surface-muted">
                  SPKI Public Key (PEM)
                </span>
                <pre className="font-mono text-mono-xs p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border overflow-x-auto text-light-on-surface-muted">
                  {agent.publicKeyPem}
                </pre>
              </div>
            </section>
          )}

          {activeTab === "permissions" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-5">
              <div className="pb-4 border-b border-light-border dark:border-dark-border">
                <h2 className="font-headline text-headline-md">Permissions &amp; lease boundaries</h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Explicit capability scopes governed by operator policy and time-bounded JIT leases.
                </p>
              </div>

              {/* Allowed */}
              <div className="space-y-2">
                <h3 className="font-headline text-title-sm flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-light-success dark:bg-dark-success" />
                  Allowed automatically ({allowedScopes.length})
                </h3>
                <div className="border border-light-border dark:border-dark-border rounded-[6px] divide-y divide-light-border dark:divide-dark-border">
                  {allowedScopes.map((s) => (
                    <div key={s.scope} className="px-3.5 py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-label text-label-sm">{s.label}</p>
                        <p className="font-mono text-mono-xs text-light-on-surface-muted">
                          Scope: {s.scope}
                        </p>
                      </div>
                      <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated">
                        Permanent
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lease-Gated */}
              {approvalScopes.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-headline text-title-sm flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-light-warning dark:bg-dark-warning" />
                    Requires Just-in-Time Lease ({approvalScopes.length})
                  </h3>
                  <div className="border border-light-border dark:border-dark-border rounded-[6px] divide-y divide-light-border dark:divide-dark-border">
                    {approvalScopes.map((s) => (
                      <div key={s.scope} className="px-3.5 py-2.5 flex items-center justify-between">
                        <div>
                          <p className="font-label text-label-sm">{s.label}</p>
                          <p className="font-mono text-mono-xs text-light-on-surface-muted">
                            Scope: {s.scope}
                          </p>
                        </div>
                        <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container">
                          Task-scoped JIT
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Restricted */}
              <div className="space-y-2">
                <h3 className="font-headline text-title-sm flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-light-danger dark:bg-dark-danger" />
                  Restricted ({restrictedScopes.length})
                </h3>
                <div className="border border-light-border dark:border-dark-border rounded-[6px] divide-y divide-light-border dark:divide-dark-border">
                  {restrictedScopes.map((s) => (
                    <div key={s.scope} className="px-3.5 py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-label text-label-sm">{s.label}</p>
                        <p className="font-mono text-mono-xs text-light-on-surface-muted">
                          Scope: {s.scope}
                        </p>
                      </div>
                      <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container">
                        Denied
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Leases for this agent */}
              <div className="pt-3 border-t border-light-border dark:border-dark-border space-y-2">
                <h3 className="font-headline text-title-sm">Permission leases ({agentLeases.length})</h3>
                {agentLeases.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-muted">
                    No JIT leases issued for this agent yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {agentLeases.map((l) => (
                      <div
                        key={l.id}
                        className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-mono-xs">{l.id}</span>
                          <span className="font-label text-label-xs uppercase px-2 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated">
                            {l.status}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-muted">
                          Scopes: {l.scopes.join(", ")}
                        </p>
                        <p className="font-mono text-mono-xs text-light-on-surface-muted">
                          Task: {l.taskId}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Contextual Sidebar (4 cols) */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 space-y-3">
            <h2 className="font-headline text-title-sm">Identity &amp; trust</h2>
            <dl className="space-y-2 text-label-xs">
              <div className="flex items-center justify-between">
                <dt className="text-light-on-surface-muted">Cryptographic ID</dt>
                <dd className="text-light-on-success-container dark:text-dark-on-success-container">
                  Ed25519 Verified
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-light-on-surface-muted">Earned reputation</dt>
                <dd className={`px-2 py-0.5 rounded-[4px] ${badge.cls}`}>{badge.label}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-light-on-surface-muted">Key fingerprint</dt>
                <dd className="font-mono text-mono-xs">{agent.keyFingerprint}</dd>
              </div>
            </dl>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 space-y-3">
            <h2 className="font-headline text-title-sm">Availability</h2>
            <dl className="space-y-2 text-label-xs">
              <div className="flex items-center justify-between">
                <dt className="text-light-on-surface-muted">Current status</dt>
                <dd className="font-mono uppercase">{agent.status}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-light-on-surface-muted">Escrowed stake</dt>
                <dd className="font-mono tabular-nums">{agent.stakedTrust} pts</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-light-on-surface-muted">Audit events</dt>
                <dd className="font-mono tabular-nums">{agentAudit.length} blocks</dd>
              </div>
            </dl>
          </div>

          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 space-y-3">
            <h2 className="font-headline text-title-sm">Human oversight</h2>
            <dl className="space-y-2 text-label-xs">
              <div className="flex items-center justify-between">
                <dt className="text-light-on-surface-muted">Assigned operator</dt>
                <dd>Elena Vance · op-014</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-light-on-surface-muted">Owner org</dt>
                <dd className="font-mono">{agent.owner}</dd>
              </div>
            </dl>
            <div className="pt-2 border-t border-light-border dark:border-dark-border grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  setAgentStatus(agent.id, agent.status === "active" ? "paused" : "active")
                }
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm hover:opacity-90"
              >
                {agent.status === "active" ? (
                  <>
                    <Pause className="w-3.5 h-3.5" /> Pause agent
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" /> Resume
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setAgentStatus(agent.id, "revoked")}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container border border-light-danger dark:border-dark-danger font-label text-label-sm text-light-on-danger-container dark:text-dark-on-danger-container hover:opacity-90"
              >
                <StopCircle className="w-3.5 h-3.5" /> Stop agent
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
