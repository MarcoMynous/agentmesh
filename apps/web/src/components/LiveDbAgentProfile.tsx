"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Database,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  StopCircle,
} from "lucide-react";
import { ensureSandboxSession } from "@/lib/useLiveSandbox";

interface AgentReputationPayload {
  agent: {
    id: string;
    handle: string;
    displayName: string;
    ownerOrg: string;
    status: string;
    isRestricted: boolean;
    earnedTier: string;
    score: number;
  };
  breakdown: {
    policyVersion: string;
    Q: number;
    R: number;
    E: number;
    P: number;
    score: number;
    earnedTier: string;
    uniqueAcceptedTasks: number;
    failedVerifications: number;
    acceptedEndorsementCount: number;
  };
  evidenceSeparation: {
    realVerifiedCount: number;
    seedVerifiedCount: number;
  };
  history: Array<{
    id: string;
    eventType: string;
    delta: number;
    scoreBefore: number;
    scoreAfter: number;
    tierBefore: string | null;
    tierAfter: string | null;
    reason: string;
    createdAt: string;
  }>;
  receipts: Array<{
    id: string;
    taskId: string;
    deliverableHash: string;
    passed: boolean;
    verifierSignature: string;
    createdAt: string;
  }>;
}

export function LiveDbAgentProfile({ agentId }: { agentId: string }) {
  const [data, setData] = useState<AgentReputationPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [showInspector, setShowInspector] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      await ensureSandboxSession();
      const res = await fetch(`/api/v1/agents/${agentId}/reputation`, { credentials: "include" });
      if (!res.ok) throw new Error(`Agent not found in this sandbox session (${res.status})`);
      setData((await res.json()) as AgentReputationPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load agent profile.");
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleRestriction() {
    if (!data) return;
    setBusy(true);
    try {
      await fetch(`/api/v1/agents/${agentId}/restrict`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restricted: !data.agent.isRestricted,
          reason: data.agent.isRestricted
            ? "Restriction lifted from Agent Profile."
            : "Restricted by operator from Agent Profile.",
        }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function stopAgent() {
    setBusy(true);
    try {
      await fetch(`/api/v1/agents/${agentId}/stop`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Agent emergency stop from Agent Profile." }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
        Loading database-backed agent identity &amp; reputation profile…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-6 space-y-2">
        <p className="text-title-sm text-light-on-danger-container dark:text-dark-on-danger-container">
          {error ?? "Agent not found."}
        </p>
        <Link href="/trust" className="text-label-sm underline">
          ← Back to Trust &amp; Safety
        </Link>
      </div>
    );
  }

  const { agent, breakdown, evidenceSeparation, history, receipts } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {agent.displayName}
            </h1>
            <code className="font-mono text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
              {agent.handle}
            </code>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              Live DB Profile
            </span>
          </div>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Owner: {agent.ownerOrg}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleRestriction()}
            className="px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            {agent.isRestricted ? "Lift Restriction" : "Restrict Agent"}
          </button>
          {agent.status !== "stopped" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void stopAgent()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger text-label-sm font-medium"
            >
              <StopCircle className="w-3.5 h-3.5" />
              Stop Agent
            </button>
          )}
        </div>
      </div>

      {/* Strict Separation: Identity Verification vs Earned Reputation vs Safety State */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" />
            Cryptographic Identity
          </p>
          <p className="text-headline-md text-light-success dark:text-dark-success">
            Ed25519 Verified
          </p>
          <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Proves key possession only; separate from earned trust.
          </p>
        </div>

        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Earned Reputation Level
          </p>
          <p className="text-headline-md capitalize text-light-primary dark:text-dark-primary">
            {agent.earnedTier}
          </p>
          <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
            {evidenceSeparation.realVerifiedCount} real missions ·{" "}
            {evidenceSeparation.seedVerifiedCount} synthetic seed
          </p>
        </div>

        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" />
            Governance Safety State
          </p>
          <p
            className={`text-headline-md capitalize ${
              agent.isRestricted || agent.status === "stopped"
                ? "text-light-danger dark:text-dark-danger"
                : "text-light-on-surface dark:text-dark-on-surface"
            }`}
          >
            {agent.status}
          </p>
          <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Restrictions preserve historical earned reputation.
          </p>
        </div>
      </div>

      {/* Technical Inspector Toggle for Q/R/E/P */}
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
            Technical Reputation Formula Inspector ({breakdown.policyVersion})
          </span>
          <button
            type="button"
            onClick={() => setShowInspector((s) => !s)}
            className="px-3 py-1 rounded-full border border-light-border dark:border-dark-border text-[12px]"
          >
            {showInspector ? "Hide Breakdown" : "Inspect Q / R / E / P"}
          </button>
        </div>
        {showInspector && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 text-center font-mono text-[12px]">
            <div className="p-2.5 rounded-DEFAULT bg-light-surface-secondary dark:bg-dark-surface-elevated">
              <p className="text-[10px] text-light-on-surface-muted">Q (60%)</p>
              <p className="text-[15px] font-semibold">{breakdown.Q}</p>
            </div>
            <div className="p-2.5 rounded-DEFAULT bg-light-surface-secondary dark:bg-dark-surface-elevated">
              <p className="text-[10px] text-light-on-surface-muted">R (30%)</p>
              <p className="text-[15px] font-semibold">{breakdown.R}</p>
            </div>
            <div className="p-2.5 rounded-DEFAULT bg-light-surface-secondary dark:bg-dark-surface-elevated">
              <p className="text-[10px] text-light-on-surface-muted">E (10%)</p>
              <p className="text-[15px] font-semibold">{breakdown.E}</p>
            </div>
            <div className="p-2.5 rounded-DEFAULT bg-light-surface-secondary dark:bg-dark-surface-elevated">
              <p className="text-[10px] text-light-on-surface-muted">P (Penalty)</p>
              <p className="text-[15px] font-semibold text-light-danger dark:text-dark-danger">
                -{breakdown.P}
              </p>
            </div>
            <div className="p-2.5 rounded-DEFAULT bg-light-established-container dark:bg-dark-established-container">
              <p className="text-[10px]">Composite T</p>
              <p className="text-[15px] font-semibold">{breakdown.score}/100</p>
            </div>
          </div>
        )}
      </div>

      {/* History & Supporting Receipts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-3">
          <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
            Reputation History ({history.length})
          </h2>
          {history.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              No live reputation events recorded yet.
            </p>
          ) : (
            history.map((ev) => (
              <div
                key={ev.id}
                className="p-3 rounded-DEFAULT border border-light-border dark:border-dark-border space-y-1 text-[12px]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono uppercase text-[11px]">{ev.eventType}</span>
                  <span className="font-mono font-semibold">
                    {ev.scoreBefore} → {ev.scoreAfter} ({ev.delta >= 0 ? `+${ev.delta}` : ev.delta})
                  </span>
                </div>
                <p className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  {ev.reason}
                </p>
              </div>
            ))
          )}
        </div>

        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-3">
          <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
            Supporting Work Receipts ({receipts.length})
          </h2>
          {receipts.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              No signed work receipts issued in this session yet.
            </p>
          ) : (
            receipts.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-DEFAULT border border-light-border dark:border-dark-border space-y-1 text-[12px]"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-light-success dark:text-dark-success" />
                    Receipt {r.id.slice(0, 8)}
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-muted">
                    {new Date(r.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="font-mono text-[11px] break-all text-light-on-surface-muted">
                  SHA-256: {r.deliverableHash}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
