"use client";

import { useCallback, useEffect, useState } from "react";

export interface SystemStatusResponse {
  databaseConfigured: boolean;
  workerConfigured: boolean;
  ai: {
    available: boolean;
    provider: string | null;
    model: string | null;
    reason?: string;
  };
  defaultExecutionMode: "live_ai" | "deterministic_fixture";
}

export interface DbTaskRow {
  id: string;
  sessionId: string;
  title: string;
  description: string;
  createdBy: string;
  requiredCapabilities: string[];
  minReputationTier: string;
  status: string;
  createdAt: string;
}

export interface DbWorkspaceRow {
  id: string;
  sessionId: string;
  taskId: string;
  status: string;
  currentStage: number;
  totalStages: number;
  createdAt: string;
}

export interface DbAgentSummary {
  id: string;
  handle: string;
  displayName: string;
  role: string;
  reputationTier: string;
  reputationScore: number;
  status: string;
}

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function ensureSandboxSession(): Promise<{ sessionId: string }> {
  const existing = await fetch("/api/v1/sessions", { credentials: "include" });
  if (existing.ok) {
    const data = (await existing.json()) as { sessionId?: string; session?: { id: string } };
    const id = data.sessionId ?? data.session?.id;
    if (id) return { sessionId: id };
  }
  const created = await fetch("/api/v1/sessions", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  if (!created.ok) {
    throw new Error(`Failed to initialize database sandbox session (${created.status})`);
  }
  const data = (await created.json()) as { sessionId?: string; session?: { id: string } };
  return { sessionId: data.sessionId ?? data.session?.id ?? "" };
}

export function useLiveSandbox() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatusResponse | null>(null);
  const [tasks, setTasks] = useState<DbTaskRow[]>([]);
  const [workspaces, setWorkspaces] = useState<DbWorkspaceRow[]>([]);
  const [agents, setAgents] = useState<DbAgentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [statusRes, sess] = await Promise.all([
        fetch("/api/v1/status", { credentials: "include" }),
        ensureSandboxSession(),
      ]);
      if (statusRes.ok) {
        setSystemStatus((await statusRes.json()) as SystemStatusResponse);
      }
      setSessionId(sess.sessionId);

      const [tasksRes, wsRes, agentsRes] = await Promise.all([
        fetch("/api/v1/tasks", { credentials: "include" }),
        fetch("/api/v1/workspaces", { credentials: "include" }),
        fetch("/api/v1/agents", { credentials: "include" }),
      ]);

      if (tasksRes.ok) {
        const d = (await tasksRes.json()) as { tasks: DbTaskRow[] };
        setTasks(d.tasks ?? []);
      }
      if (wsRes.ok) {
        const d = (await wsRes.json()) as { workspaces: DbWorkspaceRow[] };
        setWorkspaces(d.workspaces ?? []);
      }
      if (agentsRes.ok) {
        const d = (await agentsRes.json()) as { agents: DbAgentSummary[] };
        setAgents(d.agents ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load database-backed session.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const seedNetwork = useCallback(async () => {
    setLaunching(true);
    setError(null);
    try {
      await ensureSandboxSession();
      const res = await fetch("/api/v1/sessions/seed", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to seed controlled agents (${res.status})`);
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to seed agents.");
    } finally {
      setLaunching(false);
    }
  }, [refresh]);

  const launchRealMission = useCallback(
    async (opts?: {
      title?: string;
      requestedMode?: "auto" | "live_ai" | "deterministic_fixture";
      requireHumanApproval?: boolean;
      injectBadPatch?: boolean;
      simulateInterruption?: boolean;
    }): Promise<{ taskId: string; workspaceId?: string; status: string; dispatchedTo?: string } | null> => {
      setLaunching(true);
      setError(null);
      try {
        await ensureSandboxSession();
        // Ensure 10 controlled agents exist in this session
        if (agents.length < 10) {
          await fetch("/api/v1/sessions/seed", { method: "POST", credentials: "include" });
        }

        const createRes = await fetch("/api/v1/tasks", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title:
              opts?.title ??
              (opts?.injectBadPatch
                ? "Repository Security Audit (Bad-Patch Verification Test)"
                : opts?.simulateInterruption
                  ? "Repository Security Audit (Interruption Test)"
                  : "Repository Security & Boundary Audit"),
          }),
        });
        if (!createRes.ok) {
          throw new Error(`Failed to create database task (${createRes.status})`);
        }
        const { task } = (await createRes.json()) as { task: DbTaskRow };

        const runRes = await fetch(`/api/v1/tasks/${task.id}/run`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestedMode: opts?.requestedMode ?? "auto",
            requireHumanApproval: Boolean(opts?.requireHumanApproval),
            injectBadPatch: Boolean(opts?.injectBadPatch),
            simulateInterruption: Boolean(opts?.simulateInterruption),
          }),
        });
        const runBody = (await runRes.json().catch(() => ({}))) as {
          workspaceId?: string;
          status?: string;
          dispatchedTo?: string;
          error?: string;
        };

        await refresh();

        if (!runRes.ok && runRes.status !== 422 && runRes.status !== 202) {
          setError(runBody.error ?? `Mission launch returned HTTP ${runRes.status}`);
        }

        return {
          taskId: task.id,
          workspaceId: runBody.workspaceId,
          status: runBody.status ?? (runRes.status === 202 ? "running" : "unknown"),
          dispatchedTo: runBody.dispatchedTo,
        };
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to launch collaboration mission.");
        return null;
      } finally {
        setLaunching(false);
      }
    },
    [agents.length, refresh]
  );

  return {
    sessionId,
    systemStatus,
    tasks,
    workspaces,
    agents,
    loading,
    launching,
    error,
    refresh,
    seedNetwork,
    launchRealMission,
  };
}
