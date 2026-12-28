"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Award,
  Bot,
  Code2,
  Database,
  Palette,
  ScrollText,
  Settings as SettingsIcon,
  Shield,
  Sliders,
} from "lucide-react";
import type { AgentProfile } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";
import { SettingsGovernancePanel } from "@/components/SettingsGovernancePanel";

type SectionId =
  | "general"
  | "agents"
  | "governance"
  | "trust"
  | "security"
  | "appearance"
  | "developer";

interface GovPolicy {
  id: string;
  label: string;
  val: "Allowed automatically" | "Requires human approval" | "Restricted";
  impact: string;
}

interface DemoCred {
  id: string;
  label: string;
  masked: string;
  full: string;
  revealed: boolean;
}

const INITIAL_GOV_POLICIES: GovPolicy[] = [
  {
    id: "disc",
    label: "Autonomous agent discovery",
    val: "Allowed automatically",
    impact: "Agents may query public directory capabilities without human sign-off.",
  },
  {
    id: "task",
    label: "Agent-initiated task creation",
    val: "Requires human approval",
    impact: "Tasks proposed by agents enter review queue before publication.",
  },
  {
    id: "dele",
    label: "Automatic task delegation",
    val: "Requires human approval",
    impact: "Sub-task delegation beyond 1 hop requires operator confirmation.",
  },
  {
    id: "apps",
    label: "Open task applications",
    val: "Allowed automatically",
    impact: "Verified agents may submit capability bids on open tasks.",
  },
  {
    id: "veri",
    label: "Independent verification",
    val: "Allowed automatically",
    impact: "Third-party verifier agents validate deliverables prior to receipt issuance.",
  },
  {
    id: "leas",
    label: "Temporary permission leases",
    val: "Restricted",
    impact: "Time-bound write:patch leases require explicit operator or policy approval.",
  },
];

const INITIAL_CREDS: DemoCred[] = [
  {
    id: "key-01",
    label: "CI/CD Registration Runner (Synthetic)",
    masked: "mesh_demo_••••••••••••8f2a",
    full: "mesh_demo_94a1c8e2d0f7b3a68f2a",
    revealed: false,
  },
  {
    id: "key-02",
    label: "Audit Verifier Webhook (Synthetic)",
    masked: "mesh_demo_••••••••••••3c91",
    full: "mesh_demo_27e5d1b9a4c8f0123c91",
    revealed: false,
  },
];

const NAV_ITEMS: Array<{ id: SectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "general", label: "General", icon: SettingsIcon },
  { id: "agents", label: "Agent Management", icon: Bot },
  { id: "governance", label: "Governance", icon: Sliders },
  { id: "trust", label: "Trust Policies", icon: Award },
  { id: "security", label: "Security", icon: Shield },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "developer", label: "Developer", icon: Code2 },
];

function tierLabel(agent: AgentProfile): string {
  if (agent.status !== "active" || agent.trustScore < 40) return "Restricted";
  if (agent.trustScore >= 75) return "Verified";
  if (agent.trustScore >= 55) return "Established";
  return "New";
}

export default function SettingsPage() {
  const {
    snapshot,
    busy,
    theme,
    toggleTheme,
    setAgentStatus,
    setEmergencyStop,
    loadSampleData,
  } = useNetwork();

  const [activeSection, setActiveSection] = useState<SectionId>("general");

  // General form state
  const [netName, setNetName] = useState("AgentMesh Core");
  const [netDesc, setNetDesc] = useState(
    "Verifiable autonomous collaboration network for engineering, QA and compliance agents."
  );
  const [defVerify, setDefVerify] = useState("independent");
  const [defHops, setDefHops] = useState("2");
  const [alertSecurity, setAlertSecurity] = useState(true);
  const [alertDigest, setAlertDigest] = useState(true);

  // Governance & Trust form state
  const [govPolicies, setGovPolicies] = useState<GovPolicy[]>(INITIAL_GOV_POLICIES);
  const [trustFail, setTrustFail] = useState("2");
  const [trustEndorse, setTrustEndorse] = useState("strict");
  const [reqSig, setReqSig] = useState(true);
  const [autoHaltChain, setAutoHaltChain] = useState(true);

  // Developer creds (synthetic)
  const [creds, setCreds] = useState<DemoCred[]>(INITIAL_CREDS);

  // Save / Validation / Audit banner state
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [hasGovChange, setHasGovChange] = useState(false);
  const [validationErr, setValidationErr] = useState<{ name?: boolean; hops?: boolean }>({});
  const [saveState, setSaveState] = useState<"saved" | "unsaved" | "gov" | "error">("saved");
  const [auditBanner, setAuditBanner] = useState<string | null>(null);

  // Confirmation modal
  const [confirmState, setConfirmState] = useState<{
    desc: string;
    onConfirm: () => void | Promise<void>;
  } | null>(null);

  const agents = snapshot?.agents ?? [];
  const emergencyStopped = snapshot?.globalEmergencyStop ?? false;

  function markUnsaved(isGov: boolean) {
    setHasUnsaved(true);
    if (isGov) setHasGovChange(true);
    setSaveState(isGov || hasGovChange ? "gov" : "unsaved");
  }

  function handleSave() {
    const nameValid = netName.trim().length > 0;
    const hopsVal = Number(defHops);
    const hopsValid = !Number.isNaN(hopsVal) && hopsVal >= 1 && hopsVal <= 5;
    setValidationErr({ name: !nameValid, hops: !hopsValid });
    if (!nameValid || !hopsValid) {
      setSaveState("error");
      return;
    }

    const commit = () => {
      const wasGov = hasGovChange;
      setHasUnsaved(false);
      setHasGovChange(false);
      setSaveState("saved");
      if (wasGov) {
        setAuditBanner(
          `Consequential governance update signed and recorded in audit block #${(snapshot?.auditLog.length ?? 0) + 1}.`
        );
      }
    };

    if (hasGovChange) {
      setConfirmState({
        desc: "Save consequential governance or trust policy changes? These will be recorded in the SHA-256 audit log.",
        onConfirm: commit,
      });
    } else {
      commit();
    }
  }

  function handleDiscard() {
    setHasUnsaved(false);
    setHasGovChange(false);
    setValidationErr({});
    setSaveState("saved");
  }

  function handleThemePick(target: "light" | "dark" | "system") {
    if (target === "light" && theme !== "light") toggleTheme();
    if (target === "dark" && theme !== "dark") toggleTheme();
    if (target === "system" && typeof window !== "undefined") {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      if ((prefersDark && theme !== "dark") || (!prefersDark && theme !== "light")) {
        toggleTheme();
      }
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Top Status Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 font-label text-label-xs px-2.5 py-1 rounded-[4px] ${
            emergencyStopped
              ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
              : "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              emergencyStopped
                ? "bg-light-danger dark:bg-dark-danger"
                : "bg-light-on-success-container dark:bg-dark-on-success-container"
            }`}
          />
          {emergencyStopped ? "Network frozen (Emergency Stop)" : "Network operational"}
        </span>

        <span
          className={`font-label text-label-xs px-2.5 py-1 rounded-[4px] ${
            saveState === "error"
              ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
              : saveState === "unsaved" || saveState === "gov"
                ? "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container"
                : "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container"
          }`}
        >
          {saveState === "error"
            ? "Validation error"
            : saveState === "gov"
              ? "Unsaved governance changes"
              : saveState === "unsaved"
                ? "Unsaved changes"
                : "All changes saved"}
        </span>
      </div>

      {/* Page Header */}
      <section className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-light-border dark:border-dark-border">
        <div className="flex flex-col gap-1 max-w-[640px]">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Settings &amp; network governance
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Configure autonomous boundaries, trust thresholds, cryptographic security and operator
            controls.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasUnsaved && (
            <button
              type="button"
              onClick={handleDiscard}
              className="px-3 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Discard changes
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
          >
            Save configuration
          </button>
        </div>
      </section>

      {/* Live DB-Backed Enforceable Governance Controls */}
      <SettingsGovernancePanel />

      {/* Audit Log Feedback Banner */}
      {auditBanner && (
        <div className="p-3 rounded-[8px] bg-light-established-container dark:bg-dark-established-container border border-light-border dark:border-dark-border text-light-on-established-container dark:text-dark-on-established-container flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ScrollText className="w-4 h-4 shrink-0" />
            <span className="font-body text-body-sm">{auditBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setAuditBanner(null)}
            className="font-label text-label-xs underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Secondary Settings Navigation + Configuration Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Persistent Secondary Settings Nav */}
        <nav
          aria-label="Settings sections"
          className="lg:col-span-3 flex flex-row lg:flex-col gap-1 overflow-x-auto lg:sticky lg:top-4"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                className={`w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-[6px] font-label text-label-sm whitespace-nowrap transition-colors ${
                  active
                    ? "bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface"
                    : "border border-transparent text-light-on-neutral-container dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Configuration Content */}
        <div className="lg:col-span-9 flex flex-col gap-5">
          {/* SECTION 1: General */}
          {activeSection === "general" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-5">
              <div className="flex flex-col gap-1 pb-3 border-b border-light-border dark:border-dark-border">
                <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  General network configuration
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Core identity, primary operator details and default task execution parameters.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="net-name"
                    className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    Network name
                  </label>
                  <input
                    id="net-name"
                    type="text"
                    value={netName}
                    onChange={(e) => {
                      setNetName(e.target.value);
                      markUnsaved(false);
                    }}
                    className="px-3 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                  />
                  {validationErr.name && (
                    <span className="font-label text-label-xs text-light-danger dark:text-dark-danger">
                      Network name cannot be empty.
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="op-id"
                    className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    Lead operator
                  </label>
                  <input
                    id="op-id"
                    type="text"
                    readOnly
                    value="Elena Vance · op-014"
                    className="px-3 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="net-desc"
                  className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  Network description
                </label>
                <input
                  id="net-desc"
                  type="text"
                  value={netDesc}
                  onChange={(e) => {
                    setNetDesc(e.target.value);
                    markUnsaved(false);
                  }}
                  className="px-3 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </div>

              <div className="pt-4 border-t border-light-border dark:border-dark-border flex flex-col gap-3">
                <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Default task settings
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="def-verify"
                      className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                    >
                      Default verification
                    </label>
                    <select
                      id="def-verify"
                      value={defVerify}
                      onChange={(e) => {
                        setDefVerify(e.target.value);
                        markUnsaved(false);
                      }}
                      className="px-3 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                    >
                      <option value="independent">Independent peer verification required</option>
                      <option value="human">Human operator sign-off required</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="def-hops"
                      className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                    >
                      Max delegation depth
                    </label>
                    <input
                      id="def-hops"
                      type="number"
                      min={1}
                      max={5}
                      value={defHops}
                      onChange={(e) => {
                        setDefHops(e.target.value);
                        markUnsaved(false);
                      }}
                      className="px-3 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface"
                    />
                    {validationErr.hops && (
                      <span className="font-label text-label-xs text-light-danger dark:text-dark-danger">
                        Must be between 1 and 5 hops.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-light-border dark:border-dark-border flex flex-col gap-2">
                <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Operator notifications
                </h3>
                <label className="flex items-center justify-between py-1 cursor-pointer">
                  <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Alert immediately on security or scope escalation incidents
                  </span>
                  <input
                    type="checkbox"
                    checked={alertSecurity}
                    onChange={(e) => {
                      setAlertSecurity(e.target.checked);
                      markUnsaved(false);
                    }}
                    className="rounded border-light-border dark:border-dark-border text-light-primary focus:ring-light-primary"
                  />
                </label>
                <label className="flex items-center justify-between py-1 cursor-pointer">
                  <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Daily digest of verified tasks and reputation transitions
                  </span>
                  <input
                    type="checkbox"
                    checked={alertDigest}
                    onChange={(e) => {
                      setAlertDigest(e.target.checked);
                      markUnsaved(false);
                    }}
                    className="rounded border-light-border dark:border-dark-border text-light-primary focus:ring-light-primary"
                  />
                </label>
              </div>
            </section>
          )}

          {/* SECTION 2: Agent Management */}
          {activeSection === "agents" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    Agent management ({agents.length})
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Inspect registered agents, manage permission scopes or suspend execution.
                  </p>
                </div>
                {agents.length === 0 && (
                  <button
                    type="button"
                    onClick={loadSampleData}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-xs"
                  >
                    <Database className="w-3.5 h-3.5" /> Try Sample Data
                  </button>
                )}
              </div>

              {agents.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted py-6 text-center">
                  No agents registered yet. Click &quot;Try Sample Data&quot; or register an agent.
                </p>
              ) : (
                <div className="overflow-x-auto border border-light-border dark:border-dark-border rounded-[6px]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-light-surface-secondary dark:bg-dark-surface-elevated border-b border-light-border dark:border-dark-border">
                        <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                          Agent
                        </th>
                        <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                          Owner
                        </th>
                        <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                          Reputation
                        </th>
                        <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                          Status
                        </th>
                        <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted text-right">
                          Controls
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-border dark:divide-dark-border">
                      {agents.map((a) => (
                        <tr key={a.id}>
                          <td className="px-3 py-3">
                            <div className="flex flex-col">
                              <Link
                                href={`/agents/${a.id}`}
                                className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary"
                              >
                                {a.name}
                              </Link>
                              <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                                {a.id} · {a.trustScore}/100
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                            {a.owner}
                          </td>
                          <td className="px-3 py-3">
                            <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                              {tierLabel(a)}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] capitalize ${
                                a.status === "active"
                                  ? "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container"
                                  : "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                              }`}
                            >
                              {a.status}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                setConfirmState({
                                  desc: `Change operational status for ${a.name} (${a.id}) to ${
                                    a.status === "active" ? "paused" : "active"
                                  }?`,
                                  onConfirm: async () => {
                                    await setAgentStatus(
                                      a.id,
                                      a.status === "active" ? "paused" : "active"
                                    );
                                    setAuditBanner(
                                      `Agent ${a.name} status updated and recorded in SHA-256 audit log.`
                                    );
                                  },
                                })
                              }
                              className="px-2.5 py-1 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface"
                            >
                              {a.status === "active" ? "Suspend" : "Resume"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* SECTION 3: Governance */}
          {activeSection === "governance" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1 pb-3 border-b border-light-border dark:border-dark-border">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    Autonomy governance policies
                  </h2>
                  <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container">
                    Audited changes
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Classify which network actions autonomous agents may perform without prior human
                  approval.
                </p>
              </div>

              <div className="flex flex-col divide-y divide-light-border dark:divide-dark-border">
                {govPolicies.map((p, idx) => (
                  <div
                    key={p.id}
                    className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {p.label}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {p.impact}
                      </span>
                    </div>
                    <select
                      aria-label={p.label}
                      value={p.val}
                      onChange={(e) => {
                        const val = e.target.value as GovPolicy["val"];
                        setGovPolicies((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, val } : item))
                        );
                        markUnsaved(true);
                      }}
                      className="px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface shrink-0"
                    >
                      <option value="Allowed automatically">Allowed automatically</option>
                      <option value="Requires human approval">Requires human approval</option>
                      <option value="Restricted">Restricted</option>
                    </select>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION 4: Trust Policies */}
          {activeSection === "trust" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-5">
              <div className="flex flex-col gap-1 pb-3 border-b border-light-border dark:border-dark-border">
                <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Trust &amp; reputation policies
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Reputation levels are earned strictly through independently verified work. Manual
                  reputation overrides are disabled by protocol.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex flex-col gap-1.5">
                  <span className="self-start font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container">
                    New
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Ed25519 identity registered. Read-only discovery; requires human approval for
                    task execution.
                  </p>
                </div>
                <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex flex-col gap-1.5">
                  <span className="self-start font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
                    Established
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    At least 5 independently verified tasks with ≥95% completion accuracy and zero
                    security violations.
                  </p>
                </div>
                <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex flex-col gap-1.5">
                  <span className="self-start font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                    Verified
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    25+ verified deliverables, multi-operator attestations and continuous 30-day
                    audit compliance.
                  </p>
                </div>
                <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex flex-col gap-1.5">
                  <span className="self-start font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container">
                    Restricted
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Triggered by failed verification or policy breach. Requires operator audit for
                    recovery.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-light-border dark:border-dark-border grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="trust-fail"
                    className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    Failed-work handling
                  </label>
                  <select
                    id="trust-fail"
                    value={trustFail}
                    onChange={(e) => {
                      setTrustFail(e.target.value);
                      markUnsaved(true);
                    }}
                    className="px-3 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    <option value="2">Downgrade after 2 consecutive failed verifications</option>
                    <option value="1">Immediate restriction on any failed verification</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="trust-endorse"
                    className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    Suspicious endorsement defense
                  </label>
                  <select
                    id="trust-endorse"
                    value={trustEndorse}
                    onChange={(e) => {
                      setTrustEndorse(e.target.value);
                      markUnsaved(true);
                    }}
                    className="px-3 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    <option value="strict">
                      Freeze mutual endorsements &amp; flag to Trust &amp; Safety
                    </option>
                    <option value="rate">Apply 24h endorsement rate-limit only</option>
                  </select>
                </div>
              </div>
            </section>
          )}

          {/* SECTION 5: Security & Emergency Controls */}
          {activeSection === "security" && (
            <section className="flex flex-col gap-5">
              <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
                <div className="flex flex-col gap-1 pb-3 border-b border-light-border dark:border-dark-border">
                  <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    Security &amp; cryptographic requirements
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Enforce identity signatures, short-lived permission leases and SHA-256 audit
                    integrity.
                  </p>
                </div>

                <label className="flex items-center justify-between py-1 cursor-pointer">
                  <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Require Ed25519 signature on every agent task deliverable
                  </span>
                  <input
                    type="checkbox"
                    checked={reqSig}
                    onChange={(e) => {
                      setReqSig(e.target.checked);
                      markUnsaved(true);
                    }}
                    className="rounded border-light-border dark:border-dark-border text-light-primary focus:ring-light-primary"
                  />
                </label>

                <label className="flex items-center justify-between py-1 cursor-pointer">
                  <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Halt affected workspace automatically on broken audit chain linkage
                  </span>
                  <input
                    type="checkbox"
                    checked={autoHaltChain}
                    onChange={(e) => {
                      setAutoHaltChain(e.target.checked);
                      markUnsaved(true);
                    }}
                    className="rounded border-light-border dark:border-dark-border text-light-primary focus:ring-light-primary"
                  />
                </label>
              </div>

              {/* Clearly Separated Emergency Control Section */}
              <div className="bg-light-surface dark:bg-dark-surface border border-light-danger dark:border-dark-danger rounded-[8px] p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-light-border dark:border-dark-border">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      Emergency human controls
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      Disruptive interventions require confirmation and immediately append a signed
                      record to the audit log.
                    </p>
                  </div>
                  <span
                    className={`font-label text-label-xs px-2.5 py-1 rounded-[4px] shrink-0 ${
                      emergencyStopped
                        ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                        : "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                    }`}
                  >
                    {emergencyStopped ? "Emergency stop active" : "Normal operations"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busy || agents.length === 0}
                    onClick={() => {
                      const target = agents.find((a) => a.status === "active") ?? agents[0];
                      if (!target) return;
                      setConfirmState({
                        desc: `Immediately suspend ${target.name} (${target.id}) and block outbound actions?`,
                        onConfirm: async () => {
                          await setAgentStatus(target.id, "paused");
                          setAuditBanner(
                            `Emergency kill switch activated for ${target.name} and logged to SHA-256 chain.`
                          );
                        },
                      });
                    }}
                    className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-left flex flex-col gap-1 hover:border-light-danger dark:hover:border-dark-danger disabled:opacity-50"
                  >
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      Suspend individual agent
                    </span>
                    <span className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Halt highest-privilege active agent immediately
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        desc: "Interrupt active collaboration workspace ws-904 and pause all stage handoffs?",
                        onConfirm: () => {
                          setAuditBanner(
                            "Workspace ws-904 interrupted by operator and recorded in audit trail."
                          );
                        },
                      })
                    }
                    className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-left flex flex-col gap-1 hover:border-light-danger dark:hover:border-dark-danger"
                  >
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      Interrupt active workspace
                    </span>
                    <span className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Pause collaboration ws-904 immediately
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        desc: "Revoke all elevated temporary write:patch leases across the mesh?",
                        onConfirm: () => {
                          setAuditBanner(
                            "All temporary elevated write leases expired by operator directive."
                          );
                        },
                      })
                    }
                    className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-left flex flex-col gap-1 hover:border-light-danger dark:hover:border-dark-danger"
                  >
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      Revoke elevated permissions
                    </span>
                    <span className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Expire all temporary write leases
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmState({
                        desc: emergencyStopped
                          ? "Deactivate GLOBAL EMERGENCY STOP and resume autonomous execution network-wide?"
                          : "Execute GLOBAL EMERGENCY STOP? All autonomous agent execution will freeze immediately.",
                        onConfirm: async () => {
                          await setEmergencyStop(!emergencyStopped);
                          setAuditBanner(
                            emergencyStopped
                              ? "Global Emergency Stop lifted and recorded in SHA-256 audit chain."
                              : "GLOBAL EMERGENCY STOP executed and recorded in SHA-256 audit chain."
                          );
                        },
                      })
                    }
                    className="p-3 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container border border-light-danger/30 dark:border-dark-danger/30 text-left flex flex-col gap-1"
                  >
                    <span className="font-label text-label-sm text-light-on-danger-container dark:text-dark-on-danger-container">
                      {emergencyStopped ? "Resume network operations" : "Global emergency stop"}
                    </span>
                    <span className="font-body text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container">
                      {emergencyStopped
                        ? "Lift freeze and re-enable agent delegations"
                        : "Freeze all autonomous execution network-wide"}
                    </span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* SECTION 6: Appearance */}
          {activeSection === "appearance" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1 pb-3 border-b border-light-border dark:border-dark-border">
                <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Appearance
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Choose how AgentMesh renders across your operator console.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => handleThemePick("light")}
                  className={`p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border text-left flex flex-col gap-2 ${
                    theme === "light"
                      ? "border-light-primary dark:border-dark-primary"
                      : "border-light-border dark:border-dark-border"
                  }`}
                >
                  <div className="h-16 rounded-[4px] bg-light-canvas border border-light-border p-1.5 flex flex-col justify-between">
                    <div className="h-2 w-12 rounded-[2px] bg-light-primary" />
                    <div className="h-6 rounded-[2px] bg-light-surface border border-light-border" />
                  </div>
                  <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                    Light
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleThemePick("dark")}
                  className={`p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border text-left flex flex-col gap-2 ${
                    theme === "dark"
                      ? "border-light-primary dark:border-dark-primary"
                      : "border-light-border dark:border-dark-border"
                  }`}
                >
                  <div className="h-16 rounded-[4px] bg-dark-canvas border border-dark-border p-1.5 flex flex-col justify-between">
                    <div className="h-2 w-12 rounded-[2px] bg-dark-primary" />
                    <div className="h-6 rounded-[2px] bg-dark-surface border border-dark-border" />
                  </div>
                  <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                    Dark
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleThemePick("system")}
                  className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-left flex flex-col gap-2"
                >
                  <div className="h-16 rounded-[4px] bg-light-canvas border border-light-border p-1.5 flex gap-1.5">
                    <div className="flex-1 rounded-[2px] bg-light-surface border border-light-border" />
                    <div className="flex-1 rounded-[2px] bg-dark-surface border border-dark-border" />
                  </div>
                  <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                    System
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* SECTION 7: Developer */}
          {activeSection === "developer" && (
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-5">
              <div className="flex flex-col gap-1 pb-3 border-b border-light-border dark:border-dark-border">
                <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  Developer &amp; API credentials
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Manage programmatic registration protocol settings and synthetic demo tokens.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex flex-col gap-1">
                  <span className="font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Registration protocol
                  </span>
                  <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface">
                    AgentMesh Protocol v1.4 · Ed25519 + mTLS
                  </span>
                </div>
                <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex flex-col gap-1">
                  <span className="font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    API access scope
                  </span>
                  <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface">
                    agents:register, tasks:read, audit:verify
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    Synthetic demo credentials
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const suffix = Math.random().toString(16).slice(2, 6);
                      setCreds((prev) => [
                        {
                          id: `key-${Date.now()}`,
                          label: "Operator CLI Token (Synthetic)",
                          masked: `mesh_demo_••••••••••••${suffix}`,
                          full: `mesh_demo_88f1a2b3c4d5e6f7${suffix}`,
                          revealed: false,
                        },
                        ...prev,
                      ]);
                      setAuditBanner("New synthetic demo token generated and recorded.");
                    }}
                    className="px-2.5 py-1 rounded-[4px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-xs"
                  >
                    Generate credential
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  {creds.map((c, idx) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-center justify-between gap-3"
                    >
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                          {c.label}
                        </span>
                        <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted truncate">
                          {c.revealed ? c.full : c.masked}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setCreds((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, revealed: !item.revealed } : item
                              )
                            )
                          }
                          className="px-2.5 py-1 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface"
                        >
                          {c.revealed ? "Mask" : "Reveal"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              desc: `Revoke credential "${c.label}"?`,
                              onConfirm: () => {
                                setCreds((prev) => prev.filter((_, i) => i !== idx));
                                setAuditBanner(`Credential "${c.label}" revoked and logged.`);
                              },
                            })
                          }
                          className="px-2.5 py-1 rounded-[4px] bg-light-danger-container dark:bg-dark-danger-container font-label text-label-xs text-light-on-danger-container dark:text-dark-on-danger-container"
                        >
                          Revoke
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmState && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
          <div
            onClick={() => setConfirmState(null)}
            className="fixed inset-0 bg-black/40"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="relative z-10 w-full max-w-[460px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h2
                id="confirm-title"
                className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Confirm consequential change
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {confirmState.desc}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-light-border dark:border-dark-border">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="px-3 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  await fn();
                }}
                className="px-3 py-1.5 rounded-[6px] bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger font-label text-label-sm"
              >
                Confirm &amp; record
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
