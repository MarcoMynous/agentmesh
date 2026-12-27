"use client";

import React from "react";
import type { AgentProfile, PermissionLease, TaskReceipt } from "@agentmesh/core";

interface TopologyGraphProps {
  agents: AgentProfile[];
  receipts: TaskReceipt[];
  leases: PermissionLease[];
  selectedAgentId: string | null;
  onSelectAgent: (agentId: string) => void;
}

export function TopologyGraph({
  agents,
  receipts,
  leases,
  selectedAgentId,
  onSelectAgent,
}: TopologyGraphProps) {
  const width = 640;
  const height = 360;
  const cx = width / 2;
  const cy = height / 2;

  // Deterministic clean layout: core 4 agents in a diamond, additional agents around outer ring
  const corePositions: Record<string, { x: number; y: number }> = {
    "scout-alpha": { x: 140, y: 180 },
    "builder-nova": { x: 320, y: 85 },
    "verifier-vex": { x: 500, y: 180 },
    "builder-rookie": { x: 320, y: 280 },
  };

  const extraAgents = agents.filter((a) => !corePositions[a.id]);
  const positions = new Map<string, { x: number; y: number }>();

  agents.forEach((agent) => {
    if (corePositions[agent.id]) {
      positions.set(agent.id, corePositions[agent.id]);
    }
  });

  extraAgents.forEach((agent, idx) => {
    const angle = (idx / Math.max(1, extraAgents.length)) * Math.PI * 2 - Math.PI / 4;
    positions.set(agent.id, {
      x: Math.round(cx + Math.cos(angle) * 235),
      y: Math.round(cy + Math.sin(angle) * 130),
    });
  });

  // Build unique verified collaboration edges from receipts + default discovery lines
  const edges: Array<{ from: string; to: string; verified: boolean; label?: string }> = [
    { from: "scout-alpha", to: "builder-nova", verified: receipts.length > 0, label: "Discovery" },
    { from: "builder-nova", to: "verifier-vex", verified: receipts.length > 0, label: "Verify" },
    { from: "scout-alpha", to: "builder-rookie", verified: false },
  ];

  for (const r of receipts.slice(0, 6)) {
    if (!edges.some((e) => e.from === r.requesterId && e.to === r.workerId)) {
      edges.push({ from: r.requesterId, to: r.workerId, verified: r.verified });
    }
  }

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Live Network Topology
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Click any agent node to inspect its Ed25519 key, trust history, and leases
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Trusted
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-500" /> Paused / Low
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-500" /> Adversarial
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[320px] sm:h-[360px] select-none">
        <defs>
          <radialGradient id="emeraldGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="redGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Edges */}
        {edges.map((edge, idx) => {
          const a = positions.get(edge.from);
          const b = positions.get(edge.to);
          if (!a || !b) return null;
          const midX = (a.x + b.x) / 2;
          const midY = (a.y + b.y) / 2;
          return (
            <g key={idx}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={edge.verified ? "#10B981" : "#52525B"}
                strokeWidth={edge.verified ? 2 : 1.25}
                strokeDasharray={edge.verified ? undefined : "4 4"}
                strokeOpacity={edge.verified ? 0.85 : 0.45}
              />
              {edge.label && (
                <g transform={`translate(${midX}, ${midY})`}>
                  <rect
                    x={-30}
                    y={-10}
                    width={60}
                    height={18}
                    rx={9}
                    className="fill-zinc-100 dark:fill-zinc-900 stroke-zinc-300 dark:stroke-zinc-700"
                    strokeWidth={1}
                  />
                  <text
                    textAnchor="middle"
                    y={3}
                    className="fill-zinc-600 dark:fill-zinc-300 text-[9px] font-mono"
                  >
                    {edge.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Agent Nodes */}
        {agents.map((agent) => {
          const pos = positions.get(agent.id);
          if (!pos) return null;
          const isSelected = selectedAgentId === agent.id;
          const hasLease = leases.some((l) => l.agentId === agent.id && l.status === "active");

          const strokeColor =
            agent.status !== "active"
              ? "#F59E0B"
              : agent.isAdversarial || agent.trustScore < 45
                ? "#EF4444"
                : agent.trustScore >= 70
                  ? "#10B981"
                  : "#38BDF8";

          return (
            <g
              key={agent.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              onClick={() => onSelectAgent(agent.id)}
              className="cursor-pointer group"
            >
              {(agent.trustScore >= 70 || agent.isAdversarial) && (
                <circle
                  r={isSelected ? 48 : 38}
                  fill={agent.isAdversarial ? "url(#redGlow)" : "url(#emeraldGlow)"}
                />
              )}
              <circle
                r={26}
                className="fill-white dark:fill-zinc-950 transition-all"
                stroke={strokeColor}
                strokeWidth={isSelected ? 3 : 2}
              />
              <text
                textAnchor="middle"
                y={4}
                className="fill-zinc-900 dark:fill-white text-[12px] font-mono font-bold"
              >
                {agent.trustScore}
              </text>

              {/* Agent Name Pill */}
              <g transform="translate(0, 38)">
                <rect
                  x={-52}
                  y={-9}
                  width={104}
                  height={19}
                  rx={6}
                  className="fill-zinc-100/95 dark:fill-zinc-900/95 stroke-zinc-300 dark:stroke-zinc-800"
                  strokeWidth={1}
                />
                <text
                  textAnchor="middle"
                  y={4}
                  className="fill-zinc-800 dark:fill-zinc-200 text-[10px] font-medium"
                >
                  {agent.name}
                </text>
              </g>

              {/* Active JIT Lease indicator */}
              {hasLease && (
                <g transform="translate(26, -24)">
                  <rect x={-22} y={-8} width={44} height={15} rx={7} fill="#F59E0B" />
                  <text textAnchor="middle" y={3} fill="#09090B" className="text-[8px] font-mono font-bold">
                    LEASE
                  </text>
                </g>
              )}

              {/* Paused badge */}
              {agent.status !== "active" && (
                <g transform="translate(0, -34)">
                  <rect x={-26} y={-8} width={52} height={15} rx={7} fill="#EF4444" />
                  <text textAnchor="middle" y={3} fill="#FFFFFF" className="text-[8px] font-mono font-bold">
                    {agent.status.toUpperCase()}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
