"use client";

import React, { useState } from "react";
import { AlertOctagon, CheckCircle2, Power, ShieldCheck, ShieldOff } from "lucide-react";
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
    <div className="flex flex-col gap-5">
      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-2xl">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Activity &amp; Cryptographic Audit Ledger
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Tamper-evident SHA-256 hash-chained log of every agent decision, lease, and human
            override.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={verifyChain}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
          >
            <ShieldCheck className="w-4 h-4" /> Verify SHA-256 chain
          </button>
          <button
            type="button"
            onClick={simulateTamper}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
          >
            <ShieldOff className="w-4 h-4" /> Test tamper detection
          </button>
        </div>
      </section>

      {/* Integrity Banners */}
      {(chainVerification || tamperTestResult) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {chainVerification && (
            <div
              className={`rounded-[6px] border px-4 py-2.5 font-mono text-mono-xs flex items-center gap-2 ${
                chainVerification.valid
                  ? "border-light-success/40 dark:border-dark-success/40 bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                  : "border-light-danger/40 dark:border-dark-danger/40 bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{chainVerification.message}</span>
            </div>
          )}
          {tamperTestResult && (
            <div className="rounded-[6px] border border-light-danger/40 dark:border-dark-danger/40 bg-light-danger-container dark:bg-dark-danger-container px-4 py-2.5 font-mono text-mono-xs text-light-on-danger-container dark:text-dark-on-danger-container flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 shrink-0" />
              <span>Tamper test caught: {tamperTestResult.message}</span>
            </div>
          )}
        </div>
      )}

      {/* Split: Hash-Chained Audit Log (8 cols) + Quick Kill Switches (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col max-h-[600px] overflow-hidden">
          <header className="shrink-0 px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center gap-1.5 flex-wrap">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={
                  filter === f.id
                    ? "px-2.5 py-1 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                    : "px-2.5 py-1 rounded-[4px] text-light-on-surface-muted dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated font-label text-label-sm"
                }
              >
                {f.label}
              </button>
            ))}
          </header>

          <div className="flex-1 overflow-y-auto custom-scroll divide-y divide-light-border dark:divide-dark-border">
            {filtered.map((entry) => (
              <article key={entry.id} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      #{entry.index + 1}
                    </span>
                    <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-surface dark:text-dark-on-surface">
                      {entry.action}
                    </span>
                    <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {entry.actorId}
                    </span>
                  </div>
                  <time className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                    {new Date(entry.timestamp).toLocaleTimeString([], { hour12: false })}
                  </time>
                </div>
                <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  {entry.reason}
                </p>
                <div className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted flex items-center gap-2 flex-wrap">
                  <span>prev:{entry.prevHash.slice(0, 10)}…</span>
                  <span>→</span>
                  <span className="text-light-success dark:text-dark-success">
                    sha256:{entry.hash.slice(0, 14)}…
                  </span>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Quick Kill Switches */}
        <div className="lg:col-span-4 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col max-h-[600px] overflow-hidden">
          <header className="shrink-0 px-4 py-3 border-b border-light-border dark:border-dark-border">
            <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Quick kill switches ({agents.length})
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Pausing revokes active JIT leases immediately.
            </p>
          </header>
          <div className="flex-1 overflow-y-auto custom-scroll divide-y divide-light-border dark:divide-dark-border">
            {agents.length === 0 ? (
              <p className="p-4 font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                No agents registered. Click &quot;Try Sample Data&quot; in the top bar.
              </p>
            ) : (
              agents.map((a) => {
                const active = a.status === "active";
                return (
                  <div key={a.id} className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {a.name}
                      </p>
                      <p className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        trust {a.trustScore} · {a.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAgentStatus(a.id, active ? "paused" : "active")}
                      disabled={busy}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border font-label text-label-sm shrink-0 ${
                        active
                          ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border-light-danger/30 dark:border-dark-danger/30"
                          : "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container border-light-success/30 dark:border-dark-success/30"
                      }`}
                    >
                      <Power className="w-3 h-3" /> {active ? "Pause" : "Resume"}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
