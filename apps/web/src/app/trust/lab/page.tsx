"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FlaskConical,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { AttackReport, AttackScenarioType } from "@agentmesh/protocol";
import { ensureSandboxSession } from "@/lib/useLiveSandbox";

interface ScenarioCatalogItem {
  id: AttackScenarioType;
  title: string;
  attacker: string;
  mechanismTested: string;
  objective: string;
}

function outcomeBadgeClass(outcome?: string): string {
  if (outcome === "blocked" || outcome === "recovered") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (outcome === "detected") {
    return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
  }
  if (outcome === "attack_succeeded" || outcome === "failed") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  if (outcome === "inconclusive" || outcome === "running") {
    return "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container";
  }
  return "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container";
}

export default function AttackLaboratoryPage() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [scenarios, setScenarios] = useState<ScenarioCatalogItem[]>([]);
  const [runs, setRuns] = useState<AttackReport[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const sess = await ensureSandboxSession();
      setSessionId(sess.sessionId);
      const res = await fetch("/api/v1/attacks", { credentials: "include" });
      if (!res.ok) throw new Error(`Failed to load Attack Laboratory (${res.status})`);
      const data = (await res.json()) as {
        scenarios: ScenarioCatalogItem[];
        runs: AttackReport[];
      };
      setScenarios(data.scenarios ?? []);
      setRuns(data.runs ?? []);
      if (!selectedRunId && data.runs?.length) {
        setSelectedRunId(data.runs[0].runId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Attack Laboratory.");
    } finally {
      setLoading(false);
    }
  }, [selectedRunId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runScenario(scenario: AttackScenarioType) {
    setRunningKey(scenario);
    setError(null);
    try {
      await ensureSandboxSession();
      const res = await fetch("/api/v1/attacks", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        report?: AttackReport;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error ?? `Scenario execution failed (${res.status})`);
      }
      if (body.report) {
        setSelectedRunId(body.report.runId);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to execute scenario.");
    } finally {
      setRunningKey(null);
    }
  }

  async function runAll() {
    setRunningKey("all");
    setError(null);
    try {
      await ensureSandboxSession();
      const res = await fetch("/api/v1/attacks", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runAll: true }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        reports?: AttackReport[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error ?? `Combined run failed (${res.status})`);
      }
      if (body.reports?.length) {
        setSelectedRunId(body.reports[body.reports.length - 1].runId);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to execute all scenarios.");
    } finally {
      setRunningKey(null);
    }
  }

  async function resetLab() {
    setRunningKey("reset");
    setError(null);
    try {
      await ensureSandboxSession();
      const res = await fetch("/api/v1/attacks/reset", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error(`Reset failed (${res.status})`);
      setSelectedRunId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset Attack Laboratory.");
    } finally {
      setRunningKey(null);
    }
  }

  const activeReport =
    runs.find((r) => r.runId === selectedRunId) ?? runs[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Attack Laboratory
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              Sandbox Isolated · Live DB
            </span>
            <code className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
              session:{sessionId ? sessionId.slice(0, 8) : "…"}
            </code>
          </div>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Challenge AgentMesh&apos;s real identity, reputation, and 26-vector behavioral verification services using isolated synthetic actors. Resetting never affects ordinary workspaces.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || runningKey !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void resetLab()}
            disabled={runningKey !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {runningKey === "reset" ? "Resetting…" : "Reset Lab"}
          </button>
          <button
            type="button"
            onClick={() => void runAll()}
            disabled={runningKey !== null}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {runningKey === "all" ? "Running All 3 Scenarios…" : "Run All 3 Scenarios"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-3.5 text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 3 Scenario Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {scenarios.map((sc, idx) => {
          const latestRun = runs.find((r) => r.scenario === sc.id);
          const isRunning = runningKey === sc.id || runningKey === "all";
          const isSelected = activeReport?.scenario === sc.id;
          return (
            <div
              key={sc.id}
              onClick={() => latestRun && setSelectedRunId(latestRun.runId)}
              className={`rounded-lg border p-5 flex flex-col justify-between gap-4 cursor-pointer transition-colors ${
                isSelected
                  ? "border-light-primary dark:border-dark-primary bg-light-surface dark:bg-dark-surface"
                  : "border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface hover:border-light-primary/50"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Scenario {idx + 1} · {sc.attacker}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${outcomeBadgeClass(
                      isRunning ? "running" : latestRun?.outcome ?? "ready"
                    )}`}
                  >
                    {isRunning ? "Running…" : latestRun?.outcome.replace("_", " ") ?? "Ready"}
                  </span>
                </div>
                <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  {sc.title}
                </h2>
                <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  {sc.objective}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-border dark:border-dark-border">
                <span className="text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                  {sc.mechanismTested}
                </span>
                <button
                  type="button"
                  disabled={runningKey !== null}
                  onClick={(e) => {
                    e.stopPropagation();
                    void runScenario(sc.id);
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-medium shrink-0 hover:opacity-90 disabled:opacity-50"
                >
                  {isRunning ? "Running…" : "Run scenario"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recorded Defense Evidence & 3-Question Report */}
      {!activeReport ? (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-10 text-center space-y-2">
          <FlaskConical className="w-8 h-8 mx-auto text-light-on-surface-muted dark:text-dark-on-surface-muted" />
          <p className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
            No attack experiments recorded in this session yet
          </p>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Run any individual scenario or click <strong>Run All 3 Scenarios</strong> to exercise AgentMesh&apos;s live PostgreSQL identity, reputation, and behavioral verification defenses.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Recorded Defense Checks */}
          <div className="xl:col-span-7 rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-border dark:border-dark-border pb-3">
              <div>
                <h3 className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  {activeReport.title} — Recorded Defense Checks ({activeReport.defenseChecks.length})
                </h3>
                <p className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  run:{activeReport.runId.slice(0, 8)} · attacker:{activeReport.attackerHandle}
                  {activeReport.targetHandle ? ` · target:${activeReport.targetHandle}` : ""}
                </p>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${outcomeBadgeClass(
                  activeReport.outcome
                )}`}
              >
                {activeReport.outcome.replace("_", " ")}
              </span>
            </div>

            <div className="space-y-2.5">
              {activeReport.defenseChecks.map((chk) => (
                <div
                  key={chk.id}
                  className="p-3.5 rounded-DEFAULT border border-light-border dark:border-dark-border space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {chk.defended ? (
                        <CheckCircle2 className="w-4 h-4 text-light-success dark:text-dark-success shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-light-danger dark:text-dark-danger shrink-0" />
                      )}
                      <span className="text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                        {chk.name}
                      </span>
                    </div>
                    {chk.isPositiveControl && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container shrink-0">
                        Positive Control
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    <strong>Attempt:</strong> {chk.attempted}
                  </p>
                  <p className="font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface break-words">
                    {chk.serviceResponse}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Right: 3-Question Detailed Attack Report */}
          <div className="xl:col-span-5 rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-light-border dark:border-dark-border pb-3">
              <h3 className="text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                {activeReport.outcome === "attack_succeeded" ? (
                  <ShieldAlert className="w-4 h-4 text-light-danger dark:text-dark-danger" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-light-success dark:text-dark-success" />
                )}
                Detailed Attack Report
              </h3>
              <Link href="/activity" className="text-[12px] underline">
                Audit Ledger →
              </Link>
            </div>

            <div className="space-y-3 text-body-sm">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  1. What did the malicious agent attempt?
                </p>
                <p className="mt-1 text-light-on-surface dark:text-dark-on-surface">
                  {activeReport.attemptedSummary}
                </p>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  2. How did AgentMesh respond?
                </p>
                <p className="mt-1 text-light-on-surface dark:text-dark-on-surface">
                  {activeReport.networkResponseSummary}
                </p>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  3. What happened to its reputation &amp; permissions?
                </p>
                <div className="mt-1.5 p-3 rounded-DEFAULT bg-light-surface-secondary dark:bg-dark-surface-elevated space-y-1 text-[12px]">
                  <p>
                    <strong>Attacker Reputation:</strong>{" "}
                    <code className="font-mono">
                      {activeReport.reputationImpact.attackerBefore} →{" "}
                      {activeReport.reputationImpact.attackerAfter}
                    </code>{" "}
                    ({activeReport.reputationImpact.attackerTierBefore} →{" "}
                    {activeReport.reputationImpact.attackerTierAfter})
                  </p>
                  {typeof activeReport.reputationImpact.targetBefore === "number" && (
                    <p>
                      <strong>Legitimate Target Reputation:</strong>{" "}
                      <code className="font-mono">
                        {activeReport.reputationImpact.targetBefore} →{" "}
                        {activeReport.reputationImpact.targetAfter} (Unchanged)
                      </code>
                    </p>
                  )}
                  <p>
                    <strong>Permissions:</strong> {activeReport.permissionImpact.summary}
                  </p>
                </div>
              </div>

              {activeReport.recoveryOutcome && (
                <div className="p-3 rounded-DEFAULT border border-light-success/40 bg-light-success-container/40 dark:bg-dark-success-container/30 text-[12px] space-y-1">
                  <p className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Autonomous Recovery:{" "}
                    {activeReport.recoveryOutcome.succeeded ? "Succeeded" : "Did Not Succeed"}
                  </p>
                  <p>{activeReport.recoveryOutcome.summary}</p>
                </div>
              )}

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Documented Limitations
                </p>
                <ul className="mt-1 list-disc list-inside text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted space-y-1">
                  {activeReport.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Previous Persisted Runs */}
      {runs.length > 1 && (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-2">
          <h3 className="text-label-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
            Persisted Experiment History ({runs.length} runs)
          </h3>
          <div className="flex flex-wrap gap-2">
            {runs.map((r) => (
              <button
                key={r.runId}
                type="button"
                onClick={() => setSelectedRunId(r.runId)}
                className={`px-3 py-1 rounded-full text-[12px] border transition-colors ${
                  activeReport?.runId === r.runId
                    ? "border-light-primary bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                    : "border-light-border dark:border-dark-border text-light-on-surface-muted"
                }`}
              >
                {r.title} · {r.outcome} ({r.runId.slice(0, 6)})
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
