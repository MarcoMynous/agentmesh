"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  Play,
  ShieldAlert,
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
    num: "ATTACK 01",
    title: "Identity Impersonation",
    subtitle: "Forges an Ed25519 signature & replays a captured nonce as Builder-Nova.",
    defense: "Ed25519 signature check + one-time nonce registry",
  },
  {
    type: "fake-reviews",
    num: "ATTACK 02",
    title: "Fake Reviews (Sybil)",
    subtitle: "Spins up 5 sockpuppets to flood 5-star reviews & circular self-tasks.",
    defense: "Task Receipt gate + Same-Owner Sybil detector",
  },
  {
    type: "bad-work",
    num: "ATTACK 03",
    title: "Bad / Fabricated Work",
    subtitle: "Accepts a real task and submits broken code with fake '// FIXED' comments.",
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
    }, 420);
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
    <div className="flex-1 min-h-0 flex flex-col gap-3.5">
      {/* Header */}
      <div className="shrink-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-500" />
            Interactive Attack Lab
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Run any attack to watch the defense animate live and stream the judge report inside the
            scrollable box below.
          </p>
        </div>

        {agents.length === 0 ? (
          <button
            onClick={loadSampleData}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shrink-0"
          >
            <Database className="w-4 h-4" /> Load 10-Agent Sample Data First
          </button>
        ) : (
          <button
            onClick={handleRunAll}
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.28)] transition-all disabled:opacity-50 shrink-0"
          >
            {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            {isRunning ? "Running Simulation..." : "Run All 3 Attacks"}
          </button>
        )}
      </div>

      {/* 3 Attack Cards */}
      <div className="shrink-0 grid grid-cols-1 md:grid-cols-3 gap-3">
        {ATTACK_CARDS.map((card) => {
          const report = attackReports[card.type];
          const isSelected = selectedType === card.type;
          const cardRunning = animatingType === card.type || animatingType === "all";
          return (
            <div
              key={card.type}
              onClick={() => {
                setSelectedType(card.type);
                setAnimatingType(null);
              }}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 cursor-pointer transition-all bg-white dark:bg-surface ${
                isSelected
                  ? "border-red-500 ring-1 ring-red-500/35"
                  : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-zinc-500">{card.num}</span>
                  {cardRunning ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/40">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" /> RUNNING
                    </span>
                  ) : report ? (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400">
                      {card.type === "bad-work" ? "CAUGHT & RECOVERED" : "BLOCKED"}
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-zinc-400">READY</span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{card.title}</h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{card.subtitle}</p>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleRun(card.type);
                }}
                disabled={isRunning || agents.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:opacity-90 transition-opacity disabled:opacity-40"
              >
                <Play className="w-3 h-3 fill-current" /> Run {card.title}
              </button>
            </div>
          );
        })}
      </div>

      {/* Contained Scrollable Live Attack Report Box */}
      <div className="flex-1 min-h-[280px] lg:min-h-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              {activeReport ? `Live Report — ${activeReport.title}` : "Live Attack Report Console"}
            </h2>
            {activeReport && (
              <p className="text-[11px] font-mono text-zinc-500">
                Attacker: {activeReport.attackerName} ({activeReport.attackerId})
                {activeReport.targetId ? ` · Target: ${activeReport.targetId}` : ""}
              </p>
            )}
          </div>

          {animatingType ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-amber-500/15 text-amber-500 border border-amber-500/40">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              SIMULATING PHASE {Math.min(revealedPhases + 1, activeReport?.steps.length ?? 1)}…
            </span>
          ) : activeReport ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40">
              <ShieldCheck className="w-3.5 h-3.5" />
              {activeReport.stopped ? "ATTACK STOPPED" : "HONEST FAILURE"}
            </span>
          ) : null}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-4 space-y-4">
          {!activeReport ? (
            <div className="h-full flex items-center justify-center text-center py-8">
              <p className="text-sm text-zinc-500 max-w-md">
                {agents.length === 0
                  ? 'Load the 10-agent sample dataset first ("Try Sample Data"), then click any attack card to watch AgentMesh defend in real time.'
                  : 'Click "Run" on any attack card above (or "Run All 3 Attacks") to watch the live cryptographic defense report.'}
              </p>
            </div>
          ) : (
            <>
              {/* 3-Column Rubric Summary */}
              {animationComplete && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3.5 space-y-1">
                    <p className="text-[10px] font-mono uppercase text-red-600 dark:text-red-400 font-semibold">
                      1. What the Bad Agent Tried
                    </p>
                    <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {activeReport.whatAttackerTried}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3.5 space-y-1">
                    <p className="text-[10px] font-mono uppercase text-emerald-600 dark:text-emerald-400 font-semibold">
                      2. How AgentMesh Responded
                    </p>
                    <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {activeReport.howNetworkResponded}
                    </p>
                  </div>

                  <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3.5 flex flex-col justify-between">
                    <p className="text-[10px] font-mono uppercase text-red-600 dark:text-red-400 font-semibold flex items-center gap-1">
                      <TrendingDown className="w-3.5 h-3.5" /> 3. Reputation Impact
                    </p>
                    <div className="my-1.5">
                      <p className="text-2xl font-mono font-bold text-red-600 dark:text-red-400">
                        {activeReport.reputationBefore} → {activeReport.reputationAfter}
                      </p>
                      <p className="text-[11px] font-mono text-zinc-500">
                        Delta: {activeReport.reputationDelta} trust points ({activeReport.attackerName})
                      </p>
                    </div>
                    {activeReport.recoverySummary && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300 pt-1.5 border-t border-red-500/20">
                        <strong>Auto-Recovery:</strong> {activeReport.recoverySummary}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Live Streaming Phases */}
              <div className="space-y-2">
                {visibleSteps.map((step, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50/70 dark:bg-zinc-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        {step.outcome === "recovered" ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                        )}
                        <span className="text-xs font-bold text-zinc-900 dark:text-white">
                          {step.phase}
                        </span>
                        <span className="text-[11px] font-mono text-zinc-500">({step.actor})</span>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">{step.attempt}</p>
                      <p className="text-xs font-medium text-zinc-900 dark:text-zinc-200">
                        → {step.detail}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded-full self-start sm:self-center shrink-0 ${
                        step.outcome === "recovered"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : step.outcome === "penalized"
                            ? "bg-red-500/15 text-red-600 dark:text-red-400"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {step.outcome}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
