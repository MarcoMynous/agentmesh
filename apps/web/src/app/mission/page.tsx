"use client";

import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCode2,
  KeyRound,
  Play,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useNetwork } from "@/components/NetworkProvider";

export default function MissionPage() {
  const { lastMission, busy, runMission, snapshot } = useNetwork();

  const builderName =
    snapshot?.agents.find((a) => a.id === lastMission?.builderId)?.name ??
    lastMission?.builderId ??
    "Auto-Discovered Builder";
  const verifierName =
    snapshot?.agents.find((a) => a.id === lastMission?.verifierId)?.name ??
    lastMission?.verifierId ??
    "Auto-Discovered Verifier";

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white">
              3-Agent Security Audit Mission
            </h1>
            {lastMission && (
              <span
                className={`text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full border ${
                  lastMission.success
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                    : "bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400"
                }`}
              >
                {lastMission.success ? `VERIFIED COMPLETE · ${lastMission.durationMs}ms` : "HALTED"}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Watch <strong>Scout-Alpha</strong> scan a real synthetic codebase, autonomously discover
            the most trusted Builder &amp; Verifier, mint a Just-in-Time permission lease, patch 3
            vulnerabilities, and verify 4/4 automated checks.
          </p>
        </div>

        <button
          onClick={runMission}
          disabled={busy}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_24px_rgba(16,185,129,0.3)] transition-all disabled:opacity-50 shrink-0"
        >
          <Play className="w-4 h-4 fill-current" />
          {busy ? "Running Audit..." : "Run 3-Agent Audit"}
        </button>
      </div>

      {/* 3-Stage Pipeline Visualizer */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            stage: "1 · Scout & Discover",
            agent: "Scout-Alpha",
            desc: lastMission
              ? `Found ${lastMission.issuesFound.length} defects & autonomously selected ${builderName}.`
              : "Scans 3 synthetic files and queries the registry without human intervention.",
            done: Boolean(lastMission && lastMission.issuesFound.length > 0),
          },
          {
            stage: "2 · JIT Lease & Patch",
            agent: builderName,
            desc: lastMission?.lease
              ? `Patched 3 files under lease ${lastMission.lease.id} (${lastMission.lease.status}).`
              : "Stakes 10 trust points, receives scoped write:patch lease, signs deliverable.",
            done: Boolean(lastMission && lastMission.diffs.length > 0),
          },
          {
            stage: "3 · Independent Verify",
            agent: verifierName,
            desc: lastMission?.receipt
              ? `4/4 automated checks passed. Receipt ${lastMission.receipt.id} co-signed.`
              : "Runs objective assertions against patched code before issuing a Task Receipt.",
            done: Boolean(lastMission?.success),
          },
        ].map((card, i) => (
          <div
            key={i}
            className={`rounded-xl border p-4 bg-white dark:bg-surface transition-all ${
              card.done
                ? "border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.08)]"
                : "border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase text-zinc-500">{card.stage}</span>
              {card.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <Clock className="w-4 h-4 text-zinc-400" />
              )}
            </div>
            <h3 className="text-sm font-bold mt-1.5 text-zinc-900 dark:text-white">{card.agent}</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{card.desc}</p>
          </div>
        ))}
      </div>

      {!lastMission ? (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Click <strong>Run 3-Agent Audit</strong> above to execute the live cryptographic
            collaboration pipeline.
          </p>
        </div>
      ) : (
        <>
          {/* Discovery Decision & JIT Lease + Execution Trace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Discovery Breakdown & JIT Lease */}
            <div className="lg:col-span-5 space-y-4">
              {lastMission.builderDiscovery && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4 space-y-3">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Autonomous Discovery Decision
                  </h2>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-2.5">
                    {lastMission.builderDiscovery.reason}
                  </p>
                  <div className="space-y-1.5">
                    {lastMission.builderDiscovery.candidates.map((c) => (
                      <div
                        key={c.agentId}
                        className="flex items-center justify-between text-xs px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800"
                      >
                        <div>
                          <span className="font-semibold text-zinc-900 dark:text-white">
                            {c.agentName}
                          </span>
                          {!c.eligible && c.rejectionReason && (
                            <p className="text-[11px] text-zinc-500">{c.rejectionReason}</p>
                          )}
                        </div>
                        <span
                          className={`font-mono text-[11px] font-bold ${
                            c.eligible ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-400"
                          }`}
                        >
                          {c.eligible ? `Score ${c.compositeScore}` : "INELIGIBLE"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Bonus: JIT Permission Lease Card */}
              {lastMission.lease && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4" /> Bonus: Just-in-Time Permission Lease
                    </span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                      {lastMission.lease.status}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-zinc-700 dark:text-zinc-300">
                    Lease {lastMission.lease.id} · Scope [{lastMission.lease.scopes.join(", ")}]
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Scoped strictly to task <span className="font-mono">{lastMission.taskId}</span>{" "}
                    and automatically expired once Verifier-Vex co-signed the receipt.
                  </p>
                </div>
              )}

              {/* Verifier Checks */}
              {lastMission.checks.length > 0 && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4 space-y-2.5">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    Verifier Automated Checks ({lastMission.checks.filter((c) => c.passed).length}/
                    {lastMission.checks.length})
                  </h2>
                  {lastMission.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="flex items-start gap-2 text-xs p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900/70"
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-semibold text-zinc-900 dark:text-white">
                          {chk.id} · {chk.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{chk.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Before/After Code Diffs + Step Trace */}
            <div className="lg:col-span-7 space-y-4">
              {lastMission.diffs.length > 0 && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4 space-y-3">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                    <FileCode2 className="w-4 h-4 text-emerald-500" />
                    Real Code Patches Applied (Before → After)
                  </h2>
                  <div className="space-y-3">
                    {lastMission.diffs.map((d) => (
                      <div
                        key={d.path}
                        className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden"
                      >
                        <div className="px-3 py-1.5 text-[11px] font-mono bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-b border-zinc-200 dark:border-zinc-800">
                          {d.path}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 text-[11px] font-mono">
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
                </div>
              )}

              {/* Signed Step-by-Step Trace */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4 space-y-2.5">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Signed Collaboration Trace
                </h2>
                <div className="space-y-2">
                  {lastMission.steps.map((s) => (
                    <div
                      key={s.step}
                      className="flex items-start gap-3 p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800/70 text-xs"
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
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
