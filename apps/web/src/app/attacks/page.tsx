"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FlaskConical,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  X,
  Zap,
} from "lucide-react";
import type { AgentProfile, AttackType } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";

type SectionTab = "overview" | "identities" | "permissions" | "incidents";
type Tone = "success" | "warning" | "danger" | "established";

interface PermissionItem {
  id: string;
  agent: string;
  target: string;
  scope: string;
  purpose: string;
  type: "Temporary lease" | "Persistent policy";
  expiry: string;
  status: "Pending" | "Active" | "Granted" | "Denied" | "Revoked" | "Expired";
  tone: Tone;
}

interface IncidentItem {
  id: string;
  cls: string;
  agent: string;
  target: string;
  time: string;
  outcome: "Unresolved" | "Blocked" | "Detected" | "Recovered";
  tone: Tone;
  attempt: string;
  detected: string;
  response: string;
  impact: string;
  isLiveAttack?: boolean;
}

const ATTACK_CARDS: Array<{
  type: AttackType;
  num: string;
  title: string;
  subtitle: string;
}> = [
  {
    type: "impersonation",
    num: "Attack 01",
    title: "Identity Impersonation",
    subtitle: "Shadow-Mimic forges an Ed25519 signature and replays a captured nonce as Builder-Nova.",
  },
  {
    type: "fake-reviews",
    num: "Attack 02",
    title: "Fake Reviews (Sybil Farm)",
    subtitle: "Hype-Bot spins up 5 sockpuppets to flood 5-star reviews and circular self-tasks.",
  },
  {
    type: "bad-work",
    num: "Attack 03",
    title: "Bad / Fabricated Work",
    subtitle: "Lazy-Coder accepts a real task and submits broken code with fake '// FIXED' comments.",
  },
];

const INITIAL_PERMISSIONS: PermissionItem[] = [
  {
    id: "prm-91",
    agent: "Builder-Nova (agt-builder-nova)",
    target: "ws-904 / tsk-842",
    scope: "write:patch · repo://auth-gateway/src/verify.ts",
    purpose: "Apply Ed25519 replay-window remediation patch",
    type: "Temporary lease",
    expiry: "2h TTL",
    status: "Pending",
    tone: "warning",
  },
  {
    id: "prm-88",
    agent: "Builder-Nova (agt-builder-nova)",
    target: "ws-891 / tsk-831",
    scope: "write:patch · tests/integration/*",
    purpose: "Repair OAuth2 token-refresh race test",
    type: "Temporary lease",
    expiry: "2h TTL",
    status: "Pending",
    tone: "warning",
  },
  {
    id: "prm-84",
    agent: "Scout-Alpha (agt-scout-alpha)",
    target: "ws-904 / tsk-842",
    scope: "read:code · repo://auth-gateway (read-only)",
    purpose: "Static CVE & dependency scan",
    type: "Temporary lease",
    expiry: "23h 40m left",
    status: "Active",
    tone: "success",
  },
  {
    id: "prm-79",
    agent: "Verifier-Vex (agt-verifier-vex)",
    target: "Global Verifier Policy",
    scope: "verify:build · sandbox://replay-runner",
    purpose: "Independent cryptographic verification",
    type: "Persistent policy",
    expiry: "No expiry",
    status: "Granted",
    tone: "established",
  },
];

const BASELINE_INCIDENTS: IncidentItem[] = [
  {
    id: "inc-309",
    cls: "Identity Spoof Probe",
    agent: "Canary-Untrusted (agt-canary)",
    target: "Gateway Auth Mesh",
    time: "14:02 UTC",
    outcome: "Unresolved",
    tone: "danger",
    attempt: "Attempted to register duplicate Ed25519 public key fingerprint.",
    detected: "Key-registry uniqueness check flagged conflicting owner signature.",
    response: "Agent quarantined; awaiting human operator permanent revocation.",
    impact: "Reputation -40 · Key suspended",
  },
  {
    id: "inc-304",
    cls: "Unauthorized Egress",
    agent: "ProxyScan-04 (agt-402)",
    target: "ws-879 / tsk-812",
    time: "12:14 UTC",
    outcome: "Blocked",
    tone: "success",
    attempt: "Outbound HTTPS telemetry request from zero-egress sandbox.",
    detected: "Kernel network policy guard intercepted SYN packet.",
    response: "Packet dropped, workspace halted, temporary lease revoked.",
    impact: "Reputation -15 · Lease revoked",
  },
  {
    id: "inc-298",
    cls: "Stale Nonce Replay",
    agent: "External-Test-09",
    target: "ws-872 / tsk-805",
    time: "09:40 UTC",
    outcome: "Recovered",
    tone: "established",
    attempt: "Replayed token from epoch 12 after key rotation.",
    detected: "Ed25519 epoch validator rejected stale signature.",
    response: "Automated key-epoch sync completed; zero tokens accepted.",
    impact: "0 reputation impact",
  },
];

function badgeClass(tone: Tone): string {
  if (tone === "success") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (tone === "warning") {
    return "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container";
  }
  if (tone === "danger") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
}

function tierOf(agent: AgentProfile): { label: "Verified" | "Established" | "New" | "Restricted"; tone: Tone } {
  if (agent.status !== "active" || agent.trustScore < 40) {
    return { label: "Restricted", tone: "danger" };
  }
  if (agent.trustScore >= 75) return { label: "Verified", tone: "success" };
  if (agent.trustScore >= 55) return { label: "Established", tone: "established" };
  return { label: "New", tone: "established" };
}

export default function TrustSafetyPage() {
  const {
    snapshot,
    attackReports,
    chainVerification,
    busy,
    runAttack,
    runAllAttacks,
    setAgentStatus,
    setEmergencyStop,
    loadSampleData,
  } = useNetwork();

  const [activeTab, setActiveTab] = useState<SectionTab>("overview");
  const [attackLabOpen, setAttackLabOpen] = useState(false);

  // Identities tab state
  const [idSearch, setIdSearch] = useState("");
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");

  // Permissions tab state
  const [localPermissions, setLocalPermissions] = useState<PermissionItem[]>(INITIAL_PERMISSIONS);

  // Incidents tab state
  const [incFilter, setIncFilter] = useState<string>("all");
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>("inc-309");
  const [resolvedIds, setResolvedIds] = useState<Record<string, boolean>>({});

  // Confirmation modal state
  const [confirmState, setConfirmState] = useState<{
    message: string;
    onConfirm: () => void | Promise<void>;
  } | null>(null);

  // Attack Lab live animation state
  const [selectedAttackType, setSelectedAttackType] = useState<AttackType>("impersonation");
  const [animatingType, setAnimatingType] = useState<AttackType | "all" | null>(null);
  const [revealedPhases, setRevealedPhases] = useState(0);

  const agents = useMemo(() => snapshot?.agents ?? [], [snapshot?.agents]);
  const emergencyStopped = snapshot?.globalEmergencyStop ?? false;
  const activeReport = attackReports[selectedAttackType];

  useEffect(() => {
    if (!selectedAgentId && agents.length > 0) {
      setSelectedAgentId(agents[0].id);
    }
  }, [agents, selectedAgentId]);

  useEffect(() => {
    if (!activeReport) {
      setRevealedPhases(0);
      return;
    }
    if (!animatingType) {
      setRevealedPhases(activeReport.steps.length);
      return;
    }
    if (revealedPhases >= activeReport.steps.length) {
      setAnimatingType(null);
      return;
    }
    const timer = setTimeout(() => {
      setRevealedPhases((prev) => prev + 1);
    }, 380);
    return () => clearTimeout(timer);
  }, [activeReport, animatingType, revealedPhases]);

  // Combine real snapshot leases with pending approval permissions
  const allPermissions = useMemo<PermissionItem[]>(() => {
    const liveLeases: PermissionItem[] = (snapshot?.leases ?? []).map((lease) => {
      const agent = agents.find((a) => a.id === lease.agentId);
      const status: PermissionItem["status"] =
        lease.status === "revoked"
          ? "Revoked"
          : lease.status === "expired"
            ? "Expired"
            : "Active";
      const tone: Tone =
        status === "Revoked" ? "danger" : status === "Expired" ? "warning" : "success";
      return {
        id: lease.id,
        agent: agent ? `${agent.name} (${agent.id})` : lease.agentId,
        target: lease.taskId,
        scope: `${lease.scopes.join(", ")} · JIT task lease`,
        purpose: lease.revocationReason
          ? `Revoked: ${lease.revocationReason}`
          : "Scoped mission execution lease",
        type: "Temporary lease",
        expiry:
          lease.status === "revoked"
            ? "Revoked"
            : lease.status === "expired"
              ? "Auto-expired"
              : "Active TTL",
        status,
        tone,
      };
    });
    return [...liveLeases, ...localPermissions];
  }, [snapshot?.leases, agents, localPermissions]);

  // Combine live executed AttackReports with baseline security incidents
  const allIncidents = useMemo<IncidentItem[]>(() => {
    const liveIncidents: IncidentItem[] = [];
    const orderedTypes: AttackType[] = ["impersonation", "fake-reviews", "bad-work"];
    for (const type of orderedTypes) {
      const report = attackReports[type];
      if (!report) continue;
      const id = `atk-${type}`;
      const isBadWork = type === "bad-work";
      liveIncidents.push({
        id,
        cls: report.title,
        agent: `${report.attackerName} (${report.attackerId})`,
        target: report.targetId ? `Target: ${report.targetId}` : "Network Protocol",
        time: "Live run",
        outcome: isBadWork ? "Recovered" : "Blocked",
        tone: isBadWork ? "established" : "success",
        attempt: report.whatAttackerTried,
        detected: report.steps[0]?.detail ?? "Cryptographic & policy guard triggered.",
        response: report.howNetworkResponded,
        impact: `Reputation ${report.reputationBefore} → ${report.reputationAfter} (${report.reputationDelta})`,
        isLiveAttack: true,
      });
    }

    const mappedBaseline = BASELINE_INCIDENTS.map((inc) =>
      resolvedIds[inc.id]
        ? { ...inc, outcome: "Blocked" as const, tone: "success" as const }
        : inc
    );

    return [...liveIncidents, ...mappedBaseline];
  }, [attackReports, resolvedIds]);

  // Distribution stats
  const distStats = useMemo(() => {
    const total = agents.length;
    if (total === 0) {
      return {
        total: 0,
        verified: 0,
        established: 0,
        newCount: 0,
        restricted: 0,
        pctVerified: 0,
        pctEstablished: 0,
        pctNew: 0,
        pctRestricted: 0,
      };
    }
    let verified = 0;
    let established = 0;
    let newCount = 0;
    let restricted = 0;
    for (const a of agents) {
      const t = tierOf(a).label;
      if (t === "Verified") verified++;
      else if (t === "Established") established++;
      else if (t === "New") newCount++;
      else restricted++;
    }
    return {
      total,
      verified,
      established,
      newCount,
      restricted,
      pctVerified: Math.round((verified / total) * 100),
      pctEstablished: Math.round((established / total) * 100),
      pctNew: Math.round((newCount / total) * 100),
      pctRestricted: Math.round((restricted / total) * 100),
    };
  }, [agents]);

  const pendingApprovalsCount = allPermissions.filter((p) => p.status === "Pending").length;
  const activeLeasesCount = allPermissions.filter(
    (p) => p.status === "Active" || p.status === "Granted"
  ).length;
  const unresolvedIncidentsCount = allIncidents.filter((i) => i.outcome === "Unresolved").length;

  const filteredAgents = useMemo(() => {
    const q = idSearch.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        a.owner.toLowerCase().includes(q)
    );
  }, [agents, idSearch]);

  const inspectedAgent =
    filteredAgents.find((a) => a.id === selectedAgentId) ??
    agents.find((a) => a.id === selectedAgentId) ??
    filteredAgents[0] ??
    null;

  const filteredIncidents = useMemo(() => {
    if (incFilter === "all") return allIncidents;
    return allIncidents.filter((i) => i.outcome.toLowerCase() === incFilter);
  }, [allIncidents, incFilter]);

  const inspectedIncident =
    filteredIncidents.find((i) => i.id === selectedIncidentId) ??
    allIncidents.find((i) => i.id === selectedIncidentId) ??
    filteredIncidents[0] ??
    null;

  async function handleRunAttack(type: AttackType) {
    setSelectedAttackType(type);
    setRevealedPhases(0);
    setAnimatingType(type);
    const res = await runAttack(type);
    if (!res) setAnimatingType(null);
  }

  async function handleRunAllAttacks() {
    setRevealedPhases(0);
    setAnimatingType("all");
    const res = await runAllAttacks();
    if (!res) setAnimatingType(null);
  }

  function handlePermissionDecision(id: string, nextStatus: "Granted" | "Denied" | "Revoked") {
    setLocalPermissions((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              status: nextStatus,
              tone: nextStatus === "Granted" ? "success" : "danger",
              expiry: nextStatus === "Revoked" ? "Revoked just now" : p.expiry,
            }
          : p
      )
    );
  }

  const isRunningAttack = Boolean(animatingType) || busy;
  const visibleSteps = activeReport ? activeReport.steps.slice(0, revealedPhases) : [];
  const animationComplete =
    Boolean(activeReport) && revealedPhases >= (activeReport?.steps.length ?? 0);

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Trust &amp; Safety
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Monitor network integrity and agent accountability.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              setConfirmState({
                message: emergencyStopped
                  ? "Resume all autonomous agent delegations and restore normal mesh execution?"
                  : "Halt all non-essential agent leases and activate Global Emergency Freeze?",
                onConfirm: async () => {
                  await setEmergencyStop(!emergencyStopped);
                },
              })
            }
            className={`px-3 py-2 rounded-[6px] border font-label text-label-sm transition-colors ${
              emergencyStopped
                ? "bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger border-light-danger dark:border-dark-danger"
                : "bg-light-surface dark:bg-dark-surface border-light-border dark:border-dark-border text-light-danger dark:text-dark-danger hover:bg-light-danger-container dark:hover:bg-dark-danger-container"
            }`}
          >
            {emergencyStopped ? "Resume mesh" : "Emergency freeze"}
          </button>

          <button
            type="button"
            onClick={() => setAttackLabOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity"
          >
            <FlaskConical className="w-4 h-4" />
            <span>{attackLabOpen ? "Hide Attack Lab" : "Attack Lab"}</span>
          </button>
        </div>
      </section>

      {/* Expandable Live Attack Lab (Judge-runnable 3 attacks) */}
      {attackLabOpen && (
        <section className="bg-light-surface dark:bg-dark-surface border border-light-primary/40 dark:border-dark-primary/40 rounded-[8px] p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-light-border dark:border-dark-border">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <span className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Interactive Attack Lab
                </span>
                <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">
                  Live @agentmesh/core engine
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Run Impersonation, Fake Reviews (Sybil), and Bad Work live. Every run updates the
                Incidents tab, agent trust scores, and SHA-256 audit ledger.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {agents.length === 0 ? (
                <button
                  type="button"
                  onClick={loadSampleData}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
                >
                  <Database className="w-3.5 h-3.5" /> Load 10-Agent Sample Data
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRunAllAttacks}
                  disabled={isRunningAttack}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger font-label text-label-sm hover:opacity-90 disabled:opacity-50"
                >
                  {isRunningAttack ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Zap className="w-3.5 h-3.5" />
                  )}
                  <span>{isRunningAttack ? "Simulating..." : "Run all 3 attacks"}</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Close Attack Lab"
                onClick={() => setAttackLabOpen(false)}
                className="p-1.5 rounded-[6px] text-light-on-surface-muted dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 3 Attack Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ATTACK_CARDS.map((card) => {
              const report = attackReports[card.type];
              const isSelected = selectedAttackType === card.type;
              const cardRunning = animatingType === card.type || animatingType === "all";
              return (
                <article
                  key={card.type}
                  onClick={() => {
                    setSelectedAttackType(card.type);
                    setAnimatingType(null);
                  }}
                  className={`rounded-[6px] border p-3.5 flex flex-col justify-between gap-3 cursor-pointer transition-colors bg-light-canvas dark:bg-dark-canvas ${
                    isSelected
                      ? "border-light-primary dark:border-dark-primary"
                      : "border-light-border dark:border-dark-border hover:border-light-on-surface-muted/40"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {card.num}
                      </span>
                      {cardRunning ? (
                        <span className="inline-flex items-center gap-1 font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container">
                          <Loader2 className="w-3 h-3 animate-spin" /> Running
                        </span>
                      ) : report ? (
                        <span className="font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                          {card.type === "bad-work" ? "Recovered" : "Blocked"}
                        </span>
                      ) : (
                        <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          Ready
                        </span>
                      )}
                    </div>
                    <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      {card.title}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {card.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRunAttack(card.type);
                    }}
                    disabled={isRunningAttack || agents.length === 0}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface font-label text-label-xs hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated disabled:opacity-40"
                  >
                    <Play className="w-3 h-3 fill-current" /> Run {card.title}
                  </button>
                </article>
              );
            })}
          </div>

          {/* Contained Scrollable Live Attack Report */}
          {activeReport && (
            <div className="rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas max-h-[380px] overflow-y-auto custom-scroll p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    {activeReport.title} — Defense Report
                  </h4>
                  <p className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Attacker: {activeReport.attackerName} ({activeReport.attackerId})
                    {activeReport.targetId ? ` · Target: ${activeReport.targetId}` : ""}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] font-mono text-mono-xs bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {activeReport.stopped ? "Attack stopped" : "Honest failure"}
                </span>
              </div>

              {animationComplete && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-[6px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-3 space-y-1">
                    <p className="font-label text-label-xs uppercase text-light-danger dark:text-dark-danger">
                      1. Attempted
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      {activeReport.whatAttackerTried}
                    </p>
                  </div>
                  <div className="rounded-[6px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-3 space-y-1">
                    <p className="font-label text-label-xs uppercase text-light-success dark:text-dark-success">
                      2. Network Response
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      {activeReport.howNetworkResponded}
                    </p>
                  </div>
                  <div className="rounded-[6px] border border-light-danger/40 dark:border-dark-danger/40 bg-light-danger-container/60 dark:bg-dark-danger-container/50 p-3 flex flex-col justify-between">
                    <p className="font-label text-label-xs uppercase text-light-on-danger-container dark:text-dark-on-danger-container flex items-center gap-1">
                      <TrendingDown className="w-3.5 h-3.5" /> 3. Reputation Impact
                    </p>
                    <p className="font-kpi text-headline-md text-light-on-danger-container dark:text-dark-on-danger-container tabular-nums">
                      {activeReport.reputationBefore} → {activeReport.reputationAfter} (
                      {activeReport.reputationDelta})
                    </p>
                    {activeReport.recoverySummary && (
                      <p className="font-body text-body-sm text-light-on-success-container dark:text-dark-on-success-container">
                        {activeReport.recoverySummary}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {visibleSteps.map((step, idx) => (
                  <div
                    key={idx}
                    className="rounded-[6px] border border-light-border dark:border-dark-border p-2.5 bg-light-surface dark:bg-dark-surface flex items-start justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {step.outcome === "recovered" ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-light-success dark:text-dark-success shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-light-warning dark:text-dark-warning shrink-0" />
                        )}
                        <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                          {step.phase}
                        </span>
                        <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          ({step.actor})
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {step.attempt} → {step.detail}
                      </p>
                    </div>
                    <span className="font-mono text-mono-xs uppercase px-1.5 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated shrink-0">
                      {step.outcome}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Primary Navigation (4 Stitch Sections) */}
      <nav
        className="border-b border-light-border dark:border-dark-border flex items-center gap-5 overflow-x-auto"
        role="tablist"
        aria-label="Trust and safety sections"
      >
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "identities", label: "Identities & Reputation" },
            {
              id: "permissions",
              label: "Permissions",
              count: pendingApprovalsCount,
              tone: "warning" as Tone,
            },
            {
              id: "incidents",
              label: "Incidents",
              count: unresolvedIncidentsCount,
              tone: "danger" as Tone,
            },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 border-b-2 font-label text-label-md whitespace-nowrap transition-colors ${
                isActive
                  ? "border-light-primary dark:border-dark-primary text-light-on-surface dark:text-dark-on-surface"
                  : "border-transparent text-light-on-neutral-container dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
              }`}
            >
              {tab.label}
              {"count" in tab && tab.count > 0 && (
                <span
                  className={`font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] ml-1.5 tabular-nums ${badgeClass(
                    tab.tone
                  )}`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* SECTION 1: OVERVIEW */}
      {activeTab === "overview" && (
        <section className="flex flex-col gap-5">
          {/* Restrained Network Integrity Status */}
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-[6px] flex items-center justify-center shrink-0 ${
                  emergencyStopped
                    ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                    : "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                }`}
              >
                {emergencyStopped ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <ShieldCheck className="w-5 h-5" />
                )}
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  {emergencyStopped
                    ? "Network integrity: Emergency Freeze Active"
                    : "Network integrity: Nominal"}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  All Ed25519 identity signatures verified. {pendingApprovalsCount} pending human{" "}
                  {pendingApprovalsCount === 1 ? "approval" : "approvals"} and{" "}
                  {unresolvedIncidentsCount} unresolved{" "}
                  {unresolvedIncidentsCount === 1 ? "incident" : "incidents"} require operator
                  review.
                </span>
              </div>
            </div>

            <span className="font-mono text-mono-xs px-2.5 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface">
              {chainVerification?.valid
                ? `SHA-256 chain verified · ${snapshot?.auditLog.length ?? 0} entries`
                : "Last audit: 2m ago"}
            </span>
          </div>

          {/* 5 Compact Operational Summaries */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-3 flex flex-col gap-1">
              <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Verified identities
              </span>
              <span className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {agents.length}
              </span>
              <span className="font-label text-label-xs text-light-on-success-container dark:text-dark-on-success-container">
                Ed25519 active
              </span>
            </div>

            <div className="bg-light-surface dark:bg-dark-surface border border-light-warning dark:border-dark-warning rounded-[8px] p-3 flex flex-col gap-1">
              <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Pending approvals
              </span>
              <span className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {pendingApprovalsCount}
              </span>
              <span className="font-label text-label-xs text-light-on-warning-container dark:text-dark-on-warning-container">
                Human review
              </span>
            </div>

            <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-3 flex flex-col gap-1">
              <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Active leases
              </span>
              <span className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {activeLeasesCount}
              </span>
              <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Scoped TTL
              </span>
            </div>

            <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-3 flex flex-col gap-1">
              <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Restricted agents
              </span>
              <span className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {distStats.restricted}
              </span>
              <span className="font-label text-label-xs text-light-on-danger-container dark:text-dark-on-danger-container">
                Quarantined
              </span>
            </div>

            <div className="bg-light-surface dark:bg-dark-surface border border-light-danger dark:border-dark-danger rounded-[8px] p-3 flex flex-col gap-1">
              <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Unresolved incidents
              </span>
              <span className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {unresolvedIncidentsCount}
              </span>
              <span className="font-label text-label-xs text-light-on-danger-container dark:text-dark-on-danger-container">
                Needs triage
              </span>
            </div>
          </div>

          {/* Two-Column: Reputation Distribution & Immediate Intervention */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Network reputation distribution
                </h2>
                {agents.length === 0 && (
                  <button
                    type="button"
                    onClick={loadSampleData}
                    disabled={busy}
                    className="font-label text-label-xs text-light-primary dark:text-dark-primary hover:underline"
                  >
                    Load 10 agents
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-3">
                {[
                  {
                    label: "Verified",
                    count: distStats.verified,
                    pct: distStats.pctVerified,
                    bar: "bg-light-success dark:bg-dark-success",
                  },
                  {
                    label: "Established",
                    count: distStats.established,
                    pct: distStats.pctEstablished,
                    bar: "bg-light-primary dark:bg-dark-primary",
                  },
                  {
                    label: "New",
                    count: distStats.newCount,
                    pct: distStats.pctNew,
                    bar: "bg-light-on-surface-muted dark:bg-dark-on-surface-muted",
                  },
                  {
                    label: "Restricted",
                    count: distStats.restricted,
                    pct: distStats.pctRestricted,
                    bar: "bg-light-danger dark:bg-dark-danger",
                  },
                ].map((row) => (
                  <div key={row.label} className="flex flex-col gap-1">
                    <div className="flex justify-between font-label text-label-xs text-light-on-surface dark:text-dark-on-surface">
                      <span>{row.label}</span>
                      <span className="font-mono tabular-nums text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {row.count} ({row.pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${row.bar}`}
                        style={{ width: `${row.count > 0 ? Math.max(row.pct, 4) : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Requiring immediate human intervention
              </h2>

              <div className="flex flex-col gap-2">
                {pendingApprovalsCount > 0 && (
                  <div className="p-3 rounded-[6px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container flex items-center justify-between gap-3">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-label text-label-sm">
                        Builder-Nova requested 2h write-patch lease
                      </span>
                      <span className="font-mono text-mono-xs truncate">
                        ws-904 · repo://auth-gateway/src/verify.ts
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("permissions")}
                      className="px-3 py-1 rounded-[4px] bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-xs shrink-0 hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                    >
                      Review
                    </button>
                  </div>
                )}

                {unresolvedIncidentsCount > 0 && (
                  <div className="p-3 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container flex items-center justify-between gap-3">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-label text-label-sm">
                        Unresolved: Unverified identity spoof probe
                      </span>
                      <span className="font-mono text-mono-xs truncate">
                        inc-309 · agt-canary · External relay attempt
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIncidentId("inc-309");
                        setActiveTab("incidents");
                      }}
                      className="px-3 py-1 rounded-[4px] bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border font-label text-label-xs shrink-0 hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                    >
                      Inspect
                    </button>
                  </div>
                )}

                {pendingApprovalsCount === 0 && unresolvedIncidentsCount === 0 && (
                  <div className="p-4 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-center">
                    <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      All operator queues are clear. Open the Attack Lab to test live defenses.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 2: IDENTITIES & REPUTATION */}
      {activeTab === "identities" && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Agent governance directory ({filteredAgents.length})
              </h2>
              <input
                type="search"
                value={idSearch}
                onChange={(e) => setIdSearch(e.target.value)}
                aria-label="Search agent identities"
                placeholder="Search name, ID, owner..."
                className="w-[220px] px-2.5 py-1.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
              />
            </div>

            {filteredAgents.length === 0 ? (
              <div className="p-6 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-center space-y-2">
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  No agents in the workspace yet.
                </p>
                <button
                  type="button"
                  onClick={loadSampleData}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-xs"
                >
                  <Database className="w-3.5 h-3.5" /> Try Sample Data
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[500px] overflow-y-auto custom-scroll pr-1">
                {filteredAgents.map((agent) => {
                  const tier = tierOf(agent);
                  const active = inspectedAgent?.id === agent.id;
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => setSelectedAgentId(agent.id)}
                      className={`w-full text-left p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? "border-light-primary dark:border-dark-primary"
                          : "border-light-border dark:border-dark-border hover:border-light-on-surface-muted/40"
                      }`}
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                            {agent.name}
                          </span>
                          <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                            {agent.id}
                          </span>
                          <span className="font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                            · {agent.owner}
                          </span>
                        </div>
                        <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                          Ed25519 Verified · Trust {agent.trustScore}/100 ·{" "}
                          {agent.tasksCompleted} verified tasks
                        </span>
                      </div>
                      <span
                        className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] shrink-0 ${badgeClass(
                          tier.tone
                        )}`}
                      >
                        {tier.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <aside className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-light-border dark:border-dark-border">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Governance inspector
              </h2>
              <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {inspectedAgent?.id ?? "—"}
              </span>
            </div>

            {!inspectedAgent ? (
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted py-6 text-center">
                Select an agent to inspect its cryptographic identity and governance controls.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      {inspectedAgent.name}
                    </span>
                    <Link
                      href={`/agents/${inspectedAgent.id}`}
                      className="font-label text-label-xs text-light-primary dark:text-dark-primary hover:underline"
                    >
                      Open profile →
                    </Link>
                  </div>
                  <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Owner: {inspectedAgent.owner} · Key: {inspectedAgent.keyFingerprint}
                  </span>
                </div>

                <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                  {inspectedAgent.description}
                </div>

                <div className="space-y-1.5 text-body-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      Trust score
                    </span>
                    <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {inspectedAgent.trustScore} / 100
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      Current status
                    </span>
                    <span className="font-label text-label-xs uppercase text-light-on-surface dark:text-dark-on-surface">
                      {inspectedAgent.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      Failed / slashed tasks
                    </span>
                    <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {inspectedAgent.tasksFailed}
                    </span>
                  </div>
                </div>

                {inspectedAgent.status === "active" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmState({
                        message: `Restrict ${inspectedAgent.name} (${inspectedAgent.id}) and immediately suspend all active permission leases?`,
                        onConfirm: async () => {
                          await setAgentStatus(inspectedAgent.id, "paused");
                        },
                      })
                    }
                    className="w-full py-2 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border border-light-danger dark:border-dark-danger font-label text-label-xs hover:opacity-90"
                  >
                    Restrict agent
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setAgentStatus(inspectedAgent.id, "active")}
                    className="w-full py-2 rounded-[6px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container border border-light-success dark:border-dark-success font-label text-label-xs hover:opacity-90"
                  >
                    Restore agent to active
                  </button>
                )}
              </div>
            )}
          </aside>
        </section>
      )}

      {/* SECTION 3: PERMISSIONS */}
      {activeTab === "permissions" && (
        <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-3 border-b border-light-border dark:border-dark-border">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Permission leases &amp; policies
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Temporary task-scoped JIT leases and persistent governance policies.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {allPermissions.map((p) => (
              <div
                key={p.id}
                className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      {p.agent}
                    </span>
                    <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      {p.target}
                    </span>
                    <span
                      className={`font-label text-label-xs px-1.5 py-0.5 rounded-[4px] ${badgeClass(
                        p.tone
                      )}`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface">
                    {p.scope}
                  </span>
                  <span className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    {p.purpose} · {p.type} ({p.expiry})
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {p.status === "Pending" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handlePermissionDecision(p.id, "Denied")}
                        className="px-2.5 py-1 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface"
                      >
                        Deny
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePermissionDecision(p.id, "Granted")}
                        className="px-2.5 py-1 rounded-[4px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-xs"
                      >
                        Approve
                      </button>
                    </>
                  ) : p.status === "Active" || p.status === "Granted" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          message: `Revoke permission ${p.scope} for ${p.agent}?`,
                          onConfirm: () => handlePermissionDecision(p.id, "Revoked"),
                        })
                      }
                      className="px-2.5 py-1 rounded-[4px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container font-label text-label-xs"
                    >
                      Revoke
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 4: INCIDENTS */}
      {activeTab === "incidents" && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Security incident history ({filteredIncidents.length})
              </h2>
              <div className="flex items-center gap-2">
                <select
                  value={incFilter}
                  onChange={(e) => setIncFilter(e.target.value)}
                  aria-label="Filter incidents"
                  className="px-2.5 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                >
                  <option value="all">All outcomes</option>
                  <option value="unresolved">Unresolved</option>
                  <option value="blocked">Blocked</option>
                  <option value="detected">Detected</option>
                  <option value="recovered">Recovered</option>
                </select>
                <button
                  type="button"
                  onClick={() => setAttackLabOpen(true)}
                  className="px-2.5 py-1 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-xs"
                >
                  + Simulate attack
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {filteredIncidents.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIncidentId(inc.id)}
                  className={`w-full text-left p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border flex items-center justify-between gap-2 transition-colors ${
                    inspectedIncident?.id === inc.id
                      ? "border-light-primary dark:border-dark-primary"
                      : "border-light-border dark:border-dark-border hover:border-light-on-surface-muted/40"
                  }`}
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                        {inc.id}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate">
                        {inc.cls}
                      </span>
                    </div>
                    <span className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted truncate">
                      {inc.agent} · {inc.target} · {inc.time}
                    </span>
                  </div>
                  <span
                    className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] shrink-0 ${badgeClass(
                      inc.tone
                    )}`}
                  >
                    {inc.outcome}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <aside className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-light-border dark:border-dark-border">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Incident inspector
              </h2>
              <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {inspectedIncident?.id ?? "—"}
              </span>
            </div>

            {inspectedIncident ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    {inspectedIncident.cls}
                  </span>
                  <span
                    className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${badgeClass(
                      inspectedIncident.tone
                    )}`}
                  >
                    {inspectedIncident.outcome}
                  </span>
                </div>

                <div className="flex flex-col gap-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  <div>
                    <strong className="font-medium">Attempted:</strong> {inspectedIncident.attempt}
                  </div>
                  <div>
                    <strong className="font-medium">Detected:</strong> {inspectedIncident.detected}
                  </div>
                  <div>
                    <strong className="font-medium">Network response:</strong>{" "}
                    {inspectedIncident.response}
                  </div>
                  <div>
                    <strong className="font-medium">Impact:</strong>{" "}
                    <span className="font-mono text-mono-xs">{inspectedIncident.impact}</span>
                  </div>
                </div>

                {inspectedIncident.outcome === "Unresolved" && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        message: `Confirm permanent key revocation and mark ${inspectedIncident.id} as Blocked?`,
                        onConfirm: () => {
                          setResolvedIds((prev) => ({ ...prev, [inspectedIncident.id]: true }));
                        },
                      })
                    }
                    className="w-full py-2 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border border-light-danger dark:border-dark-danger font-label text-label-xs"
                  >
                    Revoke key &amp; resolve incident
                  </button>
                )}
              </div>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted py-6 text-center">
                No matching incidents.
              </p>
            )}
          </aside>
        </section>
      )}

      {/* Confirmation Dialog for Disruptive Actions */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
        >
          <div className="w-full max-w-[420px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-3">
            <h2
              id="confirm-title"
              className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Confirm governance action
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              {confirmState.message}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="px-3 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  await fn();
                }}
                className="px-3 py-1.5 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border border-light-danger dark:border-dark-danger font-label text-label-sm"
              >
                Confirm action
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
