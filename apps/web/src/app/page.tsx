"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Database,
  KeyRound,
  Plus,
  Power,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import type { AgentProfile, Capability, PermissionScope } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";
import { TopologyGraph } from "@/components/TopologyGraph";

const ALL_CAPABILITIES: Capability[] = [
  "scan-code",
  "fix-bugs",
  "verify-fixes",
  "audit-security",
  "coordinate",
];

const ALL_PERMISSIONS: PermissionScope[] = [
  "read:repo",
  "write:patch",
  "run:checks",
  "discover:agents",
  "sign:receipt",
];

type RoleFilter = "all" | "scouts" | "builders" | "verifiers" | "other";

export default function AgentsPage() {
  const { snapshot, chainVerification, busy, setAgentStatus, registerAgent, loadSampleData } =
    useNetwork();
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [showRegister, setShowRegister] = useState(false);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [query, setQuery] = useState("");

  // Register modal state
  const [name, setName] = useState("");
  const [role, setRole] = useState("Specialist Patch Agent");
  const [owner, setOwner] = useState("org-community");
  const [initialTrust, setInitialTrust] = useState(72);
  const [caps, setCaps] = useState<Capability[]>(["fix-bugs"]);
  const [perms, setPerms] = useState<PermissionScope[]>(["read:repo", "write:patch"]);

  const agents = snapshot?.agents ?? [];
  const receipts = snapshot?.receipts ?? [];
  const leases = snapshot?.leases ?? [];
  const selectedAgent: AgentProfile | null =
    agents.find((a) => a.id === selectedAgentId) ?? null;

  const sortedFilteredAgents = useMemo(() => {
    const sorted = [...agents].sort((a, b) => b.trustScore - a.trustScore);
    return sorted.filter((a) => {
      if (roleFilter === "scouts" && !a.capabilities.includes("scan-code")) return false;
      if (roleFilter === "builders" && !a.capabilities.includes("fix-bugs")) return false;
      if (roleFilter === "verifiers" && !a.capabilities.includes("verify-fixes")) return false;
      if (
        roleFilter === "other" &&
        (a.capabilities.includes("scan-code") ||
          a.capabilities.includes("fix-bugs") ||
          a.capabilities.includes("verify-fixes"))
      ) {
        return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          a.name.toLowerCase().includes(q) ||
          a.role.toLowerCase().includes(q) ||
          a.owner.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [agents, roleFilter, query]);

  const toggleCap = (c: Capability) =>
    setCaps((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  const togglePerm = (p: PermissionScope) =>
    setPerms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await registerAgent({
      name: name.trim(),
      role: role.trim() || "Custom Agent",
      description: `Registered via live AgentMesh console by ${owner}.`,
      owner: owner.trim() || "org-custom",
      capabilities: caps.length ? caps : ["fix-bugs"],
      permissions: perms.length ? perms : ["read:repo"],
      initialTrust,
    });
    if (ok) {
      setName("");
      setShowRegister(false);
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4">
      {/* Empty Onboarding State when 0 agents exist */}
      {agents.length === 0 ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div className="max-w-2xl w-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-8 text-center space-y-6 shadow-xl">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center">
              <Sparkles className="w-7 h-7 text-emerald-500" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
                Welcome to AgentMesh
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-lg mx-auto leading-relaxed">
                Your trust network is currently clean with <strong>0 agents</strong>. Load our
                10-agent multi-org sample workspace to see the rotating orbital trust graph,
                autonomous discovery, and live attack simulations—or register your own agent from
                scratch.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50 dark:bg-zinc-900/60">
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 font-mono">
                  2 SCOUTS · 3 BUILDERS
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Scan code, discover top-trust partners, and apply real security patches.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50 dark:bg-zinc-900/60">
                <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 font-mono">
                  2 VERIFIERS · 2 OPS
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Audit deliverables, co-sign receipts, and enforce Just-in-Time leases.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50 dark:bg-zinc-900/60">
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 font-mono">
                  1 LOW-TRUST CANARY
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Demonstrates how autonomous discovery skips low-trust outer-ring agents.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                onClick={loadSampleData}
                disabled={busy}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_24px_rgba(16,185,129,0.35)] transition-all disabled:opacity-50"
              >
                <Database className="w-4 h-4" />
                {busy ? "Loading 10 Agents..." : "Try Sample Data (10 Agents)"}
              </button>
              <button
                onClick={() => setShowRegister(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-elevated text-zinc-900 dark:text-zinc-100 transition-colors"
              >
                <Plus className="w-4 h-4" /> Register Custom Agent
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Viewport-Fitted 2-Column Command Dashboard */
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column (7/12): Compact KPIs + Full-Height Rotating Orbital Topology */}
          <div className="lg:col-span-7 min-h-0 flex flex-col gap-3">
            <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface px-3.5 py-2.5">
                <p className="text-[11px] text-zinc-500">Agents</p>
                <p className="text-lg font-mono font-bold text-zinc-900 dark:text-white">
                  {agents.length}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface px-3.5 py-2.5">
                <p className="text-[11px] text-zinc-500">Verified Receipts</p>
                <p className="text-lg font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {receipts.filter((r) => r.verified).length}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface px-3.5 py-2.5">
                <p className="text-[11px] text-zinc-500">JIT Leases</p>
                <p className="text-lg font-mono font-bold text-amber-600 dark:text-amber-400">
                  {leases.length}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface px-3.5 py-2.5">
                <p className="text-[11px] text-zinc-500">Audit Chain</p>
                <p className="text-lg font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {chainVerification?.valid ? "INTACT" : "CHECK"}
                </p>
              </div>
            </div>

            <TopologyGraph
              agents={agents}
              leases={leases}
              selectedAgentId={selectedAgentId}
              onSelectAgent={setSelectedAgentId}
            />

            <div className="shrink-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                <strong className="text-zinc-900 dark:text-white">Try live routing:</strong> Pause{" "}
                <span className="font-mono">Builder-Nova</span>, then run a 3-agent audit.
              </p>
              <div className="flex items-center gap-2">
                <Link
                  href="/mission"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  Mission Control <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/attacks"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-elevated"
                >
                  Attack Lab
                </Link>
              </div>
            </div>
          </div>

          {/* Right Column (5/12): Contained Scrollable Agent Roster Box */}
          <div className="lg:col-span-5 min-h-[420px] lg:min-h-0 flex flex-col rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface overflow-hidden">
            {/* Roster Header & Role Filters */}
            <div className="shrink-0 p-3.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Agent Roster ({sortedFilteredAgents.length}/{agents.length})
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    Ranked by verified trust · scroll inside box
                  </p>
                </div>
                <button
                  onClick={() => setShowRegister(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter by name, role, or org..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    ["all", "All"],
                    ["scouts", "Scouts"],
                    ["builders", "Builders"],
                    ["verifiers", "Verifiers"],
                    ["other", "Ops"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setRoleFilter(id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      roleFilter === id
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                        : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Internally Scrollable Agent Cards */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-3 space-y-2.5">
              {sortedFilteredAgents.map((agent, idx) => {
                const isActive = agent.status === "active";
                const isSelected = selectedAgentId === agent.id;
                const barColor =
                  agent.trustScore >= 85
                    ? "bg-emerald-500"
                    : agent.trustScore >= 65
                      ? "bg-sky-400"
                      : agent.trustScore >= 45
                        ? "bg-amber-500"
                        : "bg-red-500";

                return (
                  <div
                    key={agent.id}
                    onClick={() => setSelectedAgentId(agent.id)}
                    className={`rounded-xl border p-3.5 transition-all cursor-pointer bg-zinc-50/70 dark:bg-zinc-900/50 ${
                      isSelected
                        ? "border-emerald-500 ring-1 ring-emerald-500/40"
                        : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            #{idx + 1}
                          </span>
                          <h3 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-white truncate">
                            {agent.name}
                          </h3>
                          {agent.isAdversarial && (
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-red-500/15 text-red-500 border border-red-500/30">
                              ROGUE
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                          {agent.role} · <span className="font-mono">{agent.owner}</span>
                        </p>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setAgentStatus(agent.id, isActive ? "paused" : "active");
                        }}
                        disabled={busy}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-mono font-semibold border shrink-0 transition-colors ${
                          isActive
                            ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20"
                            : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {isActive ? "KILL" : "ON"}
                      </button>
                    </div>

                    {/* Trust Bar */}
                    <div className="mt-2.5">
                      <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                        <span className="text-zinc-500">Trust Score</span>
                        <span className="font-bold text-zinc-900 dark:text-white">
                          {agent.trustScore} / 100
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                          style={{ width: `${agent.trustScore}%` }}
                        />
                      </div>
                    </div>

                    {/* Capabilities & Scopes */}
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {agent.capabilities.map((c) => (
                        <span
                          key={c}
                          className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                        >
                          {c}
                        </span>
                      ))}
                      {agent.permissions.map((p) => (
                        <span
                          key={p}
                          className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300"
                        >
                          {p}
                        </span>
                      ))}
                    </div>

                    <div className="mt-2 pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between text-[10px] font-mono text-zinc-500">
                      <span className="flex items-center gap-1">
                        <KeyRound className="w-3 h-3" /> {agent.keyFingerprint}
                      </span>
                      <span>
                        {agent.tasksCompleted} ok · {agent.tasksFailed} fail
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Agent Detail Inspector Overlay Drawer */}
      {selectedAgent && (
        <div
          onClick={() => setSelectedAgentId(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-obsidian border-l border-zinc-200 dark:border-zinc-800 h-full overflow-y-auto custom-scroll p-6 space-y-5"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase text-emerald-500 font-semibold">
                  Agent Identity &amp; Profile
                </span>
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                  {selectedAgent.name}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {selectedAgent.role} · ID: <span className="font-mono">{selectedAgent.id}</span>
                </p>
              </div>
              <button
                onClick={() => setSelectedAgentId(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {selectedAgent.description}
            </p>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 bg-zinc-50 dark:bg-surface">
                <span className="text-[10px] text-zinc-500 block">Trust</span>
                <span className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400">
                  {selectedAgent.trustScore}
                </span>
              </div>
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 bg-zinc-50 dark:bg-surface">
                <span className="text-[10px] text-zinc-500 block">Owner</span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-white truncate block">
                  {selectedAgent.owner}
                </span>
              </div>
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 bg-zinc-50 dark:bg-surface">
                <span className="text-[10px] text-zinc-500 block">Status</span>
                <span className="font-mono font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                  {selectedAgent.status}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" /> Ed25519 Public Key
              </h4>
              <pre className="text-[10px] font-mono p-3 rounded-lg bg-zinc-100 dark:bg-surface border border-zinc-200 dark:border-zinc-800 overflow-x-auto text-zinc-600 dark:text-zinc-400">
                {selectedAgent.publicKeyPem}
              </pre>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-500" /> Reputation History
              </h4>
              <div className="space-y-1.5">
                {[...selectedAgent.trustHistory].reverse().map((h, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 text-xs flex items-start justify-between gap-2 bg-zinc-50 dark:bg-surface"
                  >
                    <span className="text-zinc-700 dark:text-zinc-300">{h.reason}</span>
                    <span
                      className={`font-mono font-bold shrink-0 ${
                        h.delta > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : h.delta < 0
                            ? "text-red-600 dark:text-red-400"
                            : "text-zinc-500"
                      }`}
                    >
                      {h.delta > 0 ? `+${h.delta}` : h.delta} ({h.score})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-white">
                Permission Leases
              </h4>
              {leases.filter((l) => l.agentId === selectedAgent.id).length === 0 ? (
                <p className="text-xs text-zinc-500">No JIT leases issued for this agent yet.</p>
              ) : (
                leases
                  .filter((l) => l.agentId === selectedAgent.id)
                  .map((l) => (
                    <div
                      key={l.id}
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 text-xs bg-zinc-50 dark:bg-surface"
                    >
                      <div className="flex items-center justify-between font-mono">
                        <span className="font-semibold">{l.id}</span>
                        <span className="uppercase text-[10px] text-amber-600 dark:text-amber-400">
                          {l.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-1">
                        Scopes: {l.scopes.join(", ")} · Task: {l.taskId}
                      </p>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Register Custom Agent Modal */}
      {showRegister && (
        <div
          onClick={() => setShowRegister(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRegister}
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-obsidian p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                Register New Synthetic Agent
              </h3>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Agent Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Builder-Turbo"
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-surface px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Owner Org</label>
                  <input
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-surface px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Starting Trust ({initialTrust})</label>
                  <input
                    type="range"
                    min={20}
                    max={95}
                    value={initialTrust}
                    onChange={(e) => setInitialTrust(Number(e.target.value))}
                    className="w-full mt-2 accent-emerald-500"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Role</label>
                <input
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-surface px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block font-medium mb-1.5">Capabilities</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_CAPABILITIES.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => toggleCap(c)}
                      className={`px-2 py-1 rounded-md font-mono text-[11px] border ${
                        caps.includes(c)
                          ? "bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300"
                          : "border-zinc-300 dark:border-zinc-700 text-zinc-500"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1.5">Allowed Permission Scopes</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_PERMISSIONS.map((p) => (
                    <button
                      type="button"
                      key={p}
                      onClick={() => togglePerm(p)}
                      className={`px-2 py-1 rounded-md font-mono text-[11px] border ${
                        perms.includes(p)
                          ? "bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300"
                          : "border-zinc-300 dark:border-zinc-700 text-zinc-500"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="px-3.5 py-2 rounded-lg text-xs border border-zinc-300 dark:border-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Generate Ed25519 Key &amp; Register
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
