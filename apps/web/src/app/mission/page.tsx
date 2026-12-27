"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  FileCode2,
  KeyRound,
  Loader2,
  Play,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useNetwork } from "@/components/NetworkProvider";

export default function MissionPage() {
  const { lastMission, busy, runMission, snapshot, loadSampleData } = useNetwork();
  const [animating, setAnimating] = useState(false);
  const [revealedSteps, setRevealedSteps] = useState(0);

  const agents = snapshot?.agents ?? [];

  // Smooth step-by-step live reveal animation when a mission runs
  useEffect(() => {
    if (!lastMission) {
      setRevealedSteps(0);
      setAnimating(false);
      return;
    }
    if (!animating) {
      setRevealedSteps(lastMission.steps.length);
      return;
    }
    if (revealedSteps >= lastMission.steps.length) {
      setAnimating(false);
      return;
    }
    const timer = setTimeout(() => {
      setRevealedSteps((prev) => prev + 1);
    }, 340);
    return () => clearTimeout(timer);
  }, [lastMission, animating, revealedSteps]);

  async function handleRunMission() {
    setRevealedSteps(0);
    setAnimating(true);
    const res = await runMission();
    if (!res) {
      setAnimating(false);
    }
  }

  const builderName =
    agents.find((a) => a.id === lastMission?.builderId)?.name ??
    lastMission?.builderId ??
    "Auto-Discovered Builder";
  const verifierName =
    agents.find((a) => a.id === lastMission?.verifierId)?.name ??
    lastMission?.verifierId ??
    "Auto-Discovered Verifier";

  const visibleSteps = lastMission ? lastMission.steps.slice(0, revealedSteps) : [];
  const progressPct =
    lastMission && lastMission.steps.length > 0
      ? Math.round((revealedSteps / lastMission.steps.length) * 100)
      : 0;

  const stage1Done = revealedSteps >= 2;
  const stage2Done = revealedSteps >= 5;
  const stage3Done = Boolean(lastMission?.success && revealedSteps >= (lastMission?.steps.length ?? 7));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3.5">
      {/* Top Banner */}
      <div className="shrink-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white">
              3-Agent Security Audit Mission
            </h1>
            {animating ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full border bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300">
                <Loader2 className="w-3 h-3 animate-spin" /> EXECUTING ({progressPct}%)
              </span>
            ) : lastMission ? (
              <span
                className={`text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full border ${
                  lastMission.success
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                    : "bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400"
                }`}
              >
                {lastMission.success ? `VERIFIED COMPLETE · ${lastMission.durationMs}ms` : "HALTED"}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Autonomous discovery → Just-in-Time lease → real code patch → independent 4/4 verification.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {agents.length === 0 ? (
            <button
              onClick={loadSampleData}
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              <Database className="w-4 h-4" /> Load 10-Agent Sample Data First
            </button>
          ) : (
            <button
              onClick={handleRunMission}
              disabled={busy || animating}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all disabled:opacity-50"
            >
              {animating || busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              {animating ? "Running Pipeline..." : "Run 3-Agent Audit"}
            </button>
          )}
        </div>
      </div>

      {/* Animated Progress Bar */}
      {animating && (
        <div className="shrink-0 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${Math.max(12, progressPct)}%` }}
          />
        </div>
      )}

      {/* 3-Stage Pipeline Cards */}
      <div className="shrink-0 grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          {
            stage: "1 · Scout & Discover",
            agent: "Scout-Alpha",
            desc: lastMission
              ? `Found ${lastMission.issuesFound.length} flaws & selected ${builderName}.`
              : "Scans 3 synthetic files and discovers the top-trust partner.",
            active: animating && revealedSteps < 2,
            done: stage1Done,
          },
          {
            stage: "2 · JIT Lease & Patch",
            agent: builderName,
            desc: lastMission?.lease
              ? `Patched 3 files under lease ${lastMission.lease.id} (${lastMission.lease.status}).`
              : "Stakes 10 trust, receives write:patch lease, signs deliverable.",
            active: animating && revealedSteps >= 2 && revealedSteps < 5,
            done: stage2Done,
          },
          {
            stage: "3 · Independent Verify",
            agent: verifierName,
            desc: lastMission?.receipt
              ? `4/4 automated checks passed. Receipt ${lastMission.receipt.id} co-signed.`
              : "Independently runs assertions before co-signing receipt.",
            active: animating && revealedSteps >= 5 && !stage3Done,
            done: stage3Done,
          },
        ].map((card, i) => (
          <div
            key={i}
            className={`rounded-xl border px-4 py-3 bg-white dark:bg-surface transition-all ${
              card.active
                ? "border-amber-500 ring-1 ring-amber-500/40"
                : card.done
                  ? "border-emerald-500/50"
                  : "border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase text-zinc-500">{card.stage}</span>
              {card.active ? (
                <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
              ) : card.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <Clock className="w-4 h-4 text-zinc-400" />
              )}
            </div>
            <h3 className="text-sm font-bold mt-1 text-zinc-900 dark:text-white">{card.agent}</h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">{card.desc}</p>
          </div>
        ))}
      </div>

      {/* Main Contained Scrollable 2-Column Workspace */}
      {!lastMission ? (
        <div className="flex-1 min-h-[220px] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 flex items-center justify-center p-8 text-center">
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md">
            {agents.length === 0
              ? 'Load the 10-agent sample dataset from the top bar ("Try Sample Data"), then run the live 3-agent security audit.'
              : 'Click "Run 3-Agent Audit" above to watch Scout, Builder, and Verifier collaborate step by step.'}
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Box: Contained Scroll for Discovery + Lease + Verifier Checks */}
          <div className="lg:col-span-5 min-h-[300px] lg:min-h-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface flex flex-col overflow-hidden">
            <div className="shrink-0 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-900 dark:text-white">
              Discovery Breakdown, Lease &amp; Verifier Checks
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-3.5 space-y-3.5">
              {lastMission.builderDiscovery && (
                <div className="space-y-2">
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-2.5">
                    {lastMission.builderDiscovery.reason}
                  </p>
                  <div className="space-y-1.5">
                    {lastMission.builderDiscovery.candidates.map((c) => (
                      <div
                        key={c.agentId}
                        className="flex items-center justify-between text-xs px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-semibold text-zinc-900 dark:text-white">
                            {c.agentName}
                          </span>
                          {!c.eligible && c.rejectionReason && (
                            <p className="text-[10px] text-zinc-500 truncate">{c.rejectionReason}</p>
                          )}
                        </div>
                        <span
                          className={`font-mono text-[11px] font-bold shrink-0 ${
                            c.eligible ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-400"
                          }`}
                        >
                          {c.eligible ? `Score ${c.compositeScore}` : "SKIPPED"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lastMission.lease && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5" /> JIT Permission Lease
                    </span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                      {lastMission.lease.status}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300">
                    {lastMission.lease.id} · [{lastMission.lease.scopes.join(", ")}]
                  </p>
                </div>
              )}

              {lastMission.checks.length > 0 && stage3Done && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    Verifier Checks ({lastMission.checks.filter((c) => c.passed).length}/
                    {lastMission.checks.length})
                  </h3>
                  {lastMission.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="flex items-start gap-2 text-xs p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900/70"
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-semibold text-zinc-900 dark:text-white">
                          {chk.id} · {chk.name}
                        </p>
                        <p className="text-[11px] text-zinc-500">{chk.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Box: Contained Scroll for Live Trace + Real Code Diffs */}
          <div className="lg:col-span-7 min-h-[300px] lg:min-h-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface flex flex-col overflow-hidden">
            <div className="shrink-0 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs font-semibold text-zinc-900 dark:text-white">
              <span>Live Signed Trace &amp; Code Patches</span>
              <span className="font-mono text-[11px] text-zinc-500">
                {visibleSteps.length}/{lastMission.steps.length} steps
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-3.5 space-y-4">
              <div className="space-y-2">
                {visibleSteps.map((s) => (
                  <div
                    key={s.step}
                    className="flex items-start gap-2.5 p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/70 text-xs"
                  >
                    <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono font-bold flex items-center justify-center shrink-0">
                      {s.step}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-semibold text-zinc-900 dark:text-white">
                          {s.agentName} <ArrowRight className="w-3 h-3 inline mx-0.5" /> {s.title}
                        </span>
                        {s.signaturePreview && (
                          <span className="text-[10px] font-mono text-zinc-500">
                            sig:{s.signaturePreview}
                          </span>
                        )}
                      </div>
                      <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">{s.detail}</p>
                    </div>
                  </div>
                ))}
              </div>

              {lastMission.diffs.length > 0 && stage2Done && (
                <div className="space-y-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                    <FileCode2 className="w-4 h-4 text-emerald-500" />
                    Real Code Diffs (Before → After)
                  </h3>
                  {lastMission.diffs.map((d) => (
                    <div
                      key={d.path}
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden"
                    >
                      <div className="px-3 py-1 text-[11px] font-mono bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-b border-zinc-200 dark:border-zinc-800">
                        {d.path}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 text-[10px] font-mono">
                        <pre className="p-2.5 bg-red-500/5 text-red-700 dark:text-red-300 overflow-x-auto whitespace-pre-wrap">
                          {d.before}
                        </pre>
                        <pre className="p-2.5 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300 overflow-x-auto whitespace-pre-wrap">
                          {d.after}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
