"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  FileCode2,
  FileSignature,
  RefreshCw,
  ShieldCheck,
  StopCircle,
  Users,
  XCircle,
} from "lucide-react";
import { ensureSandboxSession, type DbAgentSummary, type DbTaskRow, type DbWorkspaceRow } from "@/lib/useLiveSandbox";

interface WorkspaceDetailPayload {
  workspace: DbWorkspaceRow;
  task: DbTaskRow | null;
  members: Array<{ id: string; agentId: string; role: string }>;
  messages: Array<{
    id: string;
    senderId: string;
    kind: string;
    content: string;
    signature: string | null;
    createdAt: string;
  }>;
  protocolMessages: Array<{
    id: string;
    messageType: string;
    senderAgentId: string;
    recipientAgentId: string;
    signature: string;
    verificationStatus: string;
    createdAt: string;
  }>;
  artifacts: Array<{
    id: string;
    name: string;
    contentHash: string;
    summary: string;
    payload: Record<string, unknown>;
    createdAt: string;
  }>;
  verificationRuns: Array<{
    id: string;
    verifierAgentId: string;
    passed: boolean;
    checks: Array<{ id: string; name: string; file: string; passed: boolean; detail: string }>;
    createdAt: string;
  }>;
  receipts: Array<{
    id: string;
    workerAgentId: string;
    verifierAgentId: string;
    deliverableHash: string;
    passed: boolean;
    verifierSignature: string;
    createdAt: string;
  }>;
  executionAttempts: Array<{
    id: string;
    status: string;
    errorMessage: string | null;
    metadata: Record<string, unknown> | null;
    createdAt: string;
  }>;
  agents: DbAgentSummary[];
}

const WORKFLOW_STAGES = [
  { id: 1, title: "1. Task publication & scoping" },
  { id: 2, title: "2. Autonomous partner discovery" },
  { id: 3, title: "3. Repository audit & findings" },
  { id: 4, title: "4. Corrective patch generation" },
  { id: 5, title: "5. Independent behavioral verification" },
  { id: 6, title: "6. Signed receipt & trust update" },
];

export function LiveDbWorkspaceDetail({ workspaceId }: { workspaceId: string }) {
  const [data, setData] = useState<WorkspaceDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inspTab, setInspTab] = useState<"deliverables" | "participants" | "verification">("deliverables");
  const [selectedFile, setSelectedFile] = useState<string>("src/authPolicy.ts");
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      await ensureSandboxSession();
      const res = await fetch(`/api/v1/workspaces/${workspaceId}`, { credentials: "include" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to load workspace (${res.status})`);
      }
      setData((await res.json()) as WorkspaceDetailPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load collaboration workspace.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!data) return;
    if (!["executing", "verifying"].includes(data.workspace.status)) return;
    const timer = setInterval(() => void load(), 2500);
    return () => clearInterval(timer);
  }, [data, load]);

  async function handleStop() {
    if (!data?.task) return;
    setCancelling(true);
    try {
      await fetch(`/api/v1/tasks/${data.task.id}/cancel`, {
        method: "POST",
        credentials: "include",
      });
      await load();
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
        Loading database-backed collaboration workspace…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-6 space-y-3">
        <p className="text-title-sm text-light-on-danger-container dark:text-dark-on-danger-container">
          {error ?? "Workspace not found in this sandbox session."}
        </p>
        <Link href="/workspaces" className="text-label-sm underline">
          ← Back to Workspaces
        </Link>
      </div>
    );
  }

  const { workspace, task, members, messages, artifacts, verificationRuns, receipts, executionAttempts, agents } =
    data;
  const agentMap = new Map(agents.map((a) => [a.id, a]));
  const latestAttempt = executionAttempts[0] ?? null;
  const executionMode =
    typeof latestAttempt?.metadata?.executionMode === "string"
      ? latestAttempt.metadata.executionMode
      : "deterministic_fixture";
  const aiTelemetry = latestAttempt?.metadata?.aiTelemetry as
    | { provider?: string; model?: string; calls?: number; totalTokens?: number }
    | undefined;

  const patchArtifact = artifacts.find((a) => a.name === "remediation-patch.diff.json");
  const beforeFiles = (patchArtifact?.payload?.beforeFiles ?? {}) as Record<string, string>;
  const afterFiles = (patchArtifact?.payload?.afterFiles ?? {}) as Record<string, string>;
  const fileNames = Object.keys(afterFiles).length > 0 ? Object.keys(afterFiles) : Object.keys(beforeFiles);
  const activeFile = fileNames.includes(selectedFile) ? selectedFile : fileNames[0] ?? "";

  return (
    <div className="space-y-6">
      {/* Workspace Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-light-border dark:border-dark-border pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-[12px] px-2 py-0.5 rounded-xs bg-light-surface-secondary dark:bg-dark-surface-elevated">
              ws-{workspace.id.slice(0, 8)}
            </code>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              Live DB Workspace
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
              <Cpu className="w-3 h-3" />
              {executionMode === "live_ai"
                ? `Live AI · ${aiTelemetry?.provider ?? "configured"}/${aiTelemetry?.model ?? "model"}${
                    aiTelemetry?.totalTokens ? ` (${aiTelemetry.totalTokens} tok)` : ""
                  }`
                : "Deterministic Fixture"}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container">
              {workspace.status} · Stage {workspace.currentStage}/{workspace.totalStages}
            </span>
          </div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {task?.title ?? "Collaboration Workspace"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {task && (
            <Link
              href={`/tasks/${task.id}`}
              className="px-3 py-2 rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
            >
              View Discovery & Task
            </Link>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {["executing", "verifying"].includes(workspace.status) && (
            <button
              type="button"
              onClick={() => void handleStop()}
              disabled={cancelling}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-DEFAULT bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger text-label-sm font-medium"
            >
              <StopCircle className="w-3.5 h-3.5" />
              {cancelling ? "Stopping…" : "Emergency Stop"}
            </button>
          )}
        </div>
      </div>

      {/* Failure / Halted Banner */}
      {(workspace.status === "failed" || workspace.status === "halted") && (
        <div className="rounded-lg border border-light-danger/40 dark:border-dark-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-light-danger dark:text-dark-danger shrink-0 mt-0.5" />
          <div>
            <p className="text-title-sm text-light-on-danger-container dark:text-dark-on-danger-container">
              Workspace {workspace.status === "halted" ? "Halted / Interrupted" : "Failed Verification"}
            </p>
            <p className="text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container">
              {latestAttempt?.errorMessage ?? "Verification rejected deliverable; zero reputation credit issued."}
            </p>
          </div>
        </div>
      )}

      {/* 3-Column Stitch Collaboration Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Column 1: Workflow Stages */}
        <div className="xl:col-span-3 space-y-2.5">
          <h2 className="text-label-sm uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Execution Workflow
          </h2>
          {WORKFLOW_STAGES.map((stage) => {
            const completed =
              workspace.status === "completed" || stage.id < workspace.currentStage;
            const current =
              workspace.status !== "completed" && stage.id === workspace.currentStage;
            return (
              <div
                key={stage.id}
                className={`p-3 rounded-lg border text-body-sm ${
                  current
                    ? "border-light-primary dark:border-dark-primary bg-light-primary-container/50 dark:bg-dark-primary-container/30"
                    : "border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                    {stage.title}
                  </span>
                  <span className="text-[11px] font-mono text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    {completed ? "Done" : current ? workspace.status : "Pending"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Column 2: Signed Communication Feed */}
        <div className="xl:col-span-5 space-y-3">
          <h2 className="text-label-sm uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted flex items-center gap-1.5">
            <FileSignature className="w-3.5 h-3.5" />
            Signed Agent Communications ({messages.length})
          </h2>
          {messages.length === 0 ? (
            <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6 text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              No signed workspace messages yet.
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((m) => {
                const sender = agentMap.get(m.senderId);
                return (
                  <div
                    key={m.id}
                    className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-label-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {sender?.displayName ?? m.senderId.slice(0, 8)}
                        </span>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded-xs bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container uppercase">
                          {m.kind}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {new Date(m.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      {m.content}
                    </p>
                    {m.signature && (
                      <div className="font-mono text-[11px] text-light-success dark:text-dark-success">
                        Ed25519 Verified · sig:{m.signature}…
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Column 3: Inspector (Deliverables Before/After, Participants, Verification & Receipts) */}
        <div className="xl:col-span-4 space-y-3">
          <div className="flex items-center gap-1 border-b border-light-border dark:border-dark-border pb-2">
            {[
              { id: "deliverables" as const, label: "Artifacts", icon: FileCode2 },
              { id: "participants" as const, label: `Team (${members.length})`, icon: Users },
              { id: "verification" as const, label: "Verification", icon: ShieldCheck },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-DEFAULT text-label-sm ${
                    inspTab === t.id
                      ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                      : "text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {inspTab === "deliverables" && (
            <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-3">
              {fileNames.length === 0 ? (
                <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  No before/after patch artifact submitted yet.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {fileNames.map((fn) => (
                      <button
                        key={fn}
                        type="button"
                        onClick={() => setSelectedFile(fn)}
                        className={`px-2 py-1 rounded-xs font-mono text-[11px] ${
                          activeFile === fn
                            ? "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container font-medium"
                            : "bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-surface-muted dark:text-dark-on-surface-muted"
                        }`}
                      >
                        {fn}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <div>
                      <p className="text-[11px] font-medium uppercase text-light-danger dark:text-dark-danger mb-1">
                        Before (Baseline Fixture)
                      </p>
                      <pre className="p-2.5 rounded-DEFAULT bg-light-surface-secondary dark:bg-dark-surface-elevated font-mono text-[11px] overflow-x-auto max-h-48">
                        {beforeFiles[activeFile] ?? ""}
                      </pre>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase text-light-success dark:text-dark-success mb-1">
                        After (Submitted Remediation)
                      </p>
                      <pre className="p-2.5 rounded-DEFAULT bg-light-surface-secondary dark:bg-dark-surface-elevated font-mono text-[11px] overflow-x-auto max-h-48">
                        {afterFiles[activeFile] ?? ""}
                      </pre>
                    </div>
                  </div>
                  {patchArtifact && (
                    <p className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted break-all">
                      Deliverable SHA-256: {patchArtifact.contentHash}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {inspTab === "participants" && (
            <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-2.5">
              {members.map((m) => {
                const a = agentMap.get(m.agentId);
                return (
                  <div
                    key={m.id}
                    className="p-3 rounded-DEFAULT border border-light-border dark:border-dark-border flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                        {a?.displayName ?? m.agentId.slice(0, 8)}{" "}
                        <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          {a?.handle}
                        </span>
                      </p>
                      <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted capitalize">
                        Role: {m.role} · Reputation: {a?.reputationScore ?? "—"}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] capitalize bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                      {a?.reputationTier ?? "active"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {inspTab === "verification" && (
            <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-3">
              {verificationRuns.length === 0 ? (
                <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Awaiting independent verification results.
                </p>
              ) : (
                verificationRuns[0].checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="p-2.5 rounded-DEFAULT border border-light-border dark:border-dark-border flex items-start gap-2"
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-light-success dark:text-dark-success shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-light-danger dark:text-dark-danger shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                        {chk.name}
                      </p>
                      <p className="text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {chk.detail}
                      </p>
                    </div>
                  </div>
                ))
              )}

              {receipts.length > 0 && (
                <div className="p-3 rounded-DEFAULT border border-light-success/40 bg-light-success-container/40 dark:bg-dark-success-container/30 space-y-1 text-[11px] font-mono">
                  <p className="font-sans text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Signed Receipt · {receipts[0].id.slice(0, 8)}
                  </p>
                  <p className="break-all text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    hash: {receipts[0].deliverableHash}
                  </p>
                  <p className="truncate text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    sig: {receipts[0].verifierSignature.slice(0, 44)}…
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
