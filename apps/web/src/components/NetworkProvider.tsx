"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type {
  AgentStatus,
  AttackReport,
  AttackType,
  AuditChainVerification,
  Capability,
  MissionResult,
  NetworkSnapshot,
  PermissionScope,
} from "@agentmesh/core";

const STORAGE_KEY = "agentmesh_snapshot_v1";

interface RegisterAgentPayload {
  id?: string;
  name: string;
  role: string;
  description: string;
  owner: string;
  capabilities: Capability[];
  permissions: PermissionScope[];
  initialTrust: number;
}

interface DbIdentityAgent {
  id: string;
  sessionId: string;
  handle: string;
  displayName: string;
  ownerOrg: string;
  status: string;
  reputationTier: string;
  reputationScore: number;
  identity: {
    keyId: string;
    keyFingerprint: string;
    verificationState: string;
    keyStatus: string;
  } | null;
}

interface NetworkContextValue {
  snapshot: NetworkSnapshot | null;
  dbSessionId: string | null;
  dbAgents: DbIdentityAgent[];
  lastMission: MissionResult | null;
  attackReports: Record<AttackType, AttackReport | null>;
  chainVerification: AuditChainVerification | null;
  tamperTestResult: AuditChainVerification | null;
  busy: boolean;
  error: string | null;
  theme: "dark" | "light";
  toggleTheme: () => void;
  clearError: () => void;
  runMission: () => Promise<MissionResult | null>;
  runAttack: (attackType: AttackType) => Promise<AttackReport | null>;
  runAllAttacks: () => Promise<AttackReport[] | null>;
  setAgentStatus: (agentId: string, status: AgentStatus) => Promise<void>;
  setEmergencyStop: (stopped: boolean) => Promise<void>;
  registerAgent: (payload: RegisterAgentPayload) => Promise<boolean>;
  verifyChain: () => Promise<void>;
  simulateTamper: () => Promise<void>;
  loadSampleData: () => Promise<void>;
  resetNetwork: () => Promise<void>;
}

const NetworkContext = createContext<NetworkContextValue | null>(null);

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<NetworkSnapshot | null>(null);
  const [dbSessionId, setDbSessionId] = useState<string | null>(null);
  const [dbAgents, setDbAgents] = useState<DbIdentityAgent[]>([]);
  const [lastMission, setLastMission] = useState<MissionResult | null>(null);
  const [attackReports, setAttackReports] = useState<Record<AttackType, AttackReport | null>>({
    impersonation: null,
    "fake-reviews": null,
    "bad-work": null,
  });
  const [chainVerification, setChainVerification] = useState<AuditChainVerification | null>(null);
  const [tamperTestResult, setTamperTestResult] = useState<AuditChainVerification | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("light");

  // Sync dark mode class on <html>
  useEffect(() => {
    const savedTheme = window.localStorage.getItem("agentmesh_theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    window.localStorage.setItem("agentmesh_theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const persistSnapshot = useCallback((next: NetworkSnapshot) => {
    setSnapshot(next);
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  // Load initial snapshot from sessionStorage or /api/network
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const cached = window.sessionStorage.getItem(STORAGE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as NetworkSnapshot;
          if (parsed?.version === 1 && Array.isArray(parsed.agents)) {
            if (!cancelled) {
              setSnapshot(parsed);
            }
            // Verify chain on server in background
            const res = await fetch("/api/network", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ snapshot: parsed, action: "verify-chain" }),
            });
            if (res.ok) {
              const data = await res.json();
              if (!cancelled && data.chainVerification) {
                setChainVerification(data.chainVerification);
              }
            }
            return;
          }
        }
      } catch {
        // Fallback to fresh network
      }

      const res = await fetch("/api/network");
      if (res.ok) {
        const data = await res.json();
        if (!cancelled) {
          persistSnapshot(data.snapshot);
          setChainVerification(data.chainVerification);
        }
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [persistSnapshot]);

  const callAction = useCallback(
    async (action: string, payload?: Record<string, unknown>) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch("/api/network", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ snapshot, action, payload }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error ?? "Action failed");
        }
        if (data.snapshot) {
          persistSnapshot(data.snapshot);
        }
        if (data.chainVerification) {
          setChainVerification(data.chainVerification);
        }
        return data;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unexpected error";
        setError(msg);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [snapshot, persistSnapshot]
  );

  const runMission = useCallback(async () => {
    const data = await callAction("run-mission");
    if (data?.mission) {
      setLastMission(data.mission);
      return data.mission as MissionResult;
    }
    return null;
  }, [callAction]);

  const runAttack = useCallback(
    async (attackType: AttackType) => {
      const data = await callAction("run-attack", { attackType });
      if (data?.attackReport) {
        const report = data.attackReport as AttackReport;
        setAttackReports((prev) => ({ ...prev, [attackType]: report }));
        return report;
      }
      return null;
    },
    [callAction]
  );

  const runAllAttacks = useCallback(async () => {
    const data = await callAction("run-all-attacks");
    if (data?.attackReports) {
      const list = data.attackReports as AttackReport[];
      const next: Record<AttackType, AttackReport | null> = {
        impersonation: null,
        "fake-reviews": null,
        "bad-work": null,
      };
      for (const r of list) {
        next[r.attackType] = r;
      }
      setAttackReports(next);
      return list;
    }
    return null;
  }, [callAction]);

  const setAgentStatus = useCallback(
    async (agentId: string, status: AgentStatus) => {
      await callAction("set-agent-status", { agentId, status });
    },
    [callAction]
  );

  const setEmergencyStop = useCallback(
    async (stopped: boolean) => {
      await callAction("set-emergency-stop", { stopped });
    },
    [callAction]
  );

  // Sync persistent Phase 1 DB sandbox session if DATABASE_URL + SESSION_SECRET are active
  useEffect(() => {
    let cancelled = false;
    async function syncDbSession() {
      try {
        let res = await fetch("/api/v1/sessions");
        if (res.status === 401) {
          res = await fetch("/api/v1/sessions", { method: "POST" });
        }
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.session?.id) {
          setDbSessionId(data.session.id);
          const listRes = await fetch("/api/v1/agents");
          if (listRes.ok) {
            const listData = await listRes.json();
            if (!cancelled && Array.isArray(listData?.agents)) {
              setDbAgents(listData.agents);
            }
          }
        }
      } catch {
        // DB persistence unavailable in stateless mode; continue gracefully
      }
    }
    syncDbSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const registerAgent = useCallback(
    async (payload: RegisterAgentPayload) => {
      const data = await callAction("register-agent", payload as unknown as Record<string, unknown>);
      // Also persist to Phase 1 Neon PostgreSQL identity registry when configured
      try {
        const handle = payload.id ?? payload.name.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
        const dbRes = await fetch("/api/v1/agents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            handle,
            displayName: payload.name,
            ownerOrg: payload.owner,
            role: payload.role,
            description: payload.description,
            capabilities: payload.capabilities,
            declaredScopes: payload.permissions,
          }),
        });
        if (dbRes.ok) {
          const dbData = await dbRes.json();
          if (dbData?.agent) {
            setDbAgents((prev) => [dbData.agent, ...prev]);
          }
        }
      } catch {
        // Stateless fallback remains active
      }
      return Boolean(data?.agent);
    },
    [callAction]
  );

  const verifyChain = useCallback(async () => {
    setTamperTestResult(null);
    await callAction("verify-chain");
  }, [callAction]);

  const simulateTamper = useCallback(async () => {
    const data = await callAction("simulate-tamper");
    if (data?.tamperTestResult) {
      setTamperTestResult(data.tamperTestResult);
    }
  }, [callAction]);

  const loadSampleData = useCallback(async () => {
    const data = await callAction("load-sample");
    if (data?.snapshot) {
      setLastMission(null);
      setTamperTestResult(null);
      setAttackReports({ impersonation: null, "fake-reviews": null, "bad-work": null });
    }
  }, [callAction]);

  const resetNetwork = useCallback(async () => {
    const data = await callAction("reset");
    if (data?.snapshot) {
      setLastMission(null);
      setTamperTestResult(null);
      setAttackReports({ impersonation: null, "fake-reviews": null, "bad-work": null });
    }
  }, [callAction]);

  return (
    <NetworkContext.Provider
      value={{
        snapshot,
        dbSessionId,
        dbAgents,
        lastMission,
        attackReports,
        chainVerification,
        tamperTestResult,
        busy,
        error,
        theme,
        toggleTheme,
        clearError: () => setError(null),
        runMission,
        runAttack,
        runAllAttacks,
        setAgentStatus,
        setEmergencyStop,
        registerAgent,
        verifyChain,
        simulateTamper,
        loadSampleData,
        resetNetwork,
      }}
    >
      {children}
    </NetworkContext.Provider>
  );
}

export function useNetwork() {
  const ctx = useContext(NetworkContext);
  if (!ctx) {
    throw new Error("useNetwork must be used inside NetworkProvider");
  }
  return ctx;
}
