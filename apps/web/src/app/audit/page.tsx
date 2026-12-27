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
    <div className="space-y-6">
      {/* Header + Integrity Controls */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white">
            Human Control &amp; Cryptographic Audit Ledger
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Every decision, discovery score, lease, and attack defense is linked in a SHA-256 hash
            chain so history cannot be silently altered.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={verifyChain}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
          >
            <ShieldCheck className="w-4 h-4" /> Verify SHA-256 Chain
          </button>
          <button
            onClick={simulateTamper}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors"
          >
            <ShieldOff className="w-4 h-4" /> Test Tamper Detection
          </button>
        </div>
      </div>

      {/* Verification Status Banners */}
      {chainVerification && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2.5 ${
            chainVerification.valid
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="font-mono font-semibold">{chainVerification.message}</span>
        </div>
      )}

      {tamperTestResult && (
        <div className="rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Tamper Simulation Caught (Live Ledger Unharmed):</p>
            <p className="font-mono mt-0.5">{tamperTestResult.message}</p>
          </div>
        </div>
      )}

      {/* Main Split: Audit Feed + Quick Kill Switches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-3">
          {/* Filters */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400 mr-1" />
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                  filter === f.id
                    ? "bg-zinc-900 text-white dark:bg-emerald-500 dark:text-zinc-950 border-transparent"
                    : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Hash-Chained Log Entries */}
          <div className="space-y-2.5">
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
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-3.5 space-y-2"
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

                  <div className="text-[10px] font-mono text-zinc-400 flex items-center gap-2 flex-wrap pt-1 border-t border-zinc-100 dark:border-zinc-800/70">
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

        {/* Right: Quick Kill Switches */}
        <div className="lg:col-span-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Quick Kill Switches
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Pausing an agent immediately revokes any active JIT leases and blocks signed requests.
            </p>
          </div>
          <div className="space-y-2">
            {agents.map((a) => {
              const active = a.status === "active";
              return (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60"
                >
                  <div>
                    <p className="text-xs font-semibold text-zinc-900 dark:text-white">{a.name}</p>
                    <p className="text-[10px] font-mono text-zinc-500">
                      trust {a.trustScore} · {a.status}
                    </p>
                  </div>
                  <button
                    onClick={() => setAgentStatus(a.id, active ? "paused" : "active")}
                    disabled={busy}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono font-bold border ${
                      active
                        ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
                        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    <Power className="w-3 h-3" /> {active ? "STOP" : "RESUME"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
