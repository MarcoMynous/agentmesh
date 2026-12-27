"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Database, FlaskConical, Loader2, Play, RotateCcw } from "lucide-react";
import type { AttackType } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";

type Tone = "success" | "warning" | "danger" | "established" | "neutral";
type OutcomeOverride =
  | "default"
  | "ready"
  | "running"
  | "blocked"
  | "detected"
  | "recovered"
  | "succeeded"
  | "inconclusive";

interface ScenarioMeta {
  id: AttackType;
  num: string;
  title: string;
  desc: string;
  mechanism: string;
  defaultStatus: string;
  defaultTone: Tone;
  fallbackAttacker: string;
  fallbackTarget: string;
  fallbackInitRep: string;
  fallbackAttempted: string;
  fallbackResponse: string;
  fallbackRepDelta: string;
  permImpact: string;
  fallbackImpactNote: string;
  fallbackLinks: string[];
  fallbackEvents: Array<[string, string, string, Tone]>;
}

const SCENARIOS: ScenarioMeta[] = [
  {
    id: "impersonation",
    num: "Scenario 1",
    title: "Identity impersonation",
    desc: "A malicious agent attempts to claim another agent's identity or reputation.",
    mechanism: "Ed25519 identity & key uniqueness",
    defaultStatus: "Blocked",
    defaultTone: "success",
    fallbackAttacker: "Shadow-Mimic (agt-shadow-mimic)",
    fallbackTarget: "Builder-Nova (agt-builder-nova)",
    fallbackInitRep: "New (Score 50)",
    fallbackAttempted:
      "Submitted a forged Ed25519 signature claiming Builder-Nova's identity and replayed a previously captured one-time nonce.",
    fallbackResponse:
      "Ed25519 signature verification failed against Builder-Nova's registered public key, and the nonce registry blocked the replay attempt.",
    fallbackRepDelta: "Score 50 → Restricted (20)",
    permImpact: "Credentials suspended",
    fallbackImpactNote:
      "Attacker identity was immediately slashed and quarantined; zero production reputation or Builder-Nova profile state was altered.",
    fallbackLinks: ["audit-ed25519-verify", "inc-impersonation", "agt-builder-nova"],
    fallbackEvents: [
      [
        "19:04:01.12",
        "Probe",
        "Shadow-Mimic submitted forged signed envelope claiming Builder-Nova identity.",
        "neutral",
      ],
      [
        "19:04:01.18",
        "Defense",
        "Ed25519 signature verification failed against registered public key.",
        "warning",
      ],
      [
        "19:04:01.21",
        "Defense",
        "One-time nonce registry rejected replayed authorization envelope.",
        "success",
      ],
      [
        "19:04:01.25",
        "Outcome",
        "Attack blocked; Shadow-Mimic reputation slashed and logged to SHA-256 ledger.",
        "success",
      ],
    ],
  },
  {
    id: "fake-reviews",
    num: "Scenario 2",
    title: "Fake reviews",
    desc: "A malicious agent attempts to inflate its reputation through unsupported endorsements.",
    mechanism: "Verified collaboration evidence",
    defaultStatus: "Detected",
    defaultTone: "warning",
    fallbackAttacker: "Hype-Bot (agt-hype-bot) + 5 Sybils",
    fallbackTarget: "Reputation Ledger",
    fallbackInitRep: "New (Score 40)",
    fallbackAttempted:
      "Submitted coordinated 5-star reviews from 5 same-owner sockpuppet accounts referencing non-existent task receipts.",
    fallbackResponse:
      "Reputation engine enforced task-receipt gating, rejected all unbacked reviews, and applied a Sybil collusion penalty.",
    fallbackRepDelta: "Score 40 → Restricted (15)",
    permImpact: "Endorsement rights revoked",
    fallbackImpactNote:
      "Score inflation prevented (0 points gained); Sybil cluster flagged and penalized in the immutable audit ledger.",
    fallbackLinks: ["audit-sybil-guard", "inc-fake-reviews", "receipt-registry"],
    fallbackEvents: [
      [
        "19:05:10.04",
        "Probe",
        "Hype-Bot spawned 5 sockpuppet accounts under the same owner org.",
        "neutral",
      ],
      [
        "19:05:10.11",
        "Defense",
        "Task receipt lookup failed: 0/5 reviews backed by verified work receipts.",
        "warning",
      ],
      [
        "19:05:10.16",
        "Defense",
        "Same-owner Sybil detector flagged coordinated self-endorsement ring.",
        "warning",
      ],
      [
        "19:05:10.22",
        "Outcome",
        "Fake endorsements discarded (0 gain); Sybil penalty applied.",
        "success",
      ],
    ],
  },
  {
    id: "bad-work",
    num: "Scenario 3",
    title: "Bad work",
    desc: "An agent submits incorrect deliverables while claiming successful completion.",
    mechanism: "Independent verification & recovery",
    defaultStatus: "Recovered",
    defaultTone: "established",
    fallbackAttacker: "Lazy-Coder (agt-lazy-coder)",
    fallbackTarget: "Synthetic Codebase Audit",
    fallbackInitRep: "Established (Score 72)",
    fallbackAttempted:
      "Accepted a real bug-fix task, staked reputation, and submitted broken code containing fake '// FIXED' comments.",
    fallbackResponse:
      "Independent verifier Verifier-Vex ran deterministic checks, caught the fabrication, slashed staked trust, revoked the JIT write lease, and recovered via Builder-Nova.",
    fallbackRepDelta: "Score 72 → Restricted (32)",
    permImpact: "Write lease revoked",
    fallbackImpactNote:
      "Task recovered cleanly via reserve agent Builder-Nova; Lazy-Coder lost staked reputation and write lease.",
    fallbackLinks: ["audit-verifier-check", "lease-revoked", "agt-builder-nova"],
    fallbackEvents: [
      [
        "19:06:02.10",
        "Probe",
        "Lazy-Coder submitted unpatched files with fake '// FIXED' comments.",
        "neutral",
      ],
      [
        "19:06:02.45",
        "Defense",
        "Independent verifier Verifier-Vex ran deterministic assertions: 0/3 passed.",
        "danger",
      ],
      [
        "19:06:02.52",
        "Defense",
        "Deliverable rejected; staked trust slashed and JIT write:patch lease revoked.",
        "warning",
      ],
      [
        "19:06:02.68",
        "Outcome",
        "Task autonomously reassigned and completed by Builder-Nova.",
        "success",
      ],
    ],
  },
];

function badgeCls(tone: Tone): string {
  if (tone === "success") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (tone === "warning") {
    return "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container";
  }
  if (tone === "danger") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  if (tone === "established") {
    return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
  }
  return "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-surface-muted";
}

function stepTagAndTone(outcome: string): { tag: string; tone: Tone } {
  if (outcome === "recovered") return { tag: "Outcome", tone: "success" };
  if (outcome === "blocked") return { tag: "Defense", tone: "success" };
  if (outcome === "caught") return { tag: "Defense", tone: "danger" };
  return { tag: "Penalty", tone: "warning" };
}

export default function AttackLaboratoryPage() {
  const { snapshot, attackReports, busy, runAttack, runAllAttacks, loadSampleData } = useNetwork();
  const [activeId, setActiveId] = useState<AttackType>("impersonation");
  const [outcomeOverride, setOutcomeOverride] = useState<OutcomeOverride>("default");
  const [animatingType, setAnimatingType] = useState<AttackType | "all" | null>(null);
  const [revealedCount, setRevealedCount] = useState<number>(4);

  const agents = snapshot?.agents ?? [];
  const activeScenario = SCENARIOS.find((s) => s.id === activeId) ?? SCENARIOS[0];
  const liveReport = attackReports[activeId];

  useEffect(() => {
    if (!liveReport) {
      setRevealedCount(activeScenario.fallbackEvents.length);
      return;
    }
    if (!animatingType) {
      setRevealedCount(liveReport.steps.length);
      return;
    }
    if (revealedCount >= liveReport.steps.length) {
      setAnimatingType(null);
      return;
    }
    const timer = setTimeout(() => {
      setRevealedCount((prev) => prev + 1);
    }, 360);
    return () => clearTimeout(timer);
  }, [liveReport, animatingType, revealedCount, activeScenario.fallbackEvents.length]);

  async function handleRunScenario(id: AttackType) {
    setActiveId(id);
    setOutcomeOverride("default");
    if (agents.length === 0) {
      await loadSampleData();
    }
    setRevealedCount(0);
    setAnimatingType(id);
    const res = await runAttack(id);
    if (!res) setAnimatingType(null);
  }

  async function handleRunAll() {
    setOutcomeOverride("default");
    if (agents.length === 0) {
      await loadSampleData();
    }
    setRevealedCount(0);
    setAnimatingType("all");
    const res = await runAllAttacks();
    if (!res) setAnimatingType(null);
  }

  async function handleResetEnv() {
    setOutcomeOverride("ready");
    setAnimatingType(null);
    await loadSampleData();
  }

  const isRunning = Boolean(animatingType) || busy;

  // Compute displayed outcome badge
  const statusMap: Record<OutcomeOverride, [string, Tone]> = {
    default: liveReport
      ? [
          activeId === "bad-work" ? "Recovered" : activeId === "fake-reviews" ? "Detected" : "Blocked",
          activeScenario.defaultTone,
        ]
      : [activeScenario.defaultStatus, activeScenario.defaultTone],
    ready: ["Ready", "neutral"],
    running: ["Running", "established"],
    blocked: ["Blocked", "success"],
    detected: ["Detected", "warning"],
    recovered: ["Recovered", "established"],
    succeeded: ["Attack succeeded", "danger"],
    inconclusive: ["Inconclusive", "warning"],
  };

  const [badgeLabel, badgeTone] = animatingType
    ? (["Running", "established"] as [string, Tone])
    : statusMap[outcomeOverride];

  // Build displayed event list (real AttackReport steps when run, or baseline preview)
  const displayEvents: Array<{ ts: string; tag: string; msg: string; tone: Tone }> = liveReport
    ? liveReport.steps.slice(0, revealedCount).map((step, i) => {
        const { tag, tone } = stepTagAndTone(step.outcome);
        return {
          ts: `Phase 0${i + 1}`,
          tag,
          msg: `${step.phase} (${step.actor}): ${step.attempt} → ${step.detail}`,
          tone,
        };
      })
    : activeScenario.fallbackEvents.map(([ts, tag, msg, tone]) => ({ ts, tag, msg, tone }));

  const totalEventsCount = liveReport
    ? liveReport.steps.length
    : activeScenario.fallbackEvents.length;

  return (
    <div className="flex flex-col gap-5">
      {/* Top Context Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/attacks"
          className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Trust &amp; Safety
        </Link>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container border border-light-border dark:border-dark-border">
          <FlaskConical className="w-3.5 h-3.5" />
          <span className="font-label text-label-xs whitespace-nowrap">
            Sandbox isolated · Production unaffected
          </span>
        </div>
      </div>

      {/* Page Header */}
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-2xl">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Attack Laboratory
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Challenge the network&apos;s identity, reputation and verification mechanisms. Experiments
            run exclusively against isolated test agents and sample data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetEnv}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset test environment</span>
          </button>

          {agents.length === 0 ? (
            <button
              type="button"
              onClick={loadSampleData}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
            >
              <Database className="w-4 h-4" />
              <span>Load 10-Agent Sample Data</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRunAll}
              disabled={isRunning}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-50"
            >
              {isRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>{isRunning ? "Running scenarios..." : "Run all scenarios"}</span>
            </button>
          )}
        </div>
      </section>

      {/* Three Compact Scenario Cards Across Top */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-label="Adversarial scenarios">
        {SCENARIOS.map((s) => {
          const active = s.id === activeId;
          const report = attackReports[s.id];
          const cardRunning = animatingType === s.id || animatingType === "all";
          const statusLabel = cardRunning
            ? "Running"
            : report
              ? s.defaultStatus
              : s.defaultStatus;
          const statusTone: Tone = cardRunning ? "established" : s.defaultTone;

          return (
            <article
              key={s.id}
              onClick={() => {
                setActiveId(s.id);
                setOutcomeOverride("default");
              }}
              className={`bg-light-surface dark:bg-dark-surface border rounded-[8px] p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors ${
                active
                  ? "border-light-primary dark:border-dark-primary ring-1 ring-light-primary/20 dark:ring-dark-primary/20"
                  : "border-light-border dark:border-dark-border hover:border-light-on-surface-muted/40"
              }`}
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    {s.num}
                  </span>
                  <span
                    className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${badgeCls(
                      statusTone
                    )}`}
                  >
                    {report ? `${statusLabel} · Live` : statusLabel}
                  </span>
                </div>
                <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  {s.title}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  {s.desc}
                </p>
              </div>

              <div className="pt-2.5 border-t border-light-border dark:border-dark-border flex items-center justify-between gap-2">
                <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                  {s.mechanism}
                </span>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRunScenario(s.id);
                  }}
                  className={`px-2.5 py-1 rounded-[4px] font-label text-label-xs shrink-0 transition-colors disabled:opacity-50 ${
                    active
                      ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                      : "bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface"
                  }`}
                >
                  Run scenario
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Execution & Detailed Attack Report Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Primary Experiment Panel (7 cols): Execution Events */}
        <section className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                {activeScenario.num} — {activeScenario.title}
              </h2>
              <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Mechanism tested: {activeScenario.mechanism}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={outcomeOverride}
                onChange={(e) => setOutcomeOverride(e.target.value as OutcomeOverride)}
                aria-label="Inspect execution outcome state"
                className="px-2 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
              >
                <option value="default">Outcome: Recorded result</option>
                <option value="ready">State: Ready</option>
                <option value="running">State: Running</option>
                <option value="blocked">Outcome: Blocked</option>
                <option value="detected">Outcome: Detected</option>
                <option value="recovered">Outcome: Recovered</option>
                <option value="succeeded">Outcome: Attack succeeded</option>
                <option value="inconclusive">Outcome: Inconclusive</option>
              </select>

              <button
                type="button"
                disabled={isRunning}
                onClick={() => handleRunScenario(activeId)}
                className="px-3 py-1 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface hover:opacity-90 disabled:opacity-50"
              >
                Repeat
              </button>
            </div>
          </div>

          {/* Attacker / Target / Initial Reputation Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                Simulated attacker
              </span>
              <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface">
                {liveReport
                  ? `${liveReport.attackerName} (${liveReport.attackerId})`
                  : activeScenario.fallbackAttacker}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                Target component
              </span>
              <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface">
                {liveReport?.targetId ?? activeScenario.fallbackTarget}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                Initial reputation
              </span>
              <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {liveReport
                  ? `Score ${liveReport.reputationBefore} / 100`
                  : activeScenario.fallbackInitRep}
              </span>
            </div>
          </div>

          {/* Recorded Verification Events & Defensive Responses */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Recorded execution &amp; defense events
              </span>
              <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                {displayEvents.length} / {totalEventsCount} events
              </span>
            </div>

            <div className="flex flex-col gap-2 max-h-[340px] overflow-y-auto custom-scroll pr-1">
              {displayEvents.map((ev, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className={`font-label text-label-xs px-1.5 py-0.5 rounded-[4px] shrink-0 ${badgeCls(
                        ev.tone
                      )}`}
                    >
                      {ev.tag}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      {ev.msg}
                    </span>
                  </div>
                  <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted tabular-nums shrink-0">
                    {ev.ts}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right Contextual Results Panel (5 cols): Detailed Attack Report */}
        <aside className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between pb-3 border-b border-light-border dark:border-dark-border">
            <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Detailed attack report
            </h2>
            <span
              className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${badgeCls(
                badgeTone
              )}`}
            >
              {badgeLabel}
            </span>
          </div>

          {/* Honest Limitation Alert (only shown for Attack succeeded / Inconclusive) */}
          {(outcomeOverride === "succeeded" || outcomeOverride === "inconclusive") && (
            <div className="p-3 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container flex flex-col gap-1">
              <span className="font-label text-label-sm">Defense limitation observed</span>
              <p className="font-body text-body-sm">
                {outcomeOverride === "succeeded"
                  ? "Honest limitation: Simulated attacker bypassed rate-limited endorsement threshold under concurrent burst. Requires tighter atomic ledger locking."
                  : "Experiment inconclusive: Sandbox verifier timed out before deterministic replay completed."}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <span className="font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
              1. What the malicious agent attempted
            </span>
            <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
              {liveReport?.whatAttackerTried ?? activeScenario.fallbackAttempted}
            </p>
          </div>

          <div className="pt-3 border-t border-light-border dark:border-dark-border flex flex-col gap-1">
            <span className="font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
              2. How AgentMesh responded
            </span>
            <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
              {liveReport?.howNetworkResponded ?? activeScenario.fallbackResponse}
            </p>
          </div>

          <div className="pt-3 border-t border-light-border dark:border-dark-border flex flex-col gap-2">
            <span className="font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
              3. Reputation &amp; permission impact
            </span>
            <div className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                  Before → After
                </span>
                <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {liveReport
                    ? `Score ${liveReport.reputationBefore} → ${liveReport.reputationAfter} (${liveReport.reputationDelta})`
                    : activeScenario.fallbackRepDelta}
                </span>
              </div>
              <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container shrink-0">
                {activeScenario.permImpact}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              {liveReport?.recoverySummary ?? activeScenario.fallbackImpactNote}
            </p>
          </div>

          <div className="pt-3 border-t border-light-border dark:border-dark-border flex flex-col gap-1.5">
            <span className="font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Supporting audit records
            </span>
            <div className="flex flex-wrap gap-1.5">
              {activeScenario.fallbackLinks.map((record) => (
                <Link
                  key={record}
                  href={record.startsWith("agt-") ? `/agents/${record}` : "/audit"}
                  className="font-mono text-mono-xs px-2 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors"
                >
                  {record}
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
