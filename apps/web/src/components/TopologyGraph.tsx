"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Power } from "lucide-react";
import type { AgentProfile, TaskReceipt } from "@agentmesh/core";

export type TrustTier = "verified" | "established" | "new" | "restricted";

export function getAgentTier(agent: AgentProfile): TrustTier {
  if (agent.status !== "active" || agent.isAdversarial || agent.trustScore < 50) {
    return "restricted";
  }
  if (agent.trustScore >= 85) return "verified";
  if (agent.trustScore >= 65) return "established";
  return "new";
}

interface TopologyGraphProps {
  agents: AgentProfile[];
  receipts: TaskReceipt[];
  theme: "dark" | "light";
  selectedAgentId: string | null;
  onSelectAgent: (agentId: string) => void;
  onInspectAgent: (agentId: string) => void;
  onToggleKillSwitch: (agent: AgentProfile) => void;
  busy: boolean;
}

// Balanced force-directed-style coordinates for up to 12 agents
const NODE_SLOTS: Array<{ x: number; y: number }> = [
  { x: 380, y: 185 },
  { x: 525, y: 125 },
  { x: 245, y: 120 },
  { x: 255, y: 265 },
  { x: 430, y: 295 },
  { x: 630, y: 235 },
  { x: 140, y: 195 },
  { x: 155, y: 85 },
  { x: 605, y: 75 },
  { x: 715, y: 155 },
  { x: 335, y: 75 },
  { x: 545, y: 315 },
];

export function TopologyGraph({
  agents,
  receipts,
  theme,
  selectedAgentId,
  onSelectAgent,
  onInspectAgent,
  onToggleKillSwitch,
  busy,
}: TopologyGraphProps) {
  const [filter, setFilter] = useState<"all" | TrustTier>("all");

  const isDark = theme === "dark";
  const c = {
    edge: isDark ? "#303238" : "#D5D9E0",
    edgeActive: isDark ? "#818CF8" : "#4F46E5",
    edgeDanger: isDark ? "#F87171" : "#DC2626",
    surface: isDark ? "#1A1C20" : "#FFFFFF",
    text: isDark ? "#F4F4F5" : "#18181B",
    muted: isDark ? "#9CA3AF" : "#64748B",
    verified: isDark ? "#34D399" : "#059669",
    established: isDark ? "#818CF8" : "#4F46E5",
    new: isDark ? "#9CA3AF" : "#64748B",
    restricted: isDark ? "#F87171" : "#DC2626",
  };

  // Position agents sorted by trust score so highest-trust sit centrally
  const positionedNodes = useMemo(() => {
    const sorted = [...agents].sort((a, b) => b.trustScore - a.trustScore);
    return sorted.map((agent, idx) => {
      const slot = NODE_SLOTS[idx % NODE_SLOTS.length];
      const offset = idx >= NODE_SLOTS.length ? (idx - NODE_SLOTS.length + 1) * 18 : 0;
      return {
        agent,
        tier: getAgentTier(agent),
        x: Math.min(770, Math.max(50, slot.x + offset)),
        y: Math.min(340, Math.max(45, slot.y + offset)),
      };
    });
  }, [agents]);

  const effectiveSelectedId =
    selectedAgentId && agents.some((a) => a.id === selectedAgentId)
      ? selectedAgentId
      : positionedNodes[0]?.agent.id ?? null;

  const selectedNode = positionedNodes.find((n) => n.agent.id === effectiveSelectedId) ?? null;

  // Build collaboration edges from real receipts + natural mesh links
  const edges = useMemo(() => {
    const list: Array<{ from: string; to: string; kind: "verified" | "delegation" | "restricted" }> =
      [];
    const seen = new Set<string>();
    const addEdge = (a: string, b: string, kind: "verified" | "delegation" | "restricted") => {
      if (a === b) return;
      const key = [a, b].sort().join("::");
      if (seen.has(key)) return;
      if (!agents.some((x) => x.id === a) || !agents.some((x) => x.id === b)) return;
      seen.add(key);
      list.push({ from: a, to: b, kind });
    };

    for (const r of receipts) {
      addEdge(r.requesterId, r.workerId, "delegation");
      addEdge(r.workerId, r.verifierId, "verified");
    }

    // Connect hub topology cleanly among available agents
    for (let i = 1; i < positionedNodes.length; i++) {
      const prev = positionedNodes[Math.max(0, i - 2)].agent;
      const curr = positionedNodes[i].agent;
      const tier = getAgentTier(curr);
      addEdge(
        prev.id,
        curr.id,
        tier === "restricted" ? "restricted" : i % 2 === 0 ? "verified" : "delegation"
      );
    }
    return list;
  }, [agents, receipts, positionedNodes]);

  const tierBadgeMeta: Record<TrustTier, { label: string; cls: string }> = {
    verified: {
      label: "Verified",
      cls: "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container",
    },
    established: {
      label: "Established",
      cls: "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container",
    },
    new: {
      label: "New",
      cls: "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container",
    },
    restricted: {
      label: "Restricted",
      cls: "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container",
    },
  };

  return (
    <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col overflow-hidden">
      {/* Header with Trust Tier Filter Pills */}
      <header className="px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            Agent collaboration topology
          </h2>
          <div className="flex items-center gap-1" role="group" aria-label="Filter agents by trust tier">
            {(
              [
                ["all", "All"],
                ["verified", "Verified"],
                ["established", "Established"],
                ["new", "New"],
                ["restricted", "Restricted"],
              ] as const
            ).map(([key, label]) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={
                    active
                      ? "px-2 py-0.5 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                      : "px-2 py-0.5 rounded-[4px] text-light-on-surface-muted dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated font-label text-label-sm transition-colors"
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <Link
          href="/mission"
          className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap"
        >
          <span>Run 3-agent task</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </header>

      {/* Interactive SVG Graph Canvas */}
      <div className="relative flex-1 min-h-[380px] bg-light-canvas dark:bg-dark-canvas overflow-hidden">
        {agents.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <p className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
              No agents connected to the mesh yet
            </p>
            <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted mt-1 max-w-sm">
              Click <strong>Try Sample Data</strong> in the top bar to load 10 agents, or register a
              custom agent to populate the topology.
            </p>
          </div>
        ) : (
          <>
            <svg
              viewBox="0 0 820 380"
              className="w-full h-full min-h-[380px] block select-none"
              role="img"
              aria-label="Interactive agent collaboration topology graph"
            >
              <defs>
                <pattern id="stitch-mesh-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                  <circle cx="1" cy="1" r="1" fill={c.edge} opacity="0.55" />
                </pattern>
              </defs>
              <rect width="820" height="380" fill="url(#stitch-mesh-grid)" />

              {/* Edges */}
              {edges.map((edge, idx) => {
                const a = positionedNodes.find((n) => n.agent.id === edge.from);
                const b = positionedNodes.find((n) => n.agent.id === edge.to);
                if (!a || !b) return null;
                const visible = filter === "all" || a.tier === filter || b.tier === filter;
                const isConnected =
                  a.agent.id === effectiveSelectedId || b.agent.id === effectiveSelectedId;
                return (
                  <line
                    key={idx}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={
                      edge.kind === "restricted"
                        ? c.edgeDanger
                        : isConnected
                          ? c.edgeActive
                          : c.edge
                    }
                    strokeWidth={isConnected ? 2 : 1.25}
                    strokeDasharray={edge.kind === "verified" ? undefined : "4 4"}
                    opacity={visible ? (isConnected ? 0.95 : 0.65) : 0.14}
                  />
                );
              })}

              {/* Nodes */}
              {positionedNodes.map(({ agent, tier, x, y }) => {
                const visible = filter === "all" || tier === filter;
                const isSelected = agent.id === effectiveSelectedId;
                const color = c[tier];

                return (
                  <g
                    key={agent.id}
                    onClick={() => onSelectAgent(agent.id)}
                    className="cursor-pointer"
                    opacity={visible ? 1 : 0.2}
                  >
                    {isSelected && (
                      <circle
                        cx={x}
                        cy={y}
                        r={22}
                        fill="none"
                        stroke={color}
                        strokeWidth={1.5}
                        opacity={0.45}
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 15 : 12}
                      fill={c.surface}
                      stroke={color}
                      strokeWidth={isSelected ? 2.5 : 2}
                      strokeDasharray={tier === "new" ? "3 2" : undefined}
                    />
                    <circle cx={x} cy={y} r={4.5} fill={color} />
                    <text
                      x={x}
                      y={y + 27}
                      textAnchor="middle"
                      fill={isSelected ? c.text : c.muted}
                      fontFamily="Inter, sans-serif"
                      fontSize="11"
                      fontWeight={isSelected ? "600" : "500"}
                    >
                      {agent.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Top-left Legend */}
            <div className="absolute top-3 left-3 flex items-center gap-3 px-3 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
              <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                <span className="w-2 h-2 rounded-full bg-light-success dark:bg-dark-success" />
                Verified
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                <span className="w-2 h-2 rounded-full bg-light-established dark:bg-dark-established" />
                Established
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                <span className="w-2 h-2 rounded-full bg-light-neutral-badge dark:bg-dark-neutral-badge" />
                New
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                <span className="w-2 h-2 rounded-full bg-light-danger dark:bg-dark-danger" />
                Restricted
              </span>
            </div>

            {/* Bottom-right Contextual Agent Preview Panel */}
            {selectedNode && (
              <aside
                aria-label="Selected agent preview"
                className="absolute bottom-3 right-3 w-[280px] bg-light-surface dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border rounded-[8px] p-3 flex flex-col gap-2 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                        {selectedNode.agent.name}
                      </span>
                      <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                        {selectedNode.agent.keyFingerprint.slice(0, 8)}
                      </span>
                    </div>
                    <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                      {selectedNode.agent.role}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-[4px] font-label text-label-sm shrink-0 ${
                      tierBadgeMeta[selectedNode.tier].cls
                    }`}
                  >
                    {tierBadgeMeta[selectedNode.tier].label}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1.5 border-y border-light-border dark:border-dark-border">
                  <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Reputation
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {selectedNode.agent.trustScore}/100 · {selectedNode.agent.tasksCompleted} ok
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Capabilities
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {selectedNode.agent.capabilities.map((cap) => (
                      <span
                        key={cap}
                        className="font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface text-light-on-neutral-container dark:text-dark-on-surface-muted"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleKillSwitch(selectedNode.agent)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] font-label text-label-sm border transition-colors ${
                      selectedNode.agent.status === "active"
                        ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border-light-danger/30 dark:border-dark-danger/30"
                        : "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container border-light-success/30 dark:border-dark-success/30"
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    {selectedNode.agent.status === "active" ? "Kill switch" : "Resume"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectAgent(selectedNode.agent.id)}
                    className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                  >
                    Inspect
                  </button>
                </div>
              </aside>
            )}
          </>
        )}
      </div>
    </div>
  );
}
