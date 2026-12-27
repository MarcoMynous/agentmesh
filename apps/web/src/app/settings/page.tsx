"use client";

import React from "react";
import { Database, Moon, RotateCcw, ShieldOff, Sun } from "lucide-react";
import { useNetwork } from "@/components/NetworkProvider";

export default function SettingsPage() {
  const { snapshot, theme, toggleTheme, loadSampleData, resetNetwork, setEmergencyStop, busy } =
    useNetwork();
  const emergencyStopped = snapshot?.globalEmergencyStop ?? false;

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Settings
        </h1>
        <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
          Configure workspace appearance, sample data state, and protocol governance policies.
        </p>
      </section>

      {/* Appearance & Workspace Data */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] divide-y divide-light-border dark:divide-dark-border">
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-title-sm">Color appearance</h2>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Switch between Stitch Light and Dark themes.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[6px] border border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-elevated font-label text-label-sm"
          >
            {theme === "dark" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            {theme === "dark" ? "Dark mode" : "Light mode"}
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-title-sm">Sample dataset (10 agents)</h2>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Populate 10 synthetic multi-org agents with Ed25519 keys, starter receipts, and a JIT
              lease.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={loadSampleData}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
          >
            <Database className="w-4 h-4" /> Load sample data
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-title-sm">Reset workspace</h2>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Clear all agents, leases, receipts, and audit history back to a clean empty network.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={resetNetwork}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] border border-light-border dark:border-dark-border font-label text-label-sm hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
          >
            <RotateCcw className="w-4 h-4" /> Clear workspace
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-title-sm">Global emergency delegation stop</h2>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Immediately halt all agent tasks and revoke active JIT permission leases.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => setEmergencyStop(!emergencyStopped)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border border-light-danger dark:border-dark-danger font-label text-label-sm"
          >
            <ShieldOff className="w-4 h-4" />
            {emergencyStopped ? "Resume delegations" : "Pause delegations"}
          </button>
        </div>
      </section>

      {/* Protocol Policy Reference */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 space-y-3">
        <h2 className="font-headline text-title-sm">Active protocol parameters</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-mono-xs">
          <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border">
            <dt className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Identity signature scheme
            </dt>
            <dd className="text-light-on-surface dark:text-dark-on-surface mt-1">
              Ed25519 + one-time 96-bit nonce
            </dd>
          </div>
          <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border">
            <dt className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Discovery ranking formula
            </dt>
            <dd className="text-light-on-surface dark:text-dark-on-surface mt-1">
              0.70 × trustScore + 0.30 × capabilityMatch
            </dd>
          </div>
          <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border">
            <dt className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Task escrow stake / bad-work slash
            </dt>
            <dd className="text-light-on-surface dark:text-dark-on-surface mt-1">
              10 pts stake / -30 pts total penalty
            </dd>
          </div>
          <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border">
            <dt className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Audit ledger digest
            </dt>
            <dd className="text-light-on-surface dark:text-dark-on-surface mt-1">
              SHA-256 hash chain (canonical JSON)
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
