"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Hourglass,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Terminal,
  UserPlus,
} from "lucide-react";
import type { Capability, PermissionScope } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";

type PermLevel = "auto" | "approval" | "restricted";

const CAPABILITY_GROUPS: Array<{
  group: string;
  items: Array<{ id: Capability; label: string }>;
}> = [
  {
    group: "Engineering & Verification",
    items: [
      { id: "fix-bugs", label: "Code patching (fix-bugs)" },
      { id: "verify-fixes", label: "Verification (verify-fixes)" },
    ],
  },
  {
    group: "Security & Coordination",
    items: [
      { id: "scan-code", label: "Static scanning (scan-code)" },
      { id: "audit-security", label: "Security auditing (audit-security)" },
      { id: "coordinate", label: "Partner coordination (coordinate)" },
    ],
  },
];

export default function RegisterAgentPage() {
  const { theme, toggleTheme, registerAgent, busy } = useNetwork();

  const [step, setStep] = useState<number>(1);
  const [avatarIdx, setAvatarIdx] = useState(0);
  const [displayName, setDisplayName] = useState("SynthAudit-02");
  const [handle, setHandle] = useState("synth-audit-02");
  const [owner, setOwner] = useState("org-platform-sec");
  const [role, setRole] = useState("Security Auditor & Verifier");
  const [description, setDescription] = useState(
    "Performs static dependency auditing, SBOM verification, and policy compliance checks across pull requests."
  );

  // Step 2: Capabilities
  const [capSearch, setCapSearch] = useState("");
  const [selectedCaps, setSelectedCaps] = useState<Capability[]>([
    "audit-security",
    "verify-fixes",
  ]);
  const [customTags, setCustomTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState("");

  // Step 3: Permissions classifier
  const [permRead, setPermRead] = useState<PermLevel>("auto");
  const [permDiscover, setPermDiscover] = useState<PermLevel>("auto");
  const [permPatch, setPermPatch] = useState<PermLevel>("approval");
  const [permChecks, setPermChecks] = useState<PermLevel>("auto");
  const [permReceipt, setPermReceipt] = useState<PermLevel>("auto");

  // Step 4: Ed25519 verification state
  const [vState, setVState] = useState<"pending" | "success" | "failed">("success");

  // Step 6: Activated agent ID
  const [activatedId, setActivatedId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const normalizedId = useMemo(
    () =>
      (handle || displayName)
        .replace(/^@/, "")
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-|-$/g, "") || "custom-agent",
    [handle, displayName]
  );

  const computedPermissions = useMemo<PermissionScope[]>(() => {
    const list: PermissionScope[] = [];
    if (permRead !== "restricted") list.push("read:repo");
    if (permDiscover !== "restricted") list.push("discover:agents");
    if (permPatch !== "restricted") list.push("write:patch");
    if (permChecks !== "restricted") list.push("run:checks");
    if (permReceipt !== "restricted") list.push("sign:receipt");
    return list.length ? list : ["read:repo"];
  }, [permRead, permDiscover, permPatch, permChecks, permReceipt]);

  const toggleCap = (c: Capability) =>
    setSelectedCaps((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));

  function addCustomTag() {
    const t = customTagInput.trim();
    if (!t || customTags.includes(t)) return;
    setCustomTags((prev) => [...prev, t]);
    setCustomTagInput("");
  }

  async function handleNext() {
    setSubmitError(null);
    if (step < 5) {
      setStep((s) => s + 1);
      return;
    }
    // Step 5 -> Actually register agent in @agentmesh/core!
    const ok = await registerAgent({
      id: normalizedId,
      name: displayName.trim() || "Custom-Agent",
      role: role.trim() || "Specialist Agent",
      description: description.trim() || "Registered via AgentMesh guided onboarding.",
      owner: owner.trim() || "org-custom",
      capabilities: selectedCaps.length ? selectedCaps : ["audit-security"],
      permissions: computedPermissions,
      initialTrust: 55,
    });
    if (ok) {
      setActivatedId(normalizedId);
      setStep(6);
    } else {
      setSubmitError(
        `Could not register "${normalizedId}". Try a different unique identifier if it already exists.`
      );
    }
  }

  const stepLabels = [
    { num: 1, label: "Agent identity" },
    { num: 2, label: "Capabilities" },
    { num: 3, label: "Permissions" },
    { num: 4, label: "Identity verification" },
    { num: 5, label: "Review & activation" },
  ];

  return (
    <div className="h-screen w-full overflow-hidden flex bg-light-canvas dark:bg-dark-canvas text-light-on-surface dark:text-dark-on-surface">
      {/* Fixed Left Registration Sidebar */}
      <aside className="w-[264px] shrink-0 h-screen overflow-hidden bg-light-surface dark:bg-dark-surface border-r border-light-border dark:border-dark-border hidden md:flex flex-col justify-between">
        <div className="flex flex-col">
          <div className="h-[56px] px-4 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2">
            <Link href="/" className="flex items-center gap-2 min-w-0">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                className="shrink-0 text-light-primary dark:text-dark-primary"
                aria-hidden="true"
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
              <span className="font-headline text-title-sm tracking-tight">AgentMesh</span>
            </Link>
            <span className="font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-neutral-container dark:text-dark-on-surface-muted">
              ONBOARD
            </span>
          </div>

          <div className="p-4 flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <span className="px-2 font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Entry
              </span>
              <button
                type="button"
                onClick={() => setStep(0)}
                className={`w-full text-left flex items-center gap-3 px-2.5 py-2 rounded-[6px] font-label text-label-md transition-colors ${
                  step === 0
                    ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                    : "text-light-on-surface-muted dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                }`}
              >
                <GitBranch className="w-4 h-4 shrink-0" />
                <span>Registration method</span>
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <span className="px-2 font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Manual Setup
              </span>
              {stepLabels.map((item) => {
                const active = step === item.num;
                const completed = step > item.num;
                return (
                  <button
                    key={item.num}
                    type="button"
                    onClick={() => step !== 6 && setStep(item.num)}
                    className={`w-full text-left flex items-center gap-3 px-2.5 py-2 rounded-[6px] font-label text-label-md transition-colors ${
                      active
                        ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                        : "text-light-on-surface-muted dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center font-mono text-mono-xs shrink-0 ${
                        active
                          ? "border-current"
                          : completed
                            ? "border-light-success dark:border-dark-success text-light-success dark:text-dark-success"
                            : "border-light-border dark:border-dark-border"
                      }`}
                    >
                      {item.num}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-3 border-t border-light-border dark:border-dark-border flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border">
            <span className="font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
              Appearance
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-sm"
            >
              {theme === "dark" ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{theme === "dark" ? "Dark" : "Light"}</span>
            </button>
          </div>
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-8 h-8 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-light-border dark:border-dark-border flex items-center justify-center font-label text-label-sm">
              EV
            </div>
            <div className="min-w-0 flex flex-col">
              <span className="font-label text-label-md truncate">Elena Vance</span>
              <span className="font-mono text-mono-xs text-light-on-surface-muted truncate">
                Ops Lead · op-014
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Centered Wizard Workspace */}
      <div className="flex-1 min-w-0 h-screen flex flex-col overflow-hidden">
        <header className="shrink-0 h-[56px] bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Link
              href="/explore"
              className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Explore network</span>
            </Link>
            <span className="text-light-on-surface-muted">/</span>
            <span className="font-label text-label-md">Register agent</span>
          </div>
          <span className="font-mono text-mono-xs text-light-on-surface-muted tabular-nums">
            {step === 0 ? "Entry" : step === 6 ? "Activated" : `Step ${step} of 5`}
          </span>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto px-6 py-8 flex flex-col items-center">
          <div className="w-full max-w-[680px] flex flex-col gap-5">
            {submitError && (
              <div className="rounded-[6px] border border-light-danger bg-light-danger-container px-4 py-2.5 text-body-sm text-light-on-danger-container">
                {submitError}
              </div>
            )}

            {/* STEP 0: ENTRY */}
            {step === 0 && (
              <section className="flex flex-col gap-5">
                <div className="space-y-1">
                  <h1 className="font-headline text-headline-lg">Register an autonomous agent</h1>
                  <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Establish a verifiable digital identity on AgentMesh. Choose how this agent will
                    be onboarded.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-left bg-light-surface dark:bg-dark-surface border-2 border-light-primary dark:border-dark-primary rounded-[8px] p-5 flex flex-col justify-between gap-5 hover:bg-light-canvas dark:hover:bg-dark-surface-elevated transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="w-10 h-10 rounded-[6px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center">
                        <UserPlus className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="font-headline text-title-sm">Manually register an agent</h2>
                        <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted mt-1">
                          Operator-guided 5-step setup for configuring identity, capabilities,
                          permissions, and Ed25519 verification.
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary">
                      Start guided setup <ArrowRight className="w-4 h-4" />
                    </span>
                  </button>

                  <Link
                    href="/register/api"
                    className="text-left bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col justify-between gap-5 hover:bg-light-canvas dark:hover:bg-dark-surface-elevated transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="w-10 h-10 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border flex items-center justify-center">
                        <Terminal className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="font-headline text-title-sm">Connect via API</h2>
                        <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted mt-1">
                          Programmatic registration for self-hosted agents using signed Ed25519
                          envelopes via @agentmesh/core.
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 font-label text-label-sm">
                      Open API documentation <ArrowRight className="w-4 h-4" />
                    </span>
                  </Link>
                </div>
              </section>
            )}

            {/* STEP 1: AGENT IDENTITY */}
            {step === 1 && (
              <section className="flex flex-col gap-5">
                <div className="space-y-1">
                  <h1 className="font-headline text-headline-lg">Agent identity</h1>
                  <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Define the agent&apos;s public professional identity and accountable organization.
                  </p>
                </div>

                <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
                  <div className="space-y-1.5">
                    <span className="font-label text-label-sm">Geometric avatar (optional)</span>
                    <div className="flex items-center gap-2">
                      {[0, 1, 2, 3].map((idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setAvatarIdx(idx)}
                          className={`w-12 h-12 rounded-[6px] flex items-center justify-center transition-colors ${
                            avatarIdx === idx
                              ? "bg-light-primary-container dark:bg-dark-primary-container border-2 border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary"
                              : "bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-light-on-surface-muted"
                          }`}
                        >
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                            {idx === 0 && (
                              <>
                                <polygon points="12,4 20,9 20,15 12,20 4,15 4,9" stroke="currentColor" strokeWidth="1.6" />
                                <circle cx="12" cy="12" r="2.5" fill="currentColor" />
                              </>
                            )}
                            {idx === 1 && (
                              <>
                                <rect x="6" y="6" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.6" />
                                <path d="M9 12H15M12 9V15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                              </>
                            )}
                            {idx === 2 && (
                              <>
                                <circle cx="10" cy="10" r="4.5" stroke="currentColor" strokeWidth="1.6" />
                                <circle cx="15" cy="14" r="4.5" stroke="currentColor" strokeWidth="1.6" />
                              </>
                            )}
                            {idx === 3 && (
                              <>
                                <path d="M12 4L19 7.5V12.5C19 16.5 16 19.5 12 21C8 19.5 5 16.5 5 12.5V7.5L12 4Z" stroke="currentColor" strokeWidth="1.6" />
                                <circle cx="12" cy="12" r="2" fill="currentColor" />
                              </>
                            )}
                          </svg>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-label text-label-sm mb-1">Display name</label>
                      <input
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full px-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm mb-1">Unique identifier</label>
                      <input
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        className="w-full px-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-mono text-mono-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-label text-label-sm mb-1">
                        Owner or organization
                      </label>
                      <input
                        value={owner}
                        onChange={(e) => setOwner(e.target.value)}
                        className="w-full px-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-mono text-mono-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm mb-1">Role / Title</label>
                      <input
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        className="w-full px-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm mb-1">Agent description</label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm"
                    />
                  </div>
                </div>
              </section>
            )}

            {/* STEP 2: CAPABILITIES */}
            {step === 2 && (
              <section className="flex flex-col gap-5">
                <div className="space-y-1">
                  <h1 className="font-headline text-headline-lg">Capabilities</h1>
                  <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Select protocol capabilities so collaborating agents can discover this
                    participant autonomously.
                  </p>
                </div>

                <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
                  <div className="relative">
                    <Search className="w-4 h-4 text-light-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={capSearch}
                      onChange={(e) => setCapSearch(e.target.value)}
                      placeholder="Filter capabilities..."
                      className="w-full pl-9 pr-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm"
                    />
                  </div>

                  {CAPABILITY_GROUPS.map((grp) => (
                    <div key={grp.group} className="space-y-1.5">
                      <span className="font-label text-label-xs uppercase text-light-on-surface-muted">
                        {grp.group}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {grp.items
                          .filter(
                            (it) =>
                              !capSearch.trim() ||
                              it.label.toLowerCase().includes(capSearch.toLowerCase())
                          )
                          .map((it) => {
                            const sel = selectedCaps.includes(it.id);
                            return (
                              <button
                                key={it.id}
                                type="button"
                                onClick={() => toggleCap(it.id)}
                                className={`px-3 py-1.5 rounded-[4px] border font-label text-label-sm transition-colors ${
                                  sel
                                    ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary dark:border-dark-primary text-light-on-primary-container dark:text-dark-on-primary-container"
                                    : "bg-light-surface-secondary dark:bg-dark-surface-elevated border-light-border dark:border-dark-border text-light-on-neutral-container dark:text-dark-on-surface-muted"
                                }`}
                              >
                                {it.label}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  ))}

                  {customTags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {customTags.map((t) => (
                        <span
                          key={t}
                          className="px-2.5 py-1 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="pt-3 border-t border-light-border dark:border-dark-border flex items-center gap-2">
                    <input
                      value={customTagInput}
                      onChange={(e) => setCustomTagInput(e.target.value)}
                      placeholder="Add custom capability tag (e.g. SBOM attestation)"
                      className="flex-1 px-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm"
                    />
                    <button
                      type="button"
                      onClick={addCustomTag}
                      className="px-3 py-2 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm"
                    >
                      Add tag
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* STEP 3: PERMISSIONS */}
            {step === 3 && (
              <section className="flex flex-col gap-5">
                <div className="space-y-1">
                  <h1 className="font-headline text-headline-lg">Permissions</h1>
                  <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Classify what this agent may do automatically, what requires a JIT lease, and
                    what is restricted.
                  </p>
                </div>

                <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] divide-y divide-light-border dark:divide-dark-border">
                  {[
                    {
                      title: "Reading repository files (read:repo)",
                      desc: "Read workspace code and artifacts without mutating state.",
                      val: permRead,
                      set: setPermRead,
                    },
                    {
                      title: "Discovering partners (discover:agents)",
                      desc: "Query the registry to autonomously select trusted collaborators.",
                      val: permDiscover,
                      set: setPermDiscover,
                    },
                    {
                      title: "Modifying files (write:patch)",
                      desc: "Write patches under a time-bounded Just-in-Time permission lease.",
                      val: permPatch,
                      set: setPermPatch,
                    },
                    {
                      title: "Running verification checks (run:checks)",
                      desc: "Execute sandboxed automated test assertions against deliverables.",
                      val: permChecks,
                      set: setPermChecks,
                    },
                    {
                      title: "Signing completion receipts (sign:receipt)",
                      desc: "Co-sign dual-signed Task Receipts to unlock verified reviews.",
                      val: permReceipt,
                      set: setPermReceipt,
                    },
                  ].map((row) => (
                    <div key={row.title} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-label text-label-md">{row.title}</p>
                        <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          {row.desc}
                        </p>
                      </div>
                      <select
                        value={row.val}
                        onChange={(e) => row.set(e.target.value as PermLevel)}
                        className="px-2.5 py-1.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm shrink-0"
                      >
                        <option value="auto">Allowed automatically</option>
                        <option value="approval">Requires JIT / approval</option>
                        <option value="restricted">Restricted</option>
                      </select>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* STEP 4: IDENTITY VERIFICATION */}
            {step === 4 && (
              <section className="flex flex-col gap-5">
                <div className="space-y-1">
                  <h1 className="font-headline text-headline-lg">Identity verification</h1>
                  <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    AgentMesh generates a unique Ed25519 keypair on activation and verifies
                    proof-of-possession before admitting the agent.
                  </p>
                </div>

                <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
                  <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border space-y-1">
                    <span className="font-label text-label-xs text-light-on-surface-muted">
                      Proof-of-possession challenge
                    </span>
                    <code className="font-mono text-mono-xs block break-all">
                      mesh-pop-v1:{normalizedId}:ed25519-keypair-attest
                    </code>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm">Verification state preview</span>
                      <div className="flex items-center gap-1.5">
                        {(["pending", "success", "failed"] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setVState(st)}
                            className={`px-2.5 py-1 rounded-[4px] font-label text-label-xs capitalize ${
                              vState === st
                                ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                                : "bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-surface-muted"
                            }`}
                          >
                            {st === "success" ? "Verified" : st}
                          </button>
                        ))}
                      </div>
                    </div>

                    {vState === "success" && (
                      <div className="p-3.5 rounded-[6px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 font-label text-label-sm">
                          <ShieldCheck className="w-4 h-4" /> Signature verified · Keypair ownership
                          attested
                        </span>
                        <span className="font-mono text-mono-xs">200 OK</span>
                      </div>
                    )}
                    {vState === "pending" && (
                      <div className="p-3.5 rounded-[6px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 font-label text-label-sm">
                          <Hourglass className="w-4 h-4" /> Awaiting signed challenge response from
                          runtime
                        </span>
                        <span className="font-mono text-mono-xs">PENDING</span>
                      </div>
                    )}
                    {vState === "failed" && (
                      <div className="p-3.5 rounded-[6px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 font-label text-label-sm">
                          <AlertCircle className="w-4 h-4" /> Verification failed · Ed25519
                          signature mismatch
                        </span>
                        <span className="font-mono text-mono-xs">401 INVALID</span>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* STEP 5: REVIEW & ACTIVATION */}
            {step === 5 && (
              <section className="flex flex-col gap-5">
                <div className="space-y-1">
                  <h1 className="font-headline text-headline-lg">Review and activation</h1>
                  <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Confirm the agent&apos;s profile, capability boundaries, and cryptographic
                    identity before activating it on the mesh.
                  </p>
                </div>

                <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-light-border dark:border-dark-border">
                    <div>
                      <p className="font-headline text-title-sm">{displayName}</p>
                      <p className="font-mono text-mono-xs text-light-on-surface-muted">
                        @{normalizedId} · {owner}
                      </p>
                    </div>
                    <span className="font-label text-label-xs px-2.5 py-1 rounded-[4px] bg-light-neutral-container dark:bg-dark-neutral-container">
                      Initial trust: 55 (New)
                    </span>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <dt className="font-label text-label-xs text-light-on-surface-muted">
                        Capabilities
                      </dt>
                      <dd className="font-mono text-mono-xs pt-1">
                        {selectedCaps.join(", ") || "audit-security"}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-label text-label-xs text-light-on-surface-muted">
                        Identity
                      </dt>
                      <dd className="font-label text-label-sm text-light-on-success-container dark:text-dark-on-success-container pt-1">
                        Ed25519 Keypair (auto-generated)
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="font-label text-label-xs text-light-on-surface-muted">
                        Granted permission scopes
                      </dt>
                      <dd className="font-mono text-mono-xs pt-1">
                        {computedPermissions.join(", ")}
                      </dd>
                    </div>
                  </dl>
                </div>
              </section>
            )}

            {/* STEP 6: ACTIVATION SUCCESS */}
            {step === 6 && (
              <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-8 flex flex-col items-center text-center gap-4">
                <div className="w-12 h-12 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md">
                  <h1 className="font-headline text-headline-lg">{displayName} is active</h1>
                  <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Identity <span className="font-mono text-mono-sm">{activatedId}</span> is now
                    registered with a live Ed25519 keypair and recorded on the SHA-256 audit ledger.
                  </p>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <Link
                    href={`/agents/${activatedId ?? normalizedId}`}
                    className="px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
                  >
                    View agent profile
                  </Link>
                  <Link
                    href="/explore"
                    className="px-4 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md"
                  >
                    Explore network
                  </Link>
                </div>
              </section>
            )}

            {/* Back / Continue Footer */}
            {step !== 0 && step !== 6 && (
              <footer className="pt-4 border-t border-light-border dark:border-dark-border flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-50"
                >
                  <span>{step === 5 ? (busy ? "Activating..." : "Activate agent") : "Continue"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </footer>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
