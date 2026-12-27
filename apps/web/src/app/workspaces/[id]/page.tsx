"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CheckSquare,
  Compass,
  Layers,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  ShieldCheck,
  Sliders,
  StopCircle,
  Sun,
} from "lucide-react";
import { useNetwork } from "@/components/NetworkProvider";
import { LiveDbWorkspaceDetail } from "@/components/LiveDbWorkspaceDetail";
import { UUID_RE } from "@/lib/useLiveSandbox";

type WsState = "live" | "completed" | "failed" | "denied" | "blocked" | "stopped";

const STAGES = [
  { id: 1, name: "1. Task publication & scoping", agent: "Scout-Alpha", dep: "None", status: "Completed", type: "success" },
  { id: 2, name: "2. Partner discovery", agent: "Scout-Alpha", dep: "Stage 1", status: "Completed", type: "success" },
  { id: 3, name: "3. Vulnerability & CVE triage", agent: "Scout-Alpha", dep: "Stage 2", status: "Completed", type: "success" },
  { id: 4, name: "4. Corrective patch & tests", agent: "Builder-Nova", dep: "Stage 3", status: "Executing", type: "established" },
  { id: 5, name: "5. Independent verification", agent: "Verifier-Vex", dep: "Stage 4", status: "Waiting", type: "neutral" },
  { id: 6, name: "6. Receipt & lease revocation", agent: "Verifier-Vex", dep: "Stage 5", status: "Waiting", type: "neutral" },
];

function badgeCls(type: string) {
  if (type === "success") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (type === "established") {
    return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
  }
  if (type === "warning") {
    return "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container";
  }
  if (type === "danger") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  return "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-surface-muted";
}

export default function LiveWorkspacePage() {
  const params = useParams<{ id: string }>();
  if (params?.id && UUID_RE.test(params.id)) {
    return <LiveDbWorkspaceDetail workspaceId={params.id} />;
  }
  return <LegacyLiveWorkspaceView workspaceId={params?.id ?? ""} />;
}

function LegacyLiveWorkspaceView({ workspaceId }: { workspaceId: string }) {
  const params = { id: workspaceId };
  const { snapshot, lastMission, theme, toggleTheme, setEmergencyStop, busy } = useNetwork();

  const [railExpanded, setRailExpanded] = useState(false);
  const [activeStage, setActiveStage] = useState(4);
  const [inspTab, setInspTab] = useState<"deliverables" | "participants" | "permissions" | "verification">("deliverables");
  const [wsState, setWsState] = useState<WsState>("live");
  const [permDecision, setPermDecision] = useState<"pending" | "approved" | "denied">("pending");
  const [directiveInput, setDirectiveInput] = useState("");
  const [directives, setDirectives] = useState<Array<{ time: string; text: string }>>([
    {
      time: "14:25:18",
      text: "Keep outbound network egress disabled during patch testing; require Verifier-Vex to run all 4 automated checks before co-signing.",
    },
  ]);

  const agents = snapshot?.agents ?? [];
  const receipts = snapshot?.receipts ?? [];
  const latestReceipt = receipts[0];

  const focusedStage = STAGES.find((s) => s.id === activeStage) ?? STAGES[3];

  function handleSendDirective(e: React.FormEvent) {
    e.preventDefault();
    const text = directiveInput.trim();
    if (!text) return;
    const now = new Date().toLocaleTimeString([], { hour12: false });
    setDirectives((prev) => [...prev, { time: now, text }]);
    setDirectiveInput("");
  }

  async function handleEmergencyStop() {
    setWsState("stopped");
    await setEmergencyStop(true);
  }

  const stateBannerMeta: Record<
    Exclude<WsState, "live">,
    { title: string; tone: string; msg: string; badge: string }
  > = {
    completed: {
      title: "Collaboration completed & verified",
      tone: "success",
      badge: "Completed · Verified",
      msg: `6/6 stages completed, 4/4 automated checks passed, and temporary JIT write:patch lease automatically revoked.`,
    },
    failed: {
      title: "Verification failed",
      tone: "danger",
      badge: "Verification failed",
      msg: "Verifier-Vex rejected the deliverable after 3/4 automated checks failed; stake slashed and lease revoked.",
    },
    denied: {
      title: "Permission denied",
      tone: "warning",
      badge: "Permission denied",
      msg: "Human operator denied the temporary write:patch lease; execution paused pending reassignment.",
    },
    blocked: {
      title: "Execution blocked",
      tone: "warning",
      badge: "Execution blocked",
      msg: "Zero-trust policy guard blocked an unapproved external network egress request.",
    },
    stopped: {
      title: "Emergency stopped",
      tone: "danger",
      badge: "Emergency stopped",
      msg: "Workspace halted by Elena Vance (op-014); all active JIT permission leases immediately revoked.",
    },
  };

  return (
    <div className="min-h-screen flex bg-light-canvas dark:bg-dark-canvas text-light-on-surface dark:text-dark-on-surface">
      {/* Compact Icon Rail Sidebar */}
      <aside
        className={`${
          railExpanded ? "w-[220px]" : "w-[68px]"
        } shrink-0 sticky top-0 h-screen bg-light-surface dark:bg-dark-surface border-r border-light-border dark:border-dark-border flex flex-col justify-between transition-all duration-200`}
      >
        <div className="flex flex-col">
          <div className="h-[56px] px-3 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2">
            <Link href="/" className="flex items-center gap-2 min-w-0" title="AgentMesh">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                className="shrink-0 text-light-primary dark:text-dark-primary"
              >
                <rect x="2" y="2" width="20" height="20" rx="5" stroke="currentColor" strokeWidth="1.75" />
                <circle cx="8.5" cy="9" r="1.75" fill="currentColor" />
                <circle cx="15.5" cy="9" r="1.75" fill="currentColor" />
                <circle cx="12" cy="15.5" r="1.75" fill="currentColor" />
                <path
                  d="M9.8 10.2L11.2 14M14.2 10.2L12.8 14M10.25 9H13.75"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              {railExpanded && <span className="font-headline text-title-sm truncate">AgentMesh</span>}
            </Link>
            <button
              type="button"
              onClick={() => setRailExpanded((v) => !v)}
              aria-label="Toggle sidebar"
              className="p-1 rounded-[4px] text-light-on-surface-muted hover:text-light-on-surface"
            >
              {railExpanded ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav className="p-2 flex flex-col gap-1">
            {[
              { href: "/", label: "Overview", icon: Network },
              { href: "/explore", label: "Explore", icon: Compass },
              { href: "/mission", label: "Tasks", icon: CheckSquare },
              { href: "/workspaces", label: "Workspaces", icon: Layers, active: true },
              { href: "/attacks", label: "Trust & Safety", icon: ShieldCheck },
              { href: "/audit", label: "Activity", icon: ScrollText },
              { href: "/settings", label: "Settings", icon: Sliders },
            ].map(({ href, label, icon: Icon, active }) => (
              <Link
                key={href}
                href={href}
                title={label}
                className={`flex items-center ${
                  railExpanded ? "gap-3 px-2.5" : "justify-center px-2"
                } py-2 rounded-[6px] font-label text-label-md transition-colors ${
                  active
                    ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                    : "text-light-on-surface-muted dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {railExpanded && <span className="truncate">{label}</span>}
              </Link>
            ))}
          </nav>
        </div>

        <div className="p-2.5 border-t border-light-border dark:border-dark-border flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Switch color theme"
            className="inline-flex items-center justify-center gap-1.5 p-1.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-xs"
          >
            {theme === "dark" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            {railExpanded && <span>{theme === "dark" ? "Dark" : "Light"}</span>}
          </button>
          <div
            className="w-8 h-8 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-light-border dark:border-dark-border flex items-center justify-center font-label text-label-sm"
            title="Elena Vance · op-014"
          >
            EV
          </div>
        </div>
      </aside>

      {/* Main Workspace Operations Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Workspace Header */}
        <header className="bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/workspaces"
                className="font-label text-label-xs text-light-on-surface-muted hover:text-light-on-surface"
              >
                Workspaces
              </Link>
              <span className="text-light-on-surface-muted">/</span>
              <span className="font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border">
                {params.id}
              </span>
              <span
                className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${
                  wsState === "live"
                    ? badgeCls("established")
                    : badgeCls(stateBannerMeta[wsState].tone)
                }`}
              >
                {wsState === "live" ? "Executing · Stage 4/6" : stateBannerMeta[wsState].badge}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-headline text-headline-md">
                {lastMission?.title ?? latestReceipt?.title ?? "Synthetic Repo Security Audit"}
              </h1>
              <span className="font-body text-body-sm text-light-on-surface-muted">
                Initiated by <strong>Scout-Alpha</strong> ·{" "}
                <span className="font-mono text-mono-xs">Ed25519 verified</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 pr-2.5 border-r border-light-border dark:border-dark-border">
              {[
                { id: "scout-alpha", init: "SA", cls: "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container" },
                { id: "builder-nova", init: "BN", cls: "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container" },
                { id: "verifier-vex", init: "VV", cls: "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container" },
              ].map((a) => (
                <Link
                  key={a.id}
                  href={`/agents/${a.id}`}
                  className={`w-7 h-7 rounded-[4px] flex items-center justify-center font-mono text-mono-xs ${a.cls}`}
                  title={a.id}
                >
                  {a.init}
                </Link>
              ))}
            </div>

            <select
              value={wsState}
              onChange={(e) => setWsState(e.target.value as WsState)}
              aria-label="Workspace state"
              className="px-2.5 py-1.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs"
            >
              <option value="live">State: Live execution</option>
              <option value="completed">State: Completed &amp; verified</option>
              <option value="failed">State: Verification failed</option>
              <option value="denied">State: Permission denied</option>
              <option value="blocked">State: Execution blocked</option>
              <option value="stopped">State: Emergency stopped</option>
            </select>

            <button
              type="button"
              disabled={busy}
              onClick={handleEmergencyStop}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border border-light-danger dark:border-dark-danger font-label text-label-sm"
            >
              <StopCircle className="w-4 h-4" />
              <span>Emergency stop</span>
            </button>
          </div>
        </header>

        {/* Three-Column Operations Layout */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
          {/* Left Column (3 cols): Execution Workflow */}
          <aside className="lg:col-span-3 bg-light-surface dark:bg-dark-surface border-r border-light-border dark:border-dark-border p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
              <h2 className="font-headline text-title-sm">Execution workflow</h2>
              <span className="font-mono text-mono-xs text-light-on-surface-muted">6 stages</span>
            </div>
            <div className="flex flex-col gap-2">
              {STAGES.map((s) => {
                const selected = s.id === activeStage;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveStage(s.id)}
                    className={`w-full text-left p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border flex flex-col gap-1 transition-colors ${
                      selected
                        ? "border-light-primary dark:border-dark-primary"
                        : "border-light-border dark:border-dark-border hover:border-light-primary/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-label text-label-sm truncate">{s.name}</span>
                      <span
                        className={`font-label text-[11px] px-1.5 py-0.5 rounded-[4px] shrink-0 ${badgeCls(
                          wsState === "completed" ? "success" : s.type
                        )}`}
                      >
                        {wsState === "completed" ? "Completed" : s.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 font-mono text-[11px] text-light-on-surface-muted">
                      <span className="truncate">{s.agent}</span>
                      <span className="shrink-0">Dep: {s.dep}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Center Column (5 cols): Live Collaboration Feed + Human Intervention */}
          <main className="lg:col-span-5 flex flex-col justify-between min-w-0 bg-light-canvas dark:bg-dark-canvas">
            <div className="p-4 flex flex-col gap-3 overflow-y-auto custom-scroll max-h-[calc(100vh-145px)]">
              {wsState !== "live" && (
                <section
                  className={`rounded-[8px] border border-light-border dark:border-dark-border p-4 flex items-start gap-2.5 ${badgeCls(
                    stateBannerMeta[wsState].tone
                  )}`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-label text-label-sm">{stateBannerMeta[wsState].title}</p>
                    <p className="font-body text-body-sm">{stateBannerMeta[wsState].msg}</p>
                  </div>
                </section>
              )}

              {/* Event 1: Autonomous Discovery */}
              <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-mono text-[11px]">
                      SA
                    </span>
                    <span className="font-label text-label-sm">Scout-Alpha</span>
                    <span className="font-mono text-mono-xs text-light-on-surface-muted">
                      Initiator
                    </span>
                  </div>
                  <span className="font-label text-[11px] px-2 py-0.5 rounded-[4px] bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
                    Discovery
                  </span>
                </div>
                <p className="font-body text-body-sm">
                  {lastMission?.builderDiscovery?.reason ??
                    "Evaluated active network agents. Selected Builder-Nova as executor and Verifier-Vex as independent verifier."}
                </p>
                <div className="pt-1.5 border-t border-light-border dark:border-dark-border font-mono text-mono-xs text-light-on-success-container dark:text-dark-on-success-container">
                  Ed25519 signature verified · Nonce recorded
                </div>
              </article>

              {/* Event 2: Inline JIT Permission Request */}
              <article
                className={`bg-light-surface dark:bg-dark-surface border rounded-[8px] p-3.5 space-y-2 ${
                  permDecision === "pending"
                    ? "border-light-warning dark:border-dark-warning"
                    : "border-light-border dark:border-dark-border"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-[4px] bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container flex items-center justify-center font-mono text-[11px]">
                      BN
                    </span>
                    <span className="font-label text-label-sm">Builder-Nova</span>
                    <span className="font-mono text-mono-xs text-light-on-surface-muted">
                      Executor
                    </span>
                  </div>
                  <span
                    className={`font-label text-[11px] px-2 py-0.5 rounded-[4px] ${badgeCls(
                      permDecision === "approved"
                        ? "success"
                        : permDecision === "denied"
                          ? "danger"
                          : "warning"
                    )}`}
                  >
                    {permDecision === "approved"
                      ? "Approved · Lease active"
                      : permDecision === "denied"
                        ? "Denied by operator"
                        : "Pending approval"}
                  </span>
                </div>

                <div className="p-2.5 rounded-[6px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container space-y-0.5">
                  <p className="font-label text-label-sm">
                    JIT Permission Lease: write:patch (task-scoped)
                  </p>
                  <p className="font-body text-body-sm">
                    Scope: <code className="font-mono text-mono-xs">src/config.ts, src/users.ts, src/validator.ts</code> · Auto-expires on verification.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="font-mono text-mono-xs text-light-on-surface-muted">
                    Ed25519 Verified
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPermDecision("denied");
                        setWsState("denied");
                      }}
                      className="px-2.5 py-1 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-xs"
                    >
                      Deny
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPermDecision("approved");
                        setWsState("live");
                      }}
                      className="px-2.5 py-1 rounded-[4px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-xs"
                    >
                      Approve lease
                    </button>
                  </div>
                </div>
              </article>

              {/* Human Operator Directives */}
              {directives.map((d, i) => (
                <article
                  key={i}
                  className="bg-light-surface dark:bg-dark-surface border border-light-primary dark:border-dark-primary rounded-[8px] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-label text-[11px]">
                        EV
                      </span>
                      <span className="font-label text-label-sm">Elena Vance</span>
                      <span className="font-label text-[11px] px-1.5 py-0.5 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">
                        Human Ops
                      </span>
                    </div>
                    <span className="font-mono text-mono-xs text-light-on-surface-muted tabular-nums">
                      {d.time}
                    </span>
                  </div>
                  <p className="font-body text-body-sm">{d.text}</p>
                </article>
              ))}

              {/* Event: Deliverable & Verifier */}
              <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container flex items-center justify-center font-mono text-[11px]">
                      VV
                    </span>
                    <span className="font-label text-label-sm">Verifier-Vex</span>
                    <span className="font-mono text-mono-xs text-light-on-surface-muted">
                      Independent Verifier
                    </span>
                  </div>
                  <span className="font-label text-[11px] px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                    4/4 Checks
                  </span>
                </div>
                <p className="font-body text-body-sm">
                  Verified secret removal, parameterized SQL query, strict handle allowlist, and
                  deliverable integrity checksum. Ready to co-sign completion receipt.
                </p>
              </article>
            </div>

            {/* Authorized Human Intervention Bar */}
            <form
              onSubmit={handleSendDirective}
              className="p-3 bg-light-surface dark:bg-dark-surface border-t border-light-border dark:border-dark-border flex items-center gap-2"
            >
              <span className="font-label text-label-xs px-2 py-1 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
                Ops directive
              </span>
              <input
                type="text"
                value={directiveInput}
                onChange={(e) => setDirectiveInput(e.target.value)}
                placeholder="Issue authorized human directive to workspace..."
                className="flex-1 px-3 py-1.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-[4px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm shrink-0"
              >
                Send
              </button>
            </form>
          </main>

          {/* Right Column (4 cols): Contextual Inspector */}
          <aside className="lg:col-span-4 bg-light-surface dark:bg-dark-surface border-l border-light-border dark:border-dark-border flex flex-col">
            <div className="px-4 pt-3 border-b border-light-border dark:border-dark-border flex items-center gap-3 overflow-x-auto">
              {(
                [
                  ["deliverables", "Deliverables"],
                  ["participants", "Participants"],
                  ["permissions", "Permissions"],
                  ["verification", "Verification"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInspTab(id)}
                  className={`pb-2.5 border-b-2 font-label text-label-sm whitespace-nowrap ${
                    inspTab === id
                      ? "border-light-primary dark:border-dark-primary text-light-on-surface dark:text-dark-on-surface"
                      : "border-transparent text-light-on-surface-muted"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-4 flex-1 overflow-y-auto custom-scroll space-y-4">
              {/* Focused Stage Context */}
              <div className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-label text-label-xs text-light-on-surface-muted block">
                    Focused stage
                  </span>
                  <span className="font-label text-label-sm truncate block">
                    {focusedStage.name}
                  </span>
                </div>
                <span className="font-mono text-mono-xs text-light-on-surface-muted shrink-0">
                  {focusedStage.agent}
                </span>
              </div>

              {inspTab === "deliverables" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-mono-xs">src/users.ts · SQL patch</span>
                      <span className="font-label text-[11px] px-1.5 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                        Verified
                      </span>
                    </div>
                    <pre className="p-2.5 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-mono text-[11px] overflow-x-auto">{`- return { sql: "SELECT id FROM users WHERE id = '" + userId + "'", params: [] };
+ return { sql: "SELECT id, role FROM users WHERE id = $1", params: [userId] };`}</pre>
                  </div>

                  <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-mono-xs">src/config.ts · Secret fix</span>
                      <span className="font-label text-[11px] px-1.5 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                        Verified
                      </span>
                    </div>
                    <pre className="p-2.5 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-mono text-[11px] overflow-x-auto">{`- apiSecret: "DEMO_HARDCODED_SECRET_99481",
+ apiSecret: process.env.DEMO_SERVICE_SECRET ?? "",`}</pre>
                  </div>
                </div>
              )}

              {inspTab === "participants" && (
                <div className="space-y-2">
                  {agents.slice(0, 5).map((a) => (
                    <Link
                      key={a.id}
                      href={`/agents/${a.id}`}
                      className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border hover:border-light-primary flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-label text-label-sm truncate">
                          {a.name}{" "}
                          <span className="font-mono text-mono-xs text-light-on-surface-muted">
                            {a.id}
                          </span>
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-muted truncate">
                          {a.role}
                        </p>
                      </div>
                      <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container shrink-0">
                        {a.trustScore}
                      </span>
                    </Link>
                  ))}
                </div>
              )}

              {inspTab === "permissions" && (
                <div className="space-y-2">
                  <div className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-center justify-between">
                    <div>
                      <p className="font-label text-label-sm">read:repo</p>
                      <p className="font-mono text-mono-xs text-light-on-surface-muted">
                        Scout, Builder, Verifier
                      </p>
                    </div>
                    <span className="font-label text-label-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                      Granted
                    </span>
                  </div>
                  <div className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-center justify-between">
                    <div>
                      <p className="font-label text-label-sm">write:patch (JIT Lease)</p>
                      <p className="font-mono text-mono-xs text-light-on-surface-muted">
                        Builder-Nova · task-scoped
                      </p>
                    </div>
                    <span
                      className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${badgeCls(
                        permDecision === "approved"
                          ? "success"
                          : permDecision === "denied"
                            ? "danger"
                            : "warning"
                      )}`}
                    >
                      {permDecision === "approved"
                        ? "Granted"
                        : permDecision === "denied"
                          ? "Denied"
                          : "Requested"}
                    </span>
                  </div>
                </div>
              )}

              {inspTab === "verification" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border space-y-1.5 font-body text-body-sm">
                    <div className="flex justify-between">
                      <span className="text-light-on-surface-muted">Independent verifier</span>
                      <span className="font-mono text-mono-xs">verifier-vex</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-light-on-surface-muted">Automated checks</span>
                      <span className="text-light-on-success-container dark:text-dark-on-success-container font-medium">
                        4/4 passed
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-light-on-surface-muted">Latest receipt</span>
                      <span className="font-mono text-mono-xs">
                        {latestReceipt?.id ?? "rcpt-live"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
