"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  Play,
  ShieldCheck,
  TrendingDown,
  Zap,
} from "lucide-react";
import type { AttackType } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";

const ATTACK_CARDS: Array<{
  type: AttackType;
  num: string;
  title: string;
  subtitle: string;
  defense: string;
}> = [
  {
    type: "impersonation",
    num: "Attack 01",
    title: "Identity Impersonation",
    subtitle: "Shadow-Mimic forges an Ed25519 signature and replays a captured nonce as Builder-Nova.",
    defense: "Ed25519 signature check + one-time nonce registry",
  },
  {
    type: "fake-reviews",
    num: "Attack 02",
    title: "Fake Reviews (Sybil Farm)",
    subtitle: "Hype-Bot spins up 5 sockpuppets to flood 5-star reviews and circular self-tasks.",
    defense: "Task Receipt gate + Same-Owner Sybil detector",
  },
  {
    type: "bad-work",
    num: "Attack 03",
    title: "Bad / Fabricated Work",
    subtitle: "Lazy-Coder accepts a real task and submits broken code with fake '// FIXED' comments.",
    defense: "Verifier assertions + Stake Slashing + Auto-Recovery",
  },
];

export default function AttacksPage() {
  const { attackReports, busy, runAttack, runAllAttacks, snapshot, loadSampleData } = useNetwork();
  const [selectedType, setSelectedType] = useState<AttackType>("impersonation");
  const [animatingType, setAnimatingType] = useState<AttackType | "all" | null>(null);
  const [revealedPhases, setRevealedPhases] = useState(0);

  const agents = snapshot?.agents ?? [];
  const activeReport = attackReports[selectedType];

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
    }, 400);
    return () => clearTimeout(timer);
  }, [activeReport, animatingType, revealedPhases]);

  async function handleRun(type: AttackType) {
    setSelectedType(type);
    setRevealedPhases(0);
    setAnimatingType(type);
    const res = await runAttack(type);
    if (!res) setAnimatingType(null);
  }

  async function handleRunAll() {
    setRevealedPhases(0);
    setAnimatingType("all");
    const res = await runAllAttacks();
    if (!res) setAnimatingType(null);
  }

  const isRunning = Boolean(animatingType) || busy;
  const visibleSteps = activeReport ? activeReport.steps.slice(0, revealedPhases) : [];
  const animationComplete =
    Boolean(activeReport) && revealedPhases >= (activeReport?.steps.length ?? 0);

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-2xl">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Trust &amp; Safety · Attack Lab
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Run Impersonation, Fake Reviews (Sybil), and Bad Work live against AgentMesh and inspect
            each cryptographic defense report.
          </p>
        </div>

        {agents.length === 0 ? (
          <button
            type="button"
            onClick={loadSampleData}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
          >
            <Database className="w-4 h-4" /> Load 10-Agent Sample Data
          </button>
        ) : (
          <button
            type="button"
            onClick={handleRunAll}
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger font-label text-label-md hover:opacity-90 disabled:opacity-50"
          >
            {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            <span>{isRunning ? "Running simulation..." : "Run all 3 attacks"}</span>
          </button>
        )}
      </section>

      {/* 3 Attack Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {ATTACK_CARDS.map((card) => {
          const report = attackReports[card.type];
          const isSelected = selectedType === card.type;
          const cardRunning = animatingType === card.type || animatingType === "all";
          return (
            <article
              key={card.type}
              onClick={() => {
                setSelectedType(card.type);
                setAnimatingType(null);
              }}
              className={`rounded-[8px] border p-4 flex flex-col justify-between gap-4 cursor-pointer transition-colors bg-light-surface dark:bg-dark-surface ${
                isSelected
                  ? "border-light-primary dark:border-dark-primary ring-1 ring-light-primary/30 dark:ring-dark-primary/30"
                  : "border-light-border dark:border-dark-border hover:bg-light-canvas dark:hover:bg-dark-surface-elevated"
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    {card.num}
                  </span>
                  {cardRunning ? (
                    <span className="inline-flex items-center gap-1 font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container">
                      <Loader2 className="w-3 h-3 animate-spin" /> Running
                    </span>
                  ) : report ? (
                    <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                      {card.type === "bad-work" ? "Caught & Recovered" : "Blocked"}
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
                  handleRun(card.type);
                }}
                disabled={isRunning || agents.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:opacity-90 disabled:opacity-40"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Run {card.title}
              </button>
            </article>
          );
        })}
      </section>

      {/* Contained Scrollable Live Attack Report */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col max-h-[520px] overflow-hidden">
        <header className="shrink-0 px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
              {activeReport ? `Live report — ${activeReport.title}` : "Live attack report"}
            </h2>
            {activeReport && (
              <p className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Attacker: {activeReport.attackerName} ({activeReport.attackerId})
                {activeReport.targetId ? ` · Target: ${activeReport.targetId}` : ""}
              </p>
            )}
          </div>

          {animatingType ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] font-mono text-mono-xs bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Simulating phase {Math.min(revealedPhases + 1, activeReport?.steps.length ?? 1)}…
            </span>
          ) : activeReport ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] font-mono text-mono-xs bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <ShieldCheck className="w-3.5 h-3.5" />
              {activeReport.stopped ? "Attack stopped" : "Honest failure"}
            </span>
          ) : null}
        </header>

        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
          {!activeReport ? (
            <div className="py-10 text-center">
              <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {agents.length === 0
                  ? 'Load the 10-agent sample dataset ("Try Sample Data"), then run any attack above.'
                  : 'Click "Run" on any attack card above to watch the live defense report stream here.'}
              </p>
            </div>
          ) : (
            <>
              {animationComplete && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-3.5 space-y-1">
                    <p className="font-label text-label-xs uppercase text-light-danger dark:text-dark-danger">
                      1. What the bad agent tried
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      {activeReport.whatAttackerTried}
                    </p>
                  </div>

                  <div className="rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-3.5 space-y-1">
                    <p className="font-label text-label-xs uppercase text-light-success dark:text-dark-success">
                      2. How AgentMesh responded
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      {activeReport.howNetworkResponded}
                    </p>
                  </div>

                  <div className="rounded-[6px] border border-light-danger/30 dark:border-dark-danger/30 bg-light-danger-container/60 dark:bg-dark-danger-container/50 p-3.5 flex flex-col justify-between">
                    <p className="font-label text-label-xs uppercase text-light-on-danger-container dark:text-dark-on-danger-container flex items-center gap-1">
                      <TrendingDown className="w-3.5 h-3.5" /> 3. Reputation impact
                    </p>
                    <div className="my-1.5">
                      <p className="font-kpi text-kpi-value text-light-on-danger-container dark:text-dark-on-danger-container tabular-nums">
                        {activeReport.reputationBefore} → {activeReport.reputationAfter}
                      </p>
                      <p className="font-mono text-mono-xs text-light-on-danger-container/80 dark:text-dark-on-danger-container/80">
                        Delta: {activeReport.reputationDelta} ({activeReport.attackerName})
                      </p>
                    </div>
                    {activeReport.recoverySummary && (
                      <p className="font-body text-body-sm text-light-on-success-container dark:text-dark-on-success-container pt-2 border-t border-light-border dark:border-dark-border">
                        <strong>Auto-Recovery:</strong> {activeReport.recoverySummary}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {visibleSteps.map((step, idx) => (
                  <div
                    key={idx}
                    className="rounded-[6px] border border-light-border dark:border-dark-border p-3 bg-light-canvas dark:bg-dark-canvas flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        {step.outcome === "recovered" ? (
                          <CheckCircle2 className="w-4 h-4 text-light-success dark:text-dark-success shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-light-warning dark:text-dark-warning shrink-0" />
                        )}
                        <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                          {step.phase}
                        </span>
                        <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          ({step.actor})
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {step.attempt}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                        → {step.detail}
                      </p>
                    </div>
                    <span className="font-mono text-mono-xs uppercase px-2 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated self-start sm:self-center shrink-0">
                      {step.outcome}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
