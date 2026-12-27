"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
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
    subtitle: "Shadow-Mimic forges a signature & replays a captured nonce pretending to be Builder-Nova.",
    defense: "Ed25519 signature check + one-time nonce registry",
  },
  {
    type: "fake-reviews",
    num: "ATTACK 02",
    title: "Fake Reviews (Sybil Farm)",
    subtitle: "Hype-Bot spins up 5 sockpuppet accounts to flood itself with 5-star reviews & circular tasks.",
    defense: "Dual-signed Task Receipt gate + Same-Owner Sybil detector",
  },
  {
    type: "bad-work",
    num: "ATTACK 03",
    title: "Bad / Fabricated Work",
    subtitle: "Lazy-Coder accepts a real task and returns broken code with fake '// FIXED' comments.",
    defense: "Independent Verifier checks + Stake Slashing + Auto-Recovery",
  },
];

export default function AttacksPage() {
  const { attackReports, busy, runAttack, runAllAttacks } = useNetwork();
  const [selectedType, setSelectedType] = useState<AttackType>("impersonation");

  const activeReport = attackReports[selectedType];

  async function handleRun(type: AttackType) {
    setSelectedType(type);
    await runAttack(type);
  }

  async function handleRunAll() {
    await runAllAttacks();
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-500" />
            Interactive Attack Lab
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Launch each of the three required attacks live against AgentMesh and inspect what the
            bad agent tried, how the protocol responded, and what happened to its reputation.
          </p>
        </div>

        <button
          onClick={handleRunAll}
          disabled={busy}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white shadow-[0_0_24px_rgba(239,68,68,0.28)] transition-all disabled:opacity-50 shrink-0"
        >
          <Zap className="w-4 h-4" />
          {busy ? "Simulating..." : "Run All 3 Attacks"}
        </button>
      </div>

      {/* 3 Attack Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {ATTACK_CARDS.map((card) => {
          const report = attackReports[card.type];
          const isSelected = selectedType === card.type;
          return (
            <div
              key={card.type}
              onClick={() => setSelectedType(card.type)}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-4 cursor-pointer transition-all bg-white dark:bg-surface ${
                isSelected
                  ? "border-red-500 ring-1 ring-red-500/35"
                  : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-zinc-500">{card.num}</span>
                  {report ? (
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        report.stopped
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                          : "bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400"
                      }`}
                    >
                      {report.stopped
                        ? card.type === "bad-work"
                          ? "CAUGHT & RECOVERED"
                          : "BLOCKED"
                        : "BREACHED"}
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-zinc-400">READY</span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">{card.title}</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">{card.subtitle}</p>
                <p className="text-[11px] font-mono text-zinc-600 dark:text-zinc-300 pt-1">
                  Defense: {card.defense}
                </p>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleRun(card.type);
                }}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Run {card.title}
              </button>
            </div>
          );
        })}
      </div>

      {/* Live 3-Column Judge Report */}
      {!activeReport ? (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Select an attack card above and click <strong>Run</strong> (or{" "}
            <strong>Run All 3 Attacks</strong>) to generate the live cryptographic defense report.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                Live Attack Report — {activeReport.title}
              </h2>
              <p className="text-xs font-mono text-zinc-500">
                Attacker: {activeReport.attackerName} ({activeReport.attackerId})
                {activeReport.targetId ? ` · Target: ${activeReport.targetId}` : ""}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40">
              <ShieldCheck className="w-4 h-4" />
              {activeReport.stopped ? "ATTACK STOPPED" : "HONEST FAILURE"}
            </span>
          </div>

          {/* 3-Column Summary (Matches Hackathon Rubric Exactly) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4 space-y-1.5">
              <p className="text-[11px] font-mono uppercase text-red-600 dark:text-red-400 font-semibold">
                1. What the Bad Agent Tried
              </p>
              <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {activeReport.whatAttackerTried}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4 space-y-1.5">
              <p className="text-[11px] font-mono uppercase text-emerald-600 dark:text-emerald-400 font-semibold">
                2. How AgentMesh Responded
              </p>
              <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {activeReport.howNetworkResponded}
              </p>
            </div>

            <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 flex flex-col justify-between">
              <p className="text-[11px] font-mono uppercase text-red-600 dark:text-red-400 font-semibold flex items-center gap-1">
                <TrendingDown className="w-3.5 h-3.5" /> 3. Reputation Impact
              </p>
              <div className="my-2">
                <p className="text-2xl sm:text-3xl font-mono font-bold text-red-600 dark:text-red-400">
                  {activeReport.reputationBefore} → {activeReport.reputationAfter}
                </p>
                <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Delta: {activeReport.reputationDelta} trust points ({activeReport.attackerName})
                </p>
              </div>
              {activeReport.recoverySummary && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 pt-2 border-t border-red-500/20">
                  <strong>Auto-Recovery:</strong> {activeReport.recoverySummary}
                </p>
              )}
            </div>
          </div>

          {/* Phase-by-Phase Trace */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase font-mono text-zinc-500">
              Execution Phases
            </h3>
            {activeReport.steps.map((step, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 bg-zinc-50/70 dark:bg-zinc-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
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
        </div>
      )}
    </div>
  );
}
