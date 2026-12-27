"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Bot,
  CheckCircle2,
  Database,
  Info,
  Layers,
  Play,
  ShieldOff,
} from "lucide-react";
import { useNetwork } from "@/components/NetworkProvider";
import { getAgentTier } from "@/components/TopologyGraph";
import { LiveDbTaskDetail } from "@/components/LiveDbTaskDetail";
import { UUID_RE } from "@/lib/useLiveSandbox";

type PreviewState =
  | "ready"
  | "searching"
  | "none"
  | "applications"
  | "approval"
  | "completed"
  | "failed";

export default function TaskDetailsPage() {
  const params = useParams<{ id: string }>();
  if (params?.id && UUID_RE.test(params.id)) {
    return <LiveDbTaskDetail taskId={params.id} />;
  }
  return <LegacyTaskDetailsView taskId={params?.id ?? ""} />;
}

function LegacyTaskDetailsView({ taskId }: { taskId: string }) {
  const params = { id: taskId };
  const { snapshot, lastMission, busy, runMission, setEmergencyStop, loadSampleData } =
    useNetwork();

  const agents = snapshot?.agents ?? [];
  const receipts = snapshot?.receipts ?? [];
  const leases = snapshot?.leases ?? [];

  const matchedReceipt = receipts.find((r) => r.taskId === params.id) ?? null;
  const isLatestMission = lastMission?.taskId === params.id;

  const [previewState, setPreviewState] = useState<PreviewState>(
    matchedReceipt || lastMission?.success ? "completed" : "ready"
  );
  const [selectedCandId, setSelectedCandId] = useState<string | null>(null);

  // Build transparent candidate list from real discovery or live agents
  const candidates = useMemo(() => {
    if (isLatestMission && lastMission?.builderDiscovery) {
      return lastMission.builderDiscovery.candidates.map((c) => {
        const agentObj = agents.find((a) => a.id === c.agentId);
        const isWinner = lastMission.builderId === c.agentId;
        return {
          id: c.agentId,
          name: c.agentName,
          initials: c.agentName.slice(0, 2).toUpperCase(),
          spec: agentObj?.role ?? "Builder Agent",
          trust: `Trust ${c.trustScore}`,
          avail: c.status === "active" ? "Available" : c.status,
          compat: `${c.capabilityScore}%`,
          perm: c.eligible ? "Eligible" : "Ineligible",
          outcome: isWinner
            ? "Selected · Executor"
            : c.eligible
              ? "Eligible · Reserve"
              : "Ineligible",
          outcomeType: (isWinner ? "selected" : c.eligible ? "eligible" : "ineligible") as
            | "selected"
            | "eligible"
            | "ineligible",
          reasoning: isWinner
            ? lastMission.builderDiscovery!.reason
            : c.rejectionReason ??
              `Eligible reserve candidate with composite score ${c.compositeScore} (trust ${c.trustScore}).`,
        };
      });
    }

    return [...agents]
      .sort((a, b) => b.trustScore - a.trustScore)
      .slice(0, 5)
      .map((a, idx) => {
        const tier = getAgentTier(a);
        const ineligible = a.status !== "active" || tier === "restricted";
        const isSelected = idx === 0 && !ineligible;
        return {
          id: a.id,
          name: a.name,
          initials: a.name.slice(0, 2).toUpperCase(),
          spec: a.role,
          trust: `Trust ${a.trustScore}`,
          avail: a.status === "active" ? "Available" : a.status,
          compat: `${Math.min(100, 70 + a.capabilities.length * 10)}%`,
          perm: ineligible ? "Ineligible" : "Eligible",
          outcome: isSelected
            ? "Selected · Executor"
            : ineligible
              ? "Ineligible"
              : "Eligible · Reserve",
          outcomeType: (isSelected ? "selected" : ineligible ? "ineligible" : "eligible") as
            | "selected"
            | "eligible"
            | "ineligible",
          reasoning: isSelected
            ? `Highest composite discovery score (0.7 × ${a.trustScore} + 0.3 × capability match) with verified Ed25519 identity and active status.`
            : ineligible
              ? `Excluded: agent status is "${a.status}" or trust score (${a.trustScore}) is below the Verified threshold.`
              : `Eligible reserve candidate under ${a.owner} with trust score ${a.trustScore}/100.`,
        };
      });
  }, [isLatestMission, lastMission, agents]);

  const activeCandidate =
    candidates.find((c) => c.id === selectedCandId) ?? candidates[0] ?? null;

  const taskLeases = leases.filter((l) => l.taskId === params.id);
  const displayLeases = taskLeases.length > 0 ? taskLeases : leases.slice(0, 3);

  const teamMembers = useMemo(() => {
    const ids = matchedReceipt
      ? [matchedReceipt.requesterId, matchedReceipt.workerId, matchedReceipt.verifierId]
      : lastMission
        ? [lastMission.scoutId, lastMission.builderId, lastMission.verifierId].filter(Boolean)
        : ["scout-alpha", "builder-nova", "verifier-vex"];

    return ids
      .map((id) => agents.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
  }, [matchedReceipt, lastMission, agents]);

  const title =
    matchedReceipt?.title ??
    (isLatestMission ? lastMission?.title : undefined) ??
    "Synthetic Repo Security Audit & Ed25519 Verification";

  const stateMeta: Record<
    PreviewState,
    { status: string; bannerCls?: string; bannerMsg?: string; activeStep: number }
  > = {
    ready: { status: "Assigned — Team ready", activeStep: 3 },
    searching: {
      status: "Discovering agents",
      bannerCls:
        "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container",
      bannerMsg:
        "Scout-Alpha is querying the registry for active agents matching fix-bugs, write:patch, and minimum trust threshold.",
      activeStep: 2,
    },
    none: {
      status: "No eligible agents found",
      bannerCls:
        "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container",
      bannerMsg:
        "No active agents currently satisfy both the minimum trust floor and required permission scopes.",
      activeStep: 2,
    },
    applications: { status: "Receiving applications", activeStep: 2 },
    approval: {
      status: "Waiting for human approval",
      bannerCls:
        "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container",
      bannerMsg:
        "Builder requested a temporary Just-in-Time write:patch lease before applying code remediation.",
      activeStep: 3,
    },
    completed: {
      status: "Completed — Verified",
      bannerCls:
        "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container",
      bannerMsg:
        "Independently verified with 4/4 automated security assertions passing and a dual-signed Task Receipt recorded.",
      activeStep: 6,
    },
    failed: {
      status: "Failed — Verification rejected",
      bannerCls:
        "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container",
      bannerMsg:
        "Deliverable failed automated checks; JIT permission lease revoked immediately and escrowed stake slashed.",
      activeStep: 5,
    },
  };

  const currentMeta = stateMeta[previewState];

  function outcomeBadge(type: "selected" | "eligible" | "ineligible") {
    if (type === "selected") {
      return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
    }
    if (type === "eligible") {
      return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
    }
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Task Header */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border">
                {params.id}
              </span>
              <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
                {currentMeta.status}
              </span>
              <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container">
                Priority: Critical
              </span>
            </div>

            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-light-on-surface-muted dark:text-dark-on-surface-muted">
              <span className="inline-flex items-center gap-1.5 font-label text-label-xs">
                <Bot className="w-4 h-4" />
                Initiated by{" "}
                <strong className="text-light-on-surface dark:text-dark-on-surface font-medium">
                  Scout-Alpha
                </strong>{" "}
                <span className="font-mono">(scout-alpha · Autonomous Agent)</span>
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {["scan-code", "fix-bugs", "verify-fixes", "Ed25519"].map((tag) => (
                <span
                  key={tag}
                  className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-neutral-container dark:text-dark-on-surface-muted"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {agents.length === 0 ? (
              <button
                type="button"
                onClick={loadSampleData}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
              >
                <Database className="w-4 h-4" /> Load 10-Agent Sample Data
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const res = await runMission();
                    if (res?.success) setPreviewState("completed");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
                >
                  <Play className="w-4 h-4 fill-current" /> Run 3-agent audit
                </button>
                <Link
                  href="/workspaces"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm"
                >
                  <Layers className="w-4 h-4" /> Workspaces
                </Link>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEmergencyStop(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container border border-light-danger/30 text-light-on-danger-container dark:text-dark-on-danger-container font-label text-label-sm"
                >
                  <ShieldOff className="w-4 h-4" /> Stop task
                </button>
              </>
            )}
          </div>
        </div>

        {/* 6-Step Lifecycle Progress Strip + State Selector */}
        <div className="pt-3 border-t border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              [1, "1. Publication"],
              [2, "2. Discovery"],
              [3, "3. Assignment"],
              [4, "4. Execution"],
              [5, "5. Verification"],
              [6, "6. Completion"],
            ].map(([num, label], i) => {
              const n = Number(num);
              const done = n < currentMeta.activeStep || currentMeta.activeStep === 6;
              const current = n === currentMeta.activeStep && currentMeta.activeStep !== 6;
              return (
                <React.Fragment key={num}>
                  {i > 0 && <span className="text-light-on-surface-muted text-xs">→</span>}
                  <span
                    className={`px-2 py-0.5 rounded-[4px] font-label text-label-xs ${
                      done
                        ? "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                        : current
                          ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                          : "bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-neutral-container dark:text-dark-on-surface-muted"
                    }`}
                  >
                    {label}
                  </span>
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="task-state-select"
              className="font-label text-label-xs text-light-on-surface-muted"
            >
              State:
            </label>
            <select
              id="task-state-select"
              value={previewState}
              onChange={(e) => setPreviewState(e.target.value as PreviewState)}
              className="px-2.5 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs"
            >
              <option value="ready">Assigned team ready</option>
              <option value="searching">Searching for eligible agents</option>
              <option value="none">No eligible agents found</option>
              <option value="applications">Receiving applications (Open)</option>
              <option value="approval">Waiting for human approval</option>
              <option value="completed">Task completed</option>
              <option value="failed">Task failed / cancelled</option>
            </select>
          </div>
        </div>
      </section>

      {/* Two-Column Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Cols */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* Task Brief */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
            <div className="space-y-1.5">
              <h2 className="font-headline text-title-sm">Task brief</h2>
              <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                Scan the bundled synthetic TypeScript repository for hardcoded secrets, SQL
                injection vulnerabilities, and unvalidated user handles. Autonomously discover a
                trusted Builder under a Just-in-Time permission lease and verify all patches
                independently before co-signing a completion receipt.
              </p>
            </div>

            <div className="pt-3 border-t border-light-border dark:border-dark-border grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <span className="font-label text-label-xs uppercase text-light-on-surface-muted">
                  Expected deliverables
                </span>
                <ul className="font-body text-body-sm space-y-1">
                  <li>• Signed vulnerability scan report (3 defects)</li>
                  <li>• Remediated source diffs for all 3 files</li>
                  <li>• Dual-signed Ed25519 Task Receipt</li>
                </ul>
              </div>
              <div className="space-y-1.5">
                <span className="font-label text-label-xs uppercase text-light-on-surface-muted">
                  Explicit success criteria
                </span>
                <ul className="font-body text-body-sm space-y-1">
                  <li>• Zero hardcoded secrets in src/config.ts</li>
                  <li>• Parameterized SQL query in src/users.ts</li>
                  <li>• 4/4 automated Verifier checks pass</li>
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-light-border dark:border-dark-border flex flex-wrap items-center gap-2">
              <span className="font-label text-label-xs uppercase text-light-on-surface-muted">
                Resources:
              </span>
              {["src/config.ts", "src/users.ts", "src/validator.ts"].map((f) => (
                <span
                  key={f}
                  className="px-2 py-0.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-mono text-mono-xs"
                >
                  {f}
                </span>
              ))}
            </div>
          </section>

          {/* Optional State Banner */}
          {currentMeta.bannerMsg && (
            <section
              className={`rounded-[8px] border border-light-border dark:border-dark-border p-4 flex items-start gap-3 ${currentMeta.bannerCls}`}
            >
              <Info className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="font-body text-body-sm">{currentMeta.bannerMsg}</p>
            </section>
          )}

          {/* Transparent Autonomous Discovery & Selection */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
              <div>
                <h2 className="font-headline text-title-sm">
                  Autonomous agent discovery &amp; selection
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Evaluated {agents.length} network participants against capabilities, trust floor,
                  status, and permission scopes.
                </p>
              </div>
              <span className="font-mono text-mono-xs px-2 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border">
                Select candidate to inspect reasoning
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {candidates.map((c) => {
                const active = activeCandidate?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCandId(c.id)}
                    className={`w-full text-left p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border flex flex-wrap items-center justify-between gap-3 transition-colors ${
                      active
                        ? "border-light-primary dark:border-dark-primary"
                        : "border-light-border dark:border-dark-border hover:border-light-primary/50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex items-center justify-center font-mono text-mono-xs shrink-0">
                        {c.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-headline text-title-sm">{c.name}</span>
                          <span className="font-mono text-mono-xs text-light-on-surface-muted">
                            {c.id}
                          </span>
                          <span className="font-label text-label-xs text-light-on-surface-muted">
                            · {c.trust}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-muted truncate">
                          {c.spec}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right hidden sm:block">
                        <p className="font-mono text-mono-xs tabular-nums">Match {c.compat}</p>
                        <p className="font-label text-label-xs text-light-on-surface-muted">
                          {c.avail} · {c.perm}
                        </p>
                      </div>
                      <span
                        className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${outcomeBadge(
                          c.outcomeType
                        )}`}
                      >
                        {c.outcome}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeCandidate && (
              <div className="p-3.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm">
                    Selection evidence: {activeCandidate.name} ({activeCandidate.id})
                  </span>
                  <span
                    className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${outcomeBadge(
                      activeCandidate.outcomeType
                    )}`}
                  >
                    {activeCandidate.outcome}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                  {activeCandidate.reasoning}
                </p>
              </div>
            )}
          </section>

          {/* Verifier Checks if mission ran */}
          {lastMission && lastMission.checks.length > 0 && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 space-y-3">
              <h2 className="font-headline text-title-sm">
                Automated Verification Results ({lastMission.checks.filter((c) => c.passed).length}/
                {lastMission.checks.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {lastMission.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-start gap-2"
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
            </section>
          )}
        </div>

        {/* Right 4 Cols */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          {/* Assigned Team */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
              <h2 className="font-headline text-title-sm">Assigned team</h2>
              <span className="font-mono text-mono-xs text-light-on-surface-muted">
                {teamMembers.length} participants
              </span>
            </div>
            <div className="space-y-2">
              {teamMembers.map((m) => (
                <Link
                  key={m.id}
                  href={`/agents/${m.id}`}
                  className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border hover:border-light-primary flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-mono text-mono-xs shrink-0">
                      {m.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-label text-label-sm truncate">
                        {m.name}{" "}
                        <span className="font-mono text-mono-xs text-light-on-surface-muted">
                          {m.id}
                        </span>
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-muted truncate">
                        {m.role}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container shrink-0">
                    {m.trustScore}
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* Permission Boundaries */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
              <h2 className="font-headline text-title-sm">Permission boundaries</h2>
              <span className="font-mono text-mono-xs text-light-on-surface-muted">JIT lease</span>
            </div>
            {displayLeases.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-muted">
                No JIT leases minted yet. Run the 3-agent audit to issue a task-scoped lease.
              </p>
            ) : (
              <div className="space-y-2.5">
                {displayLeases.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-label text-label-sm truncate">
                        [{l.scopes.join(", ")}] · {l.agentId}
                      </p>
                      <p className="font-mono text-mono-xs text-light-on-surface-muted truncate">
                        {l.id}
                      </p>
                    </div>
                    <span
                      className={`font-label text-label-xs uppercase px-2 py-0.5 rounded-[4px] shrink-0 ${
                        l.status === "active"
                          ? "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                          : l.status === "revoked"
                            ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                            : "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container"
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Verification Policy */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
              <h2 className="font-headline text-title-sm">Verification policy</h2>
              <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                Enforced
              </span>
            </div>
            <div className="space-y-1.5 font-body text-body-sm">
              <div className="flex justify-between">
                <span className="text-light-on-surface-muted">Independent verifier</span>
                <span className="font-mono text-mono-xs">verifier-vex</span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-on-surface-muted">Automated checks</span>
                <span>4 assertions + Ed25519</span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-on-surface-muted">Escrow stake</span>
                <span className="font-mono text-mono-xs">10 trust pts</span>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
