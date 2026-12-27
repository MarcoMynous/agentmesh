"use client";

import React, { useState } from "react";
import {
  AlertOctagon,
  CheckCircle2,
  Power,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
} from "lucide-react";
import type { AuditCategory } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";

const FILTERS: Array<{ id: "all" | AuditCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "discovery", label: "Discovery" },
  { id: "lease", label: "JIT Leases" },
  { id: "teamwork", label: "Teamwork" },
  { id: "trust", label: "Trust" },
  { id: "attack", label: "Attacks" },
  { id: "human_control", label: "Kill Switch" },
];

export default function AuditPage() {
  const {
    snapshot,
    chainVerification,
    tamperTestResult,
    busy,
    verifyChain,
    simulateTamper,
    setAgentStatus,
  } = useNetwork();
  const [filter, setFilter] = useState<"all" | AuditCategory>("all");

  const entries = [...(snapshot?.auditLog ?? [])].reverse();
  const filtered = filter === "all" ? entries : entries.filter((e) => e.category === filter);
  const agents = snapshot?.agents ?? [];

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3.5">
      {/* Header + Integrity Controls */}
      <div className="shrink-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white">
            Human Control &amp; Cryptographic Audit Ledger
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            SHA-256 hash-chained ledger showing every action and why — scroll inside each panel.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={verifyChain}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Verify SHA-256 Chain
          </button>
          <button
            onClick={simulateTamper}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors"
          >
            <ShieldOff className="w-3.5 h-3.5" /> Test Tamper Detection
          </button>
        </div>
      </div>

      {/* Status Alerts */}
      {(chainVerification || tamperTestResult) && (
        <div className="shrink-0 grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {chainVerification && (
            <div
              className={`rounded-xl border px-3.5 py-2 text-xs flex items-center gap-2 ${
                chainVerification.valid
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-mono font-semibold truncate">{chainVerification.message}</span>
            </div>
          )}
          {tamperTestResult && (
            <div className="rounded-xl border border-red-500/50 bg-red-500/10 px-3.5 py-2 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 shrink-0" />
              <span className="font-mono truncate">
                Tamper Caught: {tamperTestResult.message}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main Split: Contained Scrollable Audit Log + Contained Scrollable Kill Switches */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 min-h-[320px] lg:min-h-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface flex flex-col overflow-hidden">
          <div className="shrink-0 px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5 flex-wrap">
            <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400 mr-1" />
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors border ${
                  filter === f.id
                    ? "bg-zinc-900 text-white dark:bg-emerald-500 dark:text-zinc-950 border-transparent"
                    : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-3 space-y-2.5">
            {filtered.map((entry) => {
              const badgeColor =
                entry.category === "attack"
                  ? "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30"
                  : entry.category === "human_control"
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                    : entry.category === "lease"
                      ? "bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/25"
                      : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25";

              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-zinc-400">
                        #{entry.index + 1}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${badgeColor}`}
                      >
                        {entry.action}
                      </span>
                      <span className="text-xs font-mono text-zinc-500">{entry.actorId}</span>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
                    {entry.reason}
                  </p>

                  <div className="text-[10px] font-mono text-zinc-400 flex items-center gap-2 flex-wrap pt-1 border-t border-zinc-200/70 dark:border-zinc-800/70">
                    <span>prev:{entry.prevHash.slice(0, 10)}…</span>
                    <span>→</span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      sha256:{entry.hash.slice(0, 14)}…
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Contained Scrollable Quick Kill Switches */}
        <div className="lg:col-span-4 min-h-[260px] lg:min-h-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface flex flex-col overflow-hidden">
          <div className="shrink-0 p-3.5 border-b border-zinc-200 dark:border-zinc-800">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Quick Kill Switches ({agents.length})
            </h2>
            <p className="text-[11px] text-zinc-500">
              Pausing revokes active JIT leases immediately.
            </p>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-3 space-y-2">
            {agents.length === 0 ? (
              <p className="text-xs text-zinc-500 p-2">
                No agents registered yet. Click &quot;Try Sample Data&quot; in the header.
              </p>
            ) : (
              agents.map((a) => {
                const active = a.status === "active";
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                        {a.name}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-500">
                        trust {a.trustScore} · {a.status}
                      </p>
                    </div>
                    <button
                      onClick={() => setAgentStatus(a.id, active ? "paused" : "active")}
                      disabled={busy}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono font-bold border shrink-0 ${
                        active
                          ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
                          : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      <Power className="w-3 h-3" /> {active ? "STOP" : "ON"}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
