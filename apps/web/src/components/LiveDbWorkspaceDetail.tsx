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
  KeyRound,
  RefreshCw,
  ShieldCheck,
  StopCircle,
  Users,
  XCircle,
} from "lucide-react";
import { ensureSandboxSession, type DbAgentSummary, type DbTaskRow, type DbWorkspaceRow } from "@/lib/useLiveSandbox";

interface PermissionRequestRow {
  id: string;
  agentId: string;
  action: string;
  resourceScope: string;
  scopes: string[];
  reason: string;
  ttlSeconds: number;
  status: string;
  expiresAt: string | null;
  decidedBy: string | null;
  decisionReason: string | null;
  createdAt: string;
}

interface PermissionLeaseRow {
  id: string;
  agentId: string;
  action: string;
  resourceScope: string;
  scopes: string[];
  status: string;
  grantedBy: string;
  issuedAt: string;
  expiresAt: string;
  revokedAt: string | null;
  revocationReason: string | null;
}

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
  permissionRequests: PermissionRequestRow[];
  permissionLeases: PermissionLeaseRow[];
  agents: DbAgentSummary[];
}

const WORKFLOW_STAGES = [
  { id: 1, title: "1. Task publication & scoping" },
  { id: 2, title: "2. Autonomous partner discovery" },
  { id: 3, title: "3. Repository audit & findings" },
  { id: 4, title: "4. Permission lease & patch" },
  { id: 5, title: "5. Independent behavioral verification" },
  { id: 6, title: "6. Signed receipt & lease revocation" },
];

export function LiveDbWorkspaceDetail({ workspaceId }: { workspaceId: string }) {
  const [data, setData] = useState<WorkspaceDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inspTab, setInspTab] = useState<
    "deliverables" | "participants" | "permissions" | "verification"
  >("deliverables");
  const [selectedFile, setSelectedFile] = useState<string>("src/authPolicy.ts");
  const [actionBusy, setActionBusy] = useState(false);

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

  async function handleStopWorkspace() {
    setActionBusy(true);
    try {
      await fetch(`/api/v1/workspaces/${workspaceId}/stop`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Workspace emergency stop triggered from workspace UI." }),
      });
      await load();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDecidePermission(requestId: string, decision: "approve" | "deny") {
    setActionBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/permissions/requests/${requestId}/decide`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          autoContinue: true,
          reason:
            decision === "approve"
              ? "Operator approved scoped JIT write:patch lease."
              : "Operator denied JIT write:patch lease.",
        }),
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { error?: string };
        setError(b.error ?? `Decision failed (${res.status})`);
      }
      await load();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRevokeLease(leaseId: string) {
    setActionBusy(true);
    try {
      await fetch(`/api/v1/permissions/leases/${leaseId}/revoke`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Manually revoked by operator in workspace inspector." }),
      });
      await load();
    } finally {
      setActionBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
        Loading database-backed collaboration workspace…
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-6 space-y-3">
        <p className="text-title-sm text-light-on-danger-container dark:text-dark-on-danger-container">
          {error}
        </p>
        <Link href="/workspaces" className="text-label-sm underline">
          ← Back to Workspaces
        </Link>
      </div>
    );
  }

  if (!data) return null;

  const {
    workspace,
    task,
    members,
    messages,
    artifacts,
    verificationRuns,
    receipts,
    executionAttempts,
    permissionRequests,
    permissionLeases,
    agents,
  } = data;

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
  const fileNames =
    Object.keys(afterFiles).length > 0 ? Object.keys(afterFiles) : Object.keys(beforeFiles);
  const activeFile = fileNames.includes(selectedFile) ? selectedFile : fileNames[0] ?? "";

  const canStop = ["initializing", "executing", "verifying", "needs_approval"].includes(
    workspace.status
  );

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
                ? `Live AI · ${aiTelemetry?.provider ?? "configured"}/${aiTelemetry?.model ?? "model"}`
                : "Deterministic Fixture"}
            </span>
            {executionMode === "live_ai" && typeof aiTelemetry?.calls === "number" && aiTelemetry.calls > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {aiTelemetry.calls} LLM {aiTelemetry.calls === 1 ? "call" : "calls"}
                {typeof aiTelemetry.totalTokens === "number" && aiTelemetry.totalTokens > 0
                  ? ` · ${aiTelemetry.totalTokens.toLocaleString()} tok`
                  : ""}
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container">
              {workspace.status.replace("_", " ")} · Stage {workspace.currentStage}/
              {workspace.totalStages}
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
              className="px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
            >
              View Discovery & Task
            </Link>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {canStop && (
            <button
              type="button"
              onClick={() => void handleStopWorkspace()}
              disabled={actionBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger text-label-sm font-medium disabled:opacity-50"
            >
              <StopCircle className="w-3.5 h-3.5" />
              {actionBusy ? "Stopping…" : "Emergency Stop"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-3.5 text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container">
          {error}
        </div>
      )}

      {/* Failure / Halted Banner */}
      {(workspace.status === "failed" || workspace.status === "halted") && (
        <div className="rounded-lg border border-light-danger/40 dark:border-dark-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-light-danger dark:text-dark-danger shrink-0 mt-0.5" />
          <div>
            <p className="text-title-sm text-light-on-danger-container dark:text-dark-on-danger-container">
              Workspace {workspace.status === "halted" ? "Halted / Stopped" : "Failed Verification"}
            </p>
            <p className="text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container">
              {latestAttempt?.errorMessage ??
                "Execution halted; all temporary permission leases revoked and zero positive reputation credit issued."}
            </p>
          </div>
        </div>
      )}

      {/* 3-Column Collaboration Grid */}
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
                  <span className="text-[11px] font-mono text-light-on-surface-muted dark:text-dark-on-surface-muted capitalize">
                    {completed ? "Done" : current ? workspace.status.replace("_", " ") : "Pending"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Column 2: Signed Communication Feed + Live JIT Permission Requests */}
        <div className="xl:col-span-5 space-y-3">
          <h2 className="text-label-sm uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted flex items-center gap-1.5">
            <FileSignature className="w-3.5 h-3.5" />
            Signed Feed &amp; Permission Gates ({messages.length})
          </h2>

          {/* Interactive JIT Permission Requests */}
          {permissionRequests.map((req) => {
            const requester = agentMap.get(req.agentId);
            const isPending = req.status === "pending";
            return (
              <div
                key={req.id}
                className={`rounded-lg border p-4 space-y-2.5 ${
                  isPending
                    ? "border-light-warning dark:border-dark-warning bg-light-warning-container/60 dark:bg-dark-warning-container/40"
                    : "border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-light-warning dark:text-dark-warning" />
                    <span className="text-label-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                      JIT Permission Request · {requester?.displayName ?? req.agentId.slice(0, 8)}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium capitalize bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                    {req.status}
                  </span>
                </div>

                <div className="text-[12px] space-y-1 text-light-on-surface dark:text-dark-on-surface">
                  <p>
                    <strong>Action:</strong> <code className="font-mono">{req.action}</code> ·{" "}
                    <strong>Scope:</strong> <code className="font-mono">{req.resourceScope}</code>
                  </p>
                  <p>
                    <strong>Reason:</strong> {req.reason}
                  </p>
                  <p className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    TTL: {Math.round(req.ttlSeconds / 60)}m ·{" "}
                    {req.expiresAt
                      ? `Expires ${new Date(req.expiresAt).toLocaleTimeString()}`
                      : "Server-enforced TTL"}
                  </p>
                </div>

                {isPending ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleDecidePermission(req.id, "approve")}
                      className="px-3.5 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium hover:opacity-90 disabled:opacity-50"
                    >
                      {actionBusy ? "Processing…" : "Approve Lease & Continue"}
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleDecidePermission(req.id, "deny")}
                      className="px-3.5 py-1.5 rounded-full border border-light-danger/50 bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container text-label-sm font-medium hover:opacity-90 disabled:opacity-50"
                    >
                      Deny Request
                    </button>
                  </div>
                ) : (
                  req.decisionReason && (
                    <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      Decision ({req.decidedBy ?? "operator"}): {req.decisionReason}
                    </p>
                  )
                )}
              </div>
            );
          })}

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

        {/* Column 3: Inspector */}
        <div className="xl:col-span-4 space-y-3">
          <div className="flex flex-wrap items-center gap-1 border-b border-light-border dark:border-dark-border pb-2">
            {[
              { id: "deliverables" as const, label: "Artifacts", icon: FileCode2 },
              { id: "participants" as const, label: `Team (${members.length})`, icon: Users },
              { id: "permissions" as const, label: `Leases (${permissionLeases.length})`, icon: KeyRound },
              { id: "verification" as const, label: "Verification", icon: ShieldCheck },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspTab(t.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-DEFAULT text-label-sm ${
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
                  Awaiting approved lease and submitted patch artifact.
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
                  <Link
                    key={m.id}
                    href={`/agents/${m.agentId}`}
                    className="p-3 rounded-DEFAULT border border-light-border dark:border-dark-border flex items-center justify-between gap-2 hover:border-light-primary/50"
                  >
                    <div>
                      <p className="text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                        {a?.displayName ?? m.agentId.slice(0, 8)}{" "}
                        <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          {a?.handle}
                        </span>
                      </p>
                      <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted capitalize">
                        Role: {m.role} · Level: {a?.reputationTier ?? "new"}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] capitalize bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                      {a?.status ?? "active"}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}

          {inspTab === "permissions" && (
            <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-2.5">
              {permissionLeases.length === 0 ? (
                <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  No JIT permission leases issued for this workspace yet.
                </p>
              ) : (
                permissionLeases.map((lease) => (
                  <div
                    key={lease.id}
                    className="p-3 rounded-DEFAULT border border-light-border dark:border-dark-border space-y-1.5 text-[12px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono font-medium">{lease.action}</code>
                      <span className="px-2 py-0.5 rounded-full text-[11px] capitalize bg-light-surface-secondary dark:bg-dark-surface-elevated">
                        {lease.status}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      scope: {lease.resourceScope}
                    </p>
                    {lease.revocationReason && (
                      <p className="text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        Revoked: {lease.revocationReason}
                      </p>
                    )}
                    {lease.status === "active" && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleRevokeLease(lease.id)}
                        className="px-3 py-1 rounded-full bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container text-[11px] font-medium"
                      >
                        Revoke Lease
                      </button>
                    )}
                  </div>
                ))
              )}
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
