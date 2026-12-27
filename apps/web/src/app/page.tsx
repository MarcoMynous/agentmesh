"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Plus,
  Power,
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

export default function AgentsPage() {
  const { snapshot, chainVerification, busy, setAgentStatus, registerAgent } = useNetwork();
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [showRegister, setShowRegister] = useState(false);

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
    <div className="space-y-6">
      {/* Top KPI Strip + Quick Actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Registered Agents</p>
          <p className="text-2xl font-mono font-bold mt-1 text-zinc-900 dark:text-white">
            {agents.length}
          </p>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
            Ed25519 identity verified
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Verified Task Receipts</p>
          <p className="text-2xl font-mono font-bold mt-1 text-zinc-900 dark:text-white">
            {receipts.filter((r) => r.verified).length}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Dual-signed work proofs
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">JIT Permission Leases</p>
          <p className="text-2xl font-mono font-bold mt-1 text-amber-600 dark:text-amber-400">
            {leases.length}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Scoped & auto-expiring
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Audit Ledger Chain</p>
          <p className="text-2xl font-mono font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {chainVerification?.valid ? "INTACT" : "CHECK"}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono">
            {snapshot?.auditLog.length ?? 0} SHA-256 blocks
          </p>
        </div>
      </div>

      {/* Main 60/40 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Topology Graph + Quick Launch Bar */}
        <div className="lg:col-span-7 space-y-4">
          <TopologyGraph
            agents={agents}
            receipts={receipts}
            leases={leases}
            selectedAgentId={selectedAgentId}
            onSelectAgent={setSelectedAgentId}
          />

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                Try It Live: Test Autonomous Routing
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Toggle <strong>Builder-Nova</strong>&apos;s Kill Switch off, then run a 3-agent mission —
                Scout will automatically discover and route to <strong>Builder-Rookie</strong>.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/mission"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
              >
                Mission Control <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/attacks"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-elevated text-zinc-800 dark:text-zinc-200 transition-colors"
              >
                Attack Lab
              </Link>
            </div>
          </div>
        </div>

        {/* Right: Agent Profile Directory */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Agent Profiles ({agents.length})
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Capabilities, owner, scopes & per-agent kill switch
              </p>
            </div>
            <button
              onClick={() => setShowRegister(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:opacity-90 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" /> Register Agent
            </button>
          </div>

          <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
            {agents.map((agent) => {
              const isActive = agent.status === "active";
              const isSelected = selectedAgentId === agent.id;
              const barColor =
                agent.trustScore >= 70
                  ? "bg-emerald-500"
                  : agent.trustScore >= 45
                    ? "bg-amber-500"
                    : "bg-red-500";

              return (
                <div
                  key={agent.id}
                  onClick={() => setSelectedAgentId(agent.id)}
                  className={`rounded-xl border p-4 transition-all cursor-pointer bg-white dark:bg-surface ${
                    isSelected
                      ? "border-emerald-500 ring-1 ring-emerald-500/40"
                      : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                          {agent.name}
                        </h3>
                        {agent.isAdversarial && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30">
                            ADVERSARIAL
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {agent.role} · <span className="font-mono">{agent.owner}</span>
                      </p>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setAgentStatus(agent.id, isActive ? "paused" : "active");
                      }}
                      disabled={busy}
                      title={isActive ? "Pause agent (Kill Switch)" : "Resume agent"}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold border transition-colors ${
                        isActive
                          ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20"
                          : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      {isActive ? "KILL" : "RESUME"}
                    </button>
                  </div>

                  {/* Trust Bar */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Trust Score {agent.stakedTrust > 0 ? `(Staked: ${agent.stakedTrust})` : ""}
                      </span>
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
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {agent.capabilities.map((c) => (
                      <span
                        key={c}
                        className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                      >
                        {c}
                      </span>
                    ))}
                    {agent.permissions.map((p) => (
                      <span
                        key={p}
                        className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300"
                      >
                        {p}
                      </span>
                    ))}
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/70 flex items-center justify-between text-[10px] font-mono text-zinc-500">
                    <span className="flex items-center gap-1">
                      <KeyRound className="w-3 h-3" /> ed25519:{agent.keyFingerprint}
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

      {/* Agent Detail Inspector Drawer */}
      {selectedAgent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-obsidian border-l border-zinc-200 dark:border-zinc-800 h-full overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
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

            <p className="text-xs text-zinc-600 dark:text-zinc-300">{selectedAgent.description}</p>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50 dark:bg-surface">
                <span className="text-zinc-500 block">Owner</span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-white">
                  {selectedAgent.owner}
                </span>
              </div>
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50 dark:bg-surface">
                <span className="text-zinc-500 block">Status</span>
                <span className="font-mono font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                  {selectedAgent.status}
                </span>
              </div>
            </div>

            {/* Ed25519 Public Key */}
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" /> Ed25519 Public Key
              </h4>
              <pre className="text-[10px] font-mono p-3 rounded-lg bg-zinc-100 dark:bg-surface border border-zinc-200 dark:border-zinc-800 overflow-x-auto text-zinc-600 dark:text-zinc-400">
                {selectedAgent.publicKeyPem}
              </pre>
            </div>

            {/* Trust History */}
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

            {/* Leases */}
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
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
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
                <CheckCircle2 className="w-3.5 h-3.5" /> Generate Ed25519 Key & Register
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
