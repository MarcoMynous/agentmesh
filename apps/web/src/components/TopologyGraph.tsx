"use client";

import React, { useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { AgentProfile, PermissionLease } from "@agentmesh/core";

interface TopologyGraphProps {
  agents: AgentProfile[];
  leases: PermissionLease[];
  selectedAgentId: string | null;
  onSelectAgent: (agentId: string) => void;
}

export function TopologyGraph({
  agents,
  leases,
  selectedAgentId,
  onSelectAgent,
}: TopologyGraphProps) {
  const [manualPause, setManualPause] = useState(false);
  const [hovered, setHovered] = useState(false);

  const width = 640;
  const height = 420;
  const cx = 320;
  const cy = 210;

  // Sort agents by trust score descending so rank #1, #2, #3 are obvious immediately
  const rankedAgents = useMemo(
    () => [...agents].sort((a, b) => b.trustScore - a.trustScore),
    [agents]
  );
  const rankMap = useMemo(() => {
    const map = new Map<string, number>();
    rankedAgents.forEach((a, i) => map.set(a.id, i + 1));
    return map;
  }, [rankedAgents]);

  // Bucket agents into 3 concentric trust-tier orbits
  const innerRing = rankedAgents.filter((a) => a.trustScore >= 85 && a.status === "active");
  const midRing = rankedAgents.filter(
    (a) => a.trustScore >= 65 && a.trustScore < 85 && a.status === "active"
  );
  const outerRing = rankedAgents.filter((a) => a.trustScore < 65 || a.status !== "active");

  const avgTrust =
    agents.length > 0
      ? Math.round(agents.reduce((sum, a) => sum + a.trustScore, 0) / agents.length)
      : 0;

  const isPaused = manualPause || hovered;

  function renderRingNodes(
    list: AgentProfile[],
    radius: number,
    orbitClass: string,
    counterClass: string
  ) {
    return (
      <g className={orbitClass}>
        {list.map((agent, idx) => {
          const angle = (idx / Math.max(1, list.length)) * Math.PI * 2 - Math.PI / 2;
          const x = Math.round(cx + Math.cos(angle) * radius);
          const y = Math.round(cy + Math.sin(angle) * radius);
          const rank = rankMap.get(agent.id) ?? idx + 1;
          const isSelected = selectedAgentId === agent.id;
          const hasLease = leases.some((l) => l.agentId === agent.id && l.status === "active");

          const strokeColor =
            agent.status !== "active"
              ? "#F59E0B"
              : agent.isAdversarial || agent.trustScore < 50
                ? "#EF4444"
                : agent.trustScore >= 85
                  ? "#10B981"
                  : agent.trustScore >= 65
                    ? "#38BDF8"
                    : "#F59E0B";

          const nodeR = agent.trustScore >= 85 ? 22 : agent.trustScore >= 65 ? 19 : 17;

          return (
            <g key={agent.id}>
              {/* Subtle radial tether to Trust Core */}
              <line
                x1={cx}
                y1={cy}
                x2={x}
                y2={y}
                stroke={strokeColor}
                strokeWidth={isSelected ? 1.8 : 0.9}
                strokeOpacity={isSelected ? 0.75 : 0.22}
                strokeDasharray={agent.trustScore >= 85 ? undefined : "3 3"}
              />
              <g
                transform={`translate(${x}, ${y})`}
                onClick={() => onSelectAgent(agent.id)}
                className="cursor-pointer"
              >
                {/* Counter-rotating wrapper keeps scores & labels upright while orbiting */}
                <g className={counterClass}>
                  {agent.trustScore >= 85 && (
                    <circle r={nodeR + 12} fill="url(#emeraldGlow)" />
                  )}
                  {(agent.isAdversarial || agent.trustScore < 50) && (
                    <circle r={nodeR + 10} fill="url(#redGlow)" />
                  )}
                  <circle
                    r={nodeR}
                    className="fill-white dark:fill-zinc-950 transition-all"
                    stroke={strokeColor}
                    strokeWidth={isSelected ? 3 : 2}
                  />
                  <text
                    textAnchor="middle"
                    y={4}
                    className="fill-zinc-900 dark:fill-white text-[11px] font-mono font-bold"
                  >
                    {agent.trustScore}
                  </text>

                  {/* Rank pill (#1, #2, #3...) */}
                  <g transform={`translate(${nodeR - 3}, ${-nodeR + 3})`}>
                    <rect
                      x={-11}
                      y={-7}
                      width={22}
                      height={14}
                      rx={7}
                      fill={rank <= 3 ? "#10B981" : "#3F3F46"}
                    />
                    <text
                      textAnchor="middle"
                      y={3}
                      fill={rank <= 3 ? "#09090B" : "#F4F4F5"}
                      className="text-[8px] font-mono font-bold"
                    >
                      #{rank}
                    </text>
                  </g>

                  {/* Name pill */}
                  <g transform={`translate(0, ${nodeR + 13})`}>
                    <rect
                      x={-48}
                      y={-8}
                      width={96}
                      height={16}
                      rx={5}
                      className="fill-zinc-100/95 dark:fill-zinc-900/95 stroke-zinc-300 dark:stroke-zinc-800"
                      strokeWidth={1}
                    />
                    <text
                      textAnchor="middle"
                      y={3}
                      className="fill-zinc-800 dark:fill-zinc-200 text-[9px] font-medium"
                    >
                      {agent.name}
                    </text>
                  </g>

                  {/* Active JIT Lease indicator */}
                  {hasLease && (
                    <g transform={`translate(${-nodeR - 6}, ${-nodeR + 2})`}>
                      <rect x={-18} y={-7} width={36} height={13} rx={6} fill="#F59E0B" />
                      <text
                        textAnchor="middle"
                        y={2.5}
                        fill="#09090B"
                        className="text-[7px] font-mono font-bold"
                      >
                        LEASE
                      </text>
                    </g>
                  )}

                  {/* Paused badge */}
                  {agent.status !== "active" && (
                    <g transform={`translate(0, ${-nodeR - 11})`}>
                      <rect x={-22} y={-7} width={44} height={13} rx={6} fill="#EF4444" />
                      <text
                        textAnchor="middle"
                        y={2.5}
                        fill="#FFFFFF"
                        className="text-[7px] font-mono font-bold"
                      >
                        {agent.status.toUpperCase()}
                      </text>
                    </g>
                  )}
                </g>
              </g>
            </g>
          );
        })}
      </g>
    );
  }

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`flex-1 min-h-0 flex flex-col rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface overflow-hidden ${
        isPaused ? "orbit-paused" : ""
      }`}
    >
      <div className="shrink-0 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Orbital Trust Topology
          </h2>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Higher-trust agents orbit closer to the core · hover to pause &amp; click any node
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2.5 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> 85+ Elite
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-400" /> 65–84
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> &lt;65 / Paused
            </span>
          </div>
          <button
            onClick={() => setManualPause((p) => !p)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-mono border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {manualPause ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            {manualPause ? "Resume" : "Pause"}
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-full max-h-[420px] select-none"
        >
          <defs>
            <radialGradient id="emeraldGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="redGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#EF4444" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Concentric Orbital Rings */}
          <circle
            cx={cx}
            cy={cy}
            r={82}
            fill="none"
            stroke="#10B981"
            strokeOpacity={0.28}
            strokeWidth={1.25}
            strokeDasharray="4 4"
          />
          <circle
            cx={cx}
            cy={cy}
            r={136}
            fill="none"
            stroke="#38BDF8"
            strokeOpacity={0.22}
            strokeWidth={1}
            strokeDasharray="4 6"
          />
          <circle
            cx={cx}
            cy={cy}
            r={186}
            fill="none"
            stroke="#F59E0B"
            strokeOpacity={0.2}
            strokeWidth={1}
            strokeDasharray="3 6"
          />

          {/* Orbiting Trust Tiers */}
          {renderRingNodes(outerRing, 186, "orbit-outer", "orbit-outer-counter")}
          {renderRingNodes(midRing, 136, "orbit-mid", "orbit-mid-counter")}
          {renderRingNodes(innerRing, 82, "orbit-inner", "orbit-inner-counter")}

          {/* Center Trust Core */}
          <g transform={`translate(${cx}, ${cy})`}>
            <circle r={34} fill="url(#emeraldGlow)" />
            <circle
              r={26}
              className="fill-zinc-950 dark:fill-obsidian stroke-emerald-500/70"
              strokeWidth={1.5}
            />
            <text
              textAnchor="middle"
              y={-2}
              className="fill-emerald-400 text-[12px] font-mono font-bold"
            >
              {avgTrust}
            </text>
            <text
              textAnchor="middle"
              y={10}
              className="fill-zinc-400 text-[7px] font-mono uppercase"
            >
              AVG TRUST
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}
