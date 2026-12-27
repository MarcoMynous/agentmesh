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
    if (!res) setAnimating(false);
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
  const stage3Done = Boolean(
    lastMission?.success && revealedSteps >= (lastMission?.steps.length ?? 7)
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-2xl">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Tasks &amp; 3-Agent Mission
            </h1>
            {animating ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container">
                <Loader2 className="w-3 h-3 animate-spin" /> Executing {progressPct}%
              </span>
            ) : lastMission ? (
              <span
                className={`font-mono text-mono-xs px-2 py-0.5 rounded-[4px] ${
                  lastMission.success
                    ? "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                    : "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                }`}
              >
                {lastMission.success ? `Verified · ${lastMission.durationMs}ms` : "Halted"}
              </span>
            ) : null}
          </div>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Autonomous partner discovery, Just-in-Time permission lease issuance, real code patching,
            and independent 4/4 automated verification.
          </p>
        </div>

        {agents.length === 0 ? (
          <button
            type="button"
            onClick={loadSampleData}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
          >
            <Database className="w-4 h-4" /> Load 10-Agent Sample Data
          </button>
        ) : (
          <button
            type="button"
            onClick={handleRunMission}
            disabled={busy || animating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-50"
          >
            {animating || busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-current" />
            )}
            <span>{animating ? "Running audit..." : "Run 3-agent audit"}</span>
          </button>
        )}
      </section>

      {animating && (
        <div className="h-1.5 w-full rounded-full bg-light-surface-secondary dark:bg-dark-surface-elevated overflow-hidden">
          <div
            className="h-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
            style={{ width: `${Math.max(12, progressPct)}%` }}
          />
        </div>
      )}

      {/* 3-Stage Pipeline Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            stage: "Stage 1 · Scout & Discover",
            agent: "Scout-Alpha",
            desc: lastMission
              ? `Found ${lastMission.issuesFound.length} defects & autonomously selected ${builderName}.`
              : "Scans 3 synthetic files and selects the top-trust partner.",
            active: animating && revealedSteps < 2,
            done: stage1Done,
          },
          {
            stage: "Stage 2 · JIT Lease & Patch",
            agent: builderName,
            desc: lastMission?.lease
              ? `Patched 3 files under lease ${lastMission.lease.id} (${lastMission.lease.status}).`
              : "Stakes 10 trust, receives write:patch lease, signs deliverable.",
            active: animating && revealedSteps >= 2 && revealedSteps < 5,
            done: stage2Done,
          },
          {
            stage: "Stage 3 · Independent Verify",
            agent: verifierName,
            desc: lastMission?.receipt
              ? `4/4 automated checks passed. Receipt ${lastMission.receipt.id} co-signed.`
              : "Runs objective assertions before co-signing receipt.",
            active: animating && revealedSteps >= 5 && !stage3Done,
            done: stage3Done,
          },
        ].map((card, i) => (
          <article
            key={i}
            className={`rounded-[8px] border p-4 bg-light-surface dark:bg-dark-surface transition-colors ${
              card.active
                ? "border-light-primary dark:border-dark-primary"
                : card.done
                  ? "border-light-success dark:border-dark-success"
                  : "border-light-border dark:border-dark-border"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {card.stage}
              </span>
              {card.active ? (
                <Loader2 className="w-4 h-4 text-light-primary dark:text-dark-primary animate-spin" />
              ) : card.done ? (
                <CheckCircle2 className="w-4 h-4 text-light-success dark:text-dark-success" />
              ) : (
                <Clock className="w-4 h-4 text-light-on-surface-muted dark:text-dark-on-surface-muted" />
              )}
            </div>
            <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface mt-1.5">
              {card.agent}
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted mt-1">
              {card.desc}
            </p>
          </article>
        ))}
      </section>

      {!lastMission ? (
        <div className="rounded-[8px] border border-dashed border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-10 text-center">
          <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Click <strong>Run 3-agent audit</strong> above to execute the live cryptographic
            collaboration pipeline.
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Panel: Contained Scrollable Discovery + Lease + Verifier Checks */}
          <div className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col max-h-[540px] overflow-hidden">
            <header className="shrink-0 px-4 py-3 border-b border-light-border dark:border-dark-border">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Autonomous discovery &amp; verification
              </h2>
            </header>
            <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
              {lastMission.builderDiscovery && (
                <div className="space-y-2">
                  <p className="font-body text-body-sm rounded-[6px] p-3 bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                    {lastMission.builderDiscovery.reason}
                  </p>
                  <div className="space-y-1.5">
                    {lastMission.builderDiscovery.candidates.map((c) => (
                      <div
                        key={c.agentId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border"
                      >
                        <div className="min-w-0">
                          <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                            {c.agentName}
                          </span>
                          {!c.eligible && c.rejectionReason && (
                            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                              {c.rejectionReason}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-mono-xs shrink-0 tabular-nums">
                          {c.eligible ? `Score ${c.compositeScore}` : "Skipped"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lastMission.lease && (
                <div className="rounded-[6px] border border-light-warning/40 dark:border-dark-warning/40 bg-light-warning-container dark:bg-dark-warning-container p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-light-on-warning-container dark:text-dark-on-warning-container flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5" /> JIT Permission Lease
                    </span>
                    <span className="font-mono text-mono-xs uppercase text-light-on-warning-container dark:text-dark-on-warning-container">
                      {lastMission.lease.status}
                    </span>
                  </div>
                  <p className="font-mono text-mono-xs text-light-on-warning-container dark:text-dark-on-warning-container">
                    {lastMission.lease.id} · [{lastMission.lease.scopes.join(", ")}]
                  </p>
                </div>
              )}

              {lastMission.checks.length > 0 && stage3Done && (
                <div className="space-y-2">
                  <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-light-success dark:text-dark-success" />
                    Verifier checks ({lastMission.checks.filter((c) => c.passed).length}/
                    {lastMission.checks.length})
                  </h3>
                  {lastMission.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="flex items-start gap-2 p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border"
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-light-success dark:text-dark-success shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-light-danger dark:text-dark-danger shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                          {chk.id} · {chk.name}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          {chk.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Contained Scrollable Trace + Real Code Diffs */}
          <div className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col max-h-[540px] overflow-hidden">
            <header className="shrink-0 px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center justify-between">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Signed collaboration trace &amp; code diffs
              </h2>
              <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {visibleSteps.length}/{lastMission.steps.length} steps
              </span>
            </header>
            <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
              <div className="space-y-2">
                {visibleSteps.map((s) => (
                  <div
                    key={s.step}
                    className="flex items-start gap-3 p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border"
                  >
                    <span className="w-5 h-5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-xs flex items-center justify-center shrink-0">
                      {s.step}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                          {s.agentName} <ArrowRight className="w-3 h-3 inline mx-0.5" /> {s.title}
                        </span>
                        {s.signaturePreview && (
                          <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            sig:{s.signaturePreview}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted mt-0.5">
                        {s.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {lastMission.diffs.length > 0 && stage2Done && (
                <div className="space-y-3 pt-3 border-t border-light-border dark:border-dark-border">
                  <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                    <FileCode2 className="w-4 h-4 text-light-primary dark:text-dark-primary" />
                    Code patches applied (Before → After)
                  </h3>
                  {lastMission.diffs.map((d) => (
                    <div
                      key={d.path}
                      className="rounded-[6px] border border-light-border dark:border-dark-border overflow-hidden"
                    >
                      <div className="px-3 py-1.5 font-mono text-mono-xs bg-light-surface-secondary dark:bg-dark-surface-elevated border-b border-light-border dark:border-dark-border">
                        {d.path}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-light-border dark:divide-dark-border font-mono text-mono-xs">
                        <pre className="p-3 bg-light-danger-container/50 dark:bg-dark-danger-container/40 text-light-on-danger-container dark:text-dark-on-danger-container overflow-x-auto whitespace-pre-wrap">
                          {d.before}
                        </pre>
                        <pre className="p-3 bg-light-success-container/50 dark:bg-dark-success-container/40 text-light-on-success-container dark:text-dark-on-success-container overflow-x-auto whitespace-pre-wrap">
                          {d.after}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
