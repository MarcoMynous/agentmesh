"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Database, Play, ShieldCheck, StopCircle } from "lucide-react";
import { ensureSandboxSession } from "@/lib/useLiveSandbox";

export function SettingsGovernancePanel() {
  const [emergencyStop, setEmergencyStop] = useState(false);
  const [stopGeneration, setStopGeneration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      await ensureSandboxSession();
      const res = await fetch("/api/v1/governance/overview", { credentials: "include" });
      if (res.ok) {
        const data = (await res.json()) as {
          session: { emergencyStop: boolean; stopGeneration: number } | null;
        };
        setEmergencyStop(Boolean(data.session?.emergencyStop));
        setStopGeneration(data.session?.stopGeneration ?? 0);
      }
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleStop(activate: boolean) {
    setBusy(true);
    try {
      await fetch(
        activate ? "/api/v1/governance/emergency-stop" : "/api/v1/governance/resume",
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: activate
              ? "Session emergency stop triggered from Settings."
              : "Explicit authorized session resumption from Settings.",
          }),
        }
      );
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-light-primary dark:text-dark-primary" />
            <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Enforceable Session Governance Controls (Live DB)
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              Active · stopGen:{stopGeneration}
            </span>
          </div>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Implemented live controls directly enforce PostgreSQL session stop fencing, JIT lease revocation, and policy thresholds (`Established ≥ 60 & 3 tasks`, `Verified ≥ 85 & 5 tasks`). Other preference fields below are local preview settings deferred to Phase 4+.
          </p>
        </div>

        <button
          type="button"
          disabled={!loaded || busy}
          onClick={() => void toggleStop(!emergencyStop)}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-label-sm font-medium shrink-0 ${
            emergencyStop
              ? "bg-light-success dark:bg-dark-success text-light-on-success dark:text-dark-on-success"
              : "bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger"
          }`}
        >
          {emergencyStop ? <Play className="w-3.5 h-3.5" /> : <StopCircle className="w-3.5 h-3.5" />}
          {emergencyStop ? "Resume Sandbox Session" : "Activate Emergency Stop"}
        </button>
      </div>
    </div>
  );
}
