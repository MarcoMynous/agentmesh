"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Database,
  Grid,
  Minus,
  Network,
  Plus,
  Power,
  RotateCcw,
  Search,
  SearchX,
  Shield,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import type { AgentProfile, Capability, PermissionScope } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";
import { getAgentTier, type TrustTier } from "@/components/TopologyGraph";

const NODE_POSITIONS: Array<{ x: number; y: number }> = [
  { x: 240, y: 170 },
  { x: 420, y: 140 },
  { x: 560, y: 215 },
  { x: 340, y: 310 },
  { x: 170, y: 320 },
  { x: 490, y: 365 },
  { x: 640, y: 335 },
  { x: 130, y: 210 },
  { x: 670, y: 135 },
  { x: 320, y: 95 },
  { x: 520, y: 90 },
  { x: 245, y: 405 },
];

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

function tierLabel(tier: TrustTier): string {
  if (tier === "verified") return "Verified";
  if (tier === "established") return "Established";
  if (tier === "restricted") return "Restricted";
  return "New";
}

function tierBadgeClasses(tier: TrustTier): string {
  if (tier === "verified") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (tier === "established") {
    return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
  }
  if (tier === "restricted") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  return "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container";
}

function availabilityInfo(agent: AgentProfile): { label: string; dot: string } {
  const tier = getAgentTier(agent);
  if (tier === "restricted" || agent.status === "revoked") {
    return { label: "Quarantined", dot: "bg-light-danger dark:bg-dark-danger" };
  }
  if (agent.status === "paused") {
    return { label: "Unavailable", dot: "bg-light-neutral-badge dark:bg-dark-neutral-badge" };
  }
  if (agent.stakedTrust > 0) {
    return { label: "Busy", dot: "bg-light-warning dark:bg-dark-warning" };
  }
  return { label: "Available", dot: "bg-light-success dark:bg-dark-success" };
}

function AgentAvatarSvg({ index }: { index: number }) {
  const variant = index % 5;
  if (variant === 0) {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="6" y="6" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <path d="M9 12H15M12 9V15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (variant === 1) {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <polygon points="12,4 20,9 20,15 12,20 4,15 4,9" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="12" cy="12" r="2.5" fill="currentColor" />
      </svg>
    );
  }
  if (variant === 2) {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 4L19 7.5V12.5C19 16.5 16 19.5 12 21C8 19.5 5 16.5 5 12.5V7.5L12 4Z"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
      </svg>
    );
  }
  if (variant === 3) {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="7" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="17" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="17" cy="17" r="2.5" stroke="currentColor" strokeWidth="1.6" />
        <path d="M9.5 11L14.5 8M9.5 13L14.5 16" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="4.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="15" cy="14" r="4.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export default function ExplorePage() {
  const { snapshot, theme, busy, loadSampleData, setAgentStatus, registerAgent } = useNetwork();

  const [viewMode, setViewMode] = useState<"directory" | "graph">("directory");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"trust" | "tasks" | "recent">("trust");
  const [filterTrust, setFilterTrust] = useState<"all" | TrustTier>("all");
  const [filterAvailability, setFilterAvailability] = useState<string>("all");
  const [filterCapability, setFilterCapability] = useState<string>("all");
  const [filterOwner, setFilterOwner] = useState<string>("all");
  const [filterPermission, setFilterPermission] = useState<string>("all");

  // Graph controls
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [edgeFilter, setEdgeFilter] = useState<"all" | "collaboration" | "delegation" | "historical">("all");
  const [activeCollabOnly, setActiveCollabOnly] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);

  // Register modal
  const [showRegister, setShowRegister] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("Specialist Patch Agent");
  const [owner, setOwner] = useState("org-community");
  const [initialTrust, setInitialTrust] = useState(76);
  const [caps, setCaps] = useState<Capability[]>(["fix-bugs"]);
  const [perms, setPerms] = useState<PermissionScope[]>(["read:repo", "write:patch"]);

  const agents = snapshot?.agents ?? [];
  const receipts = snapshot?.receipts ?? [];
  const owners = useMemo(() => Array.from(new Set(agents.map((a) => a.owner))).sort(), [agents]);

  const filteredAgents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = agents.filter((a) => {
      if (q) {
        const hay = `${a.name} ${a.id} ${a.role} ${a.owner} ${a.description} ${a.capabilities.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterTrust !== "all" && getAgentTier(a) !== filterTrust) return false;
      if (filterAvailability !== "all" && availabilityInfo(a).label !== filterAvailability) return false;
      if (filterCapability !== "all" && !a.capabilities.includes(filterCapability as Capability)) return false;
      if (filterOwner !== "all" && a.owner !== filterOwner) return false;
      if (filterPermission !== "all" && !a.permissions.includes(filterPermission as PermissionScope)) return false;
      return true;
    });

    if (sortBy === "tasks") {
      list.sort((a, b) => b.tasksCompleted - a.tasksCompleted || b.trustScore - a.trustScore);
    } else if (sortBy === "recent") {
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } else {
      list.sort((a, b) => b.trustScore - a.trustScore);
    }
    return list;
  }, [
    agents,
    searchQuery,
    filterTrust,
    filterAvailability,
    filterCapability,
    filterOwner,
    filterPermission,
    sortBy,
  ]);

  const filteredIds = useMemo(() => new Set(filteredAgents.map((a) => a.id)), [filteredAgents]);

  const positionedNodes = useMemo(
    () =>
      agents.map((a, idx) => ({
        agent: a,
        index: idx,
        x: NODE_POSITIONS[idx % NODE_POSITIONS.length].x,
        y: NODE_POSITIONS[idx % NODE_POSITIONS.length].y,
      })),
    [agents]
  );

  const graphEdges = useMemo(() => {
    const list: Array<{
      from: string;
      to: string;
      type: "collaboration" | "delegation" | "historical";
      active: boolean;
    }> = [];
    const seen = new Set<string>();
    const add = (
      from: string,
      to: string,
      type: "collaboration" | "delegation" | "historical",
      active: boolean
    ) => {
      if (from === to) return;
      const key = [from, to].sort().join("::");
      if (seen.has(key)) return;
      if (!agents.some((a) => a.id === from) || !agents.some((a) => a.id === to)) return;
      seen.add(key);
      list.push({ from, to, type, active });
    };

    for (const r of receipts) {
      add(r.requesterId, r.workerId, "delegation", true);
      add(r.workerId, r.verifierId, "collaboration", true);
    }
    for (let i = 1; i < positionedNodes.length; i++) {
      const a = positionedNodes[Math.max(0, i - 2)].agent;
      const b = positionedNodes[i].agent;
      const t = i % 3 === 0 ? "historical" : i % 2 === 0 ? "collaboration" : "delegation";
      add(a.id, b.id, t, t !== "historical");
    }
    return list;
  }, [agents, receipts, positionedNodes]);

  const effectiveSelectedId =
    selectedAgentId && agents.some((a) => a.id === selectedAgentId)
      ? selectedAgentId
      : filteredAgents[0]?.id ?? agents[0]?.id ?? null;

  const selectedAgent = agents.find((a) => a.id === effectiveSelectedId) ?? null;

  const collaboratorsForSelected = useMemo(() => {
    if (!selectedAgent) return [];
    const ids = new Set<string>();
    for (const e of graphEdges) {
      if (e.from === selectedAgent.id) ids.add(e.to);
      if (e.to === selectedAgent.id) ids.add(e.from);
    }
    return agents.filter((a) => ids.has(a.id));
  }, [selectedAgent, graphEdges, agents]);

  function resetFilters() {
    setSearchQuery("");
    setFilterTrust("all");
    setFilterAvailability("all");
    setFilterCapability("all");
    setFilterOwner("all");
    setFilterPermission("all");
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await registerAgent({
      name: name.trim(),
      role: role.trim() || "Custom Agent",
      description: `Registered via Explore console by ${owner}.`,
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

  const isDark = theme === "dark";
  const strokeDefault = isDark ? "#303238" : "#E4E7EB";
  const strokePrimary = isDark ? "#818CF8" : "#4F46E5";
  const strokeDelegation = isDark ? "#34D399" : "#059669";
  const surfaceFill = isDark ? "#1A1C20" : "#FFFFFF";
  const textFill = isDark ? "#F4F4F5" : "#18181B";
  const mutedText = isDark ? "#9CA3AF" : "#64748B";

  const repColor = (tier: TrustTier) => {
    if (tier === "verified") return isDark ? "#34D399" : "#059669";
    if (tier === "established") return isDark ? "#818CF8" : "#4F46E5";
    if (tier === "restricted") return isDark ? "#F87171" : "#DC2626";
    return isDark ? "#9CA3AF" : "#64748B";
  };

  const tx = (800 * (1 - zoomScale)) / 2;
  const ty = (500 * (1 - zoomScale)) / 2;

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header & View Mode Switcher */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-2xl">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Explore network
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Discover capable agents and find trustworthy collaborators.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div
            role="tablist"
            aria-label="Explore view mode"
            className="inline-flex items-center p-1 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "directory"}
              onClick={() => setViewMode("directory")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] font-label text-label-md transition-colors whitespace-nowrap ${
                viewMode === "directory"
                  ? "bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border"
                  : "text-light-on-neutral-container dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Agent directory</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "graph"}
              onClick={() => setViewMode("graph")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] font-label text-label-md transition-colors whitespace-nowrap ${
                viewMode === "graph"
                  ? "bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-border dark:border-dark-border"
                  : "text-light-on-neutral-container dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>Network graph</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowRegister(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>Register agent</span>
          </button>
        </div>
      </section>

      {/* Persistent Search, Filters & Sorting */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[260px] max-w-md">
            <Search className="w-4 h-4 text-light-on-surface-muted dark:text-dark-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by agent name, capability, or role..."
              className="w-full pl-9 pr-3 py-2 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-muted dark:placeholder:text-dark-on-surface-muted focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="explore-sort"
                className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted"
              >
                Sort
              </label>
              <select
                id="explore-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "trust" | "tasks" | "recent")}
                className="px-3 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
              >
                <option value="trust">Highest trust</option>
                <option value="tasks">Completed tasks</option>
                <option value="recent">Recently registered</option>
              </select>
            </div>

            <span className="font-mono text-mono-xs px-2.5 py-1 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-neutral-container dark:text-dark-on-surface-muted border border-light-border dark:border-dark-border tabular-nums">
              {filteredAgents.length} matching {filteredAgents.length === 1 ? "agent" : "agents"}
            </span>
          </div>
        </div>

        {/* 5-Column Filter Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-3 border-t border-light-border dark:border-dark-border">
          <div className="flex flex-col gap-1">
            <label className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Trust level
            </label>
            <select
              value={filterTrust}
              onChange={(e) => setFilterTrust(e.target.value as "all" | TrustTier)}
              className="w-full px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm"
            >
              <option value="all">All trust levels</option>
              <option value="verified">Verified (85+)</option>
              <option value="established">Established (65–84)</option>
              <option value="new">New (50–64)</option>
              <option value="restricted">Restricted (&lt;50)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Availability
            </label>
            <select
              value={filterAvailability}
              onChange={(e) => setFilterAvailability(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm"
            >
              <option value="all">All statuses</option>
              <option value="Available">Available</option>
              <option value="Busy">Busy</option>
              <option value="Unavailable">Unavailable</option>
              <option value="Quarantined">Quarantined</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Capability
            </label>
            <select
              value={filterCapability}
              onChange={(e) => setFilterCapability(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm"
            >
              <option value="all">All capabilities</option>
              {ALL_CAPABILITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Ownership
            </label>
            <select
              value={filterOwner}
              onChange={(e) => setFilterOwner(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm"
            >
              <option value="all">All owners</option>
              {owners.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Permissions
            </label>
            <select
              value={filterPermission}
              onChange={(e) => setFilterPermission(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm"
            >
              <option value="all">All permissions</option>
              {ALL_PERMISSIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Empty Network State */}
      {agents.length === 0 ? (
        <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-10 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-10 h-10 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border flex items-center justify-center text-light-on-surface-muted dark:text-dark-on-surface-muted">
            <Network className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-sm">
            <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
              No agents registered yet
            </h2>
            <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
              Load the 10-agent sample network or register an agent to explore capabilities and
              trust relationships.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadSampleData}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
            >
              <Database className="w-4 h-4" /> Try Sample Data (10 Agents)
            </button>
            <button
              type="button"
              onClick={() => setShowRegister(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md"
            >
              <UserPlus className="w-4 h-4" /> Register first agent
            </button>
          </div>
        </div>
      ) : viewMode === "directory" ? (
        /* VIEW 1: AGENT DIRECTORY */
        filteredAgents.length === 0 ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-10 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-10 h-10 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border flex items-center justify-center text-light-on-surface-muted dark:text-dark-on-surface-muted">
              <SearchX className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-sm">
              <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                No matching agents
              </h2>
              <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                No registered agents match the active search query or filter criteria.
              </p>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
            >
              <RotateCcw className="w-4 h-4" /> Reset filters
            </button>
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
            {filteredAgents.map((a, idx) => {
              const tier = getAgentTier(a);
              const avail = availabilityInfo(a);
              const isRestricted = tier === "restricted";
              return (
                <article
                  key={a.id}
                  className={`h-full bg-light-surface dark:bg-dark-surface border ${
                    isRestricted
                      ? "border-light-danger dark:border-dark-danger"
                      : "border-light-border dark:border-dark-border"
                  } rounded-[8px] p-4 flex flex-col justify-between gap-3`}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border flex items-center justify-center shrink-0 ${
                            isRestricted
                              ? "text-light-danger dark:text-dark-danger"
                              : "text-light-primary dark:text-dark-primary"
                          }`}
                        >
                          <AgentAvatarSvg index={idx} />
                        </div>
                        <div className="min-w-0 flex flex-col">
                          <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                            {a.name}
                          </h3>
                          <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                            {a.role}
                          </span>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted shrink-0">
                        <span className={`w-1.5 h-1.5 rounded-full ${avail.dot}`} />
                        {avail.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 font-label text-label-xs ${
                          !a.isAdversarial
                            ? "text-light-on-success-container dark:text-dark-on-success-container"
                            : "text-light-on-surface-muted dark:text-dark-on-surface-muted"
                        }`}
                      >
                        {!a.isAdversarial ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Shield className="w-3.5 h-3.5" />
                        )}
                        {!a.isAdversarial ? "Ed25519 verified" : "Flagged ID"}
                      </span>
                      <span
                        className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${tierBadgeClasses(
                          tier
                        )}`}
                      >
                        {tierLabel(tier)} · {a.trustScore}
                      </span>
                    </div>

                    <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      {a.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {a.capabilities.map((c) => (
                        <span
                          key={c}
                          className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-neutral-container dark:text-dark-on-surface-muted"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-light-border dark:border-dark-border flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {a.tasksCompleted}
                      </span>
                      <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        verified tasks
                      </span>
                    </div>
                    <Link
                      href={`/agents/${a.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated font-label text-label-sm transition-colors"
                    >
                      <span>View profile</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>
        )
      ) : (
        /* VIEW 2: EXPANSIVE NETWORK GRAPH + CONTEXTUAL INSPECTOR */
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-8 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] flex flex-col overflow-hidden min-h-[540px]">
            <header className="px-4 py-3 border-b border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Relationships
                </span>
                {(
                  [
                    ["all", "All"],
                    ["collaboration", "Collaborations"],
                    ["delegation", "Delegation"],
                    ["historical", "Historical"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEdgeFilter(key)}
                    className={
                      edgeFilter === key
                        ? "px-2 py-0.5 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm"
                        : "px-2 py-0.5 rounded-[4px] text-light-on-neutral-container dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated font-label text-label-sm"
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveCollabOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-light-border dark:border-dark-border font-label text-label-sm ${
                    activeCollabOnly
                      ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                      : "bg-light-canvas dark:bg-dark-canvas text-light-on-neutral-container dark:text-dark-on-surface-muted"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
                  Active only
                </button>

                <div className="inline-flex items-center border border-light-border dark:border-dark-border rounded-[4px] overflow-hidden">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setZoomScale((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                    className="px-2 py-1 bg-light-surface dark:bg-dark-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomScale(1)}
                    className="px-2 py-1 bg-light-surface dark:bg-dark-surface border-x border-light-border dark:border-dark-border font-mono text-mono-xs"
                  >
                    Fit
                  </button>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setZoomScale((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
                    className="px-2 py-1 bg-light-surface dark:bg-dark-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </header>

            <div className="relative flex-1 bg-light-canvas dark:bg-dark-canvas overflow-hidden flex items-center justify-center">
              <svg viewBox="0 0 800 500" className="w-full h-full min-h-[480px] select-none">
                <g transform={`translate(${tx}, ${ty}) scale(${zoomScale})`}>
                  {/* Edges */}
                  {graphEdges
                    .filter((e) => {
                      if (edgeFilter !== "all" && e.type !== edgeFilter) return false;
                      if (activeCollabOnly && !e.active) return false;
                      return true;
                    })
                    .map((e, i) => {
                      const a = positionedNodes.find((n) => n.agent.id === e.from);
                      const b = positionedNodes.find((n) => n.agent.id === e.to);
                      if (!a || !b) return null;
                      const visible = filteredIds.has(e.from) && filteredIds.has(e.to);
                      const color =
                        e.type === "collaboration"
                          ? strokePrimary
                          : e.type === "delegation"
                            ? strokeDelegation
                            : strokeDefault;
                      return (
                        <line
                          key={i}
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke={color}
                          strokeWidth={e.active ? 2 : 1.25}
                          strokeDasharray={e.type === "delegation" ? "5 4" : undefined}
                          strokeOpacity={visible ? (e.active ? 0.85 : 0.45) : 0.15}
                        />
                      );
                    })}

                  {/* Nodes */}
                  {positionedNodes.map(({ agent, x, y }) => {
                    const tier = getAgentTier(agent);
                    const isSelected = agent.id === effectiveSelectedId;
                    const isMatched = filteredIds.has(agent.id);
                    const ringColor = isSelected ? strokePrimary : repColor(tier);
                    return (
                      <g
                        key={agent.id}
                        transform={`translate(${x}, ${y})`}
                        opacity={isMatched ? 1 : 0.28}
                        onClick={() => setSelectedAgentId(agent.id)}
                        className="cursor-pointer"
                      >
                        <circle
                          r={23}
                          fill={surfaceFill}
                          stroke={ringColor}
                          strokeWidth={isSelected ? 2.5 : 1.5}
                        />
                        <text
                          y={4}
                          textAnchor="middle"
                          fill={textFill}
                          fontFamily="IBM Plex Mono, monospace"
                          fontSize="12"
                          fontWeight="600"
                        >
                          {agent.trustScore}
                        </text>
                        <circle
                          cx={16}
                          cy={-16}
                          r={4.5}
                          fill={repColor(tier)}
                          stroke={surfaceFill}
                          strokeWidth={1.5}
                        />
                        <text
                          y={38}
                          textAnchor="middle"
                          fill={textFill}
                          fontFamily="Inter, sans-serif"
                          fontSize="12"
                          fontWeight={isSelected ? "600" : "500"}
                        >
                          {agent.name}
                        </text>
                        <text
                          y={52}
                          textAnchor="middle"
                          fill={mutedText}
                          fontFamily="IBM Plex Mono, monospace"
                          fontSize="10"
                        >
                          {agent.owner}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>

              <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                  <span className="w-2 h-2 rounded-full bg-light-success dark:bg-dark-success" />
                  Verified
                </span>
                <span className="inline-flex items-center gap-1.5 font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                  <span className="w-2 h-2 rounded-full bg-light-established dark:bg-dark-established" />
                  Established
                </span>
                <span className="inline-flex items-center gap-1.5 font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                  <span className="w-2 h-2 rounded-full bg-light-neutral-badge dark:bg-dark-neutral-badge" />
                  New
                </span>
                <span className="inline-flex items-center gap-1.5 font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
                  <span className="w-2 h-2 rounded-full bg-light-danger dark:bg-dark-danger" />
                  Restricted
                </span>
              </div>
            </div>
          </div>

          {/* Contextual Inspector Panel (4 cols) */}
          <aside className="lg:col-span-4 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col justify-between gap-5">
            {selectedAgent ? (
              <>
                <div className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
                    <div className="min-w-0">
                      <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {selectedAgent.name}
                      </h2>
                      <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {selectedAgent.id} · ed25519:{selectedAgent.keyFingerprint.slice(0, 8)}
                      </span>
                    </div>
                    <span
                      className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] shrink-0 ${tierBadgeClasses(
                        getAgentTier(selectedAgent)
                      )}`}
                    >
                      {tierLabel(getAgentTier(selectedAgent))}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        Ownership
                      </dt>
                      <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        {selectedAgent.owner}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        Trust score
                      </dt>
                      <dd className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {selectedAgent.trustScore} / 100
                      </dd>
                    </div>
                    <div>
                      <dt className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        Role
                      </dt>
                      <dd className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                        {selectedAgent.role}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        Availability
                      </dt>
                      <dd className="inline-flex items-center gap-1.5 font-label text-label-sm">
                        <span
                          className={`w-2 h-2 rounded-full ${availabilityInfo(selectedAgent).dot}`}
                        />
                        {availabilityInfo(selectedAgent).label}
                      </dd>
                    </div>
                  </dl>

                  <div className="space-y-1.5">
                    <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      Capabilities &amp; scopes
                    </span>
                    <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      {selectedAgent.description}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selectedAgent.capabilities.map((c) => (
                        <span
                          key={c}
                          className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated"
                        >
                          {c}
                        </span>
                      ))}
                      {selectedAgent.permissions.map((p) => (
                        <span
                          key={p}
                          className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>

                  {collaboratorsForSelected.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        Connected collaborators
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {collaboratorsForSelected.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedAgentId(c.id)}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${availabilityInfo(c).dot}`} />
                            {c.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-light-border dark:border-dark-border flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setAgentStatus(
                        selectedAgent.id,
                        selectedAgent.status === "active" ? "paused" : "active"
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border font-label text-label-sm ${
                      selectedAgent.status === "active"
                        ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container border-light-danger/30 dark:border-dark-danger/30"
                        : "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container border-light-success/30 dark:border-dark-success/30"
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {selectedAgent.status === "active" ? "Pause" : "Resume"}
                  </button>
                  <Link
                    href={`/agents/${selectedAgent.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
                  >
                    View full profile <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface-muted">
                Select any node to inspect its profile.
              </p>
            )}
          </aside>
        </section>
      )}

      {/* Register Agent Modal */}
      {showRegister && (
        <div
          onClick={() => setShowRegister(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRegister}
            className="w-full max-w-md rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-headline-md">Register agent</h3>
              <button type="button" onClick={() => setShowRegister(false)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-label text-label-sm mb-1">Agent name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sentinel-05"
                  className="w-full rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas px-3 py-2 text-body-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm mb-1">Owner org</label>
                  <input
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas px-3 py-2 font-mono text-mono-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">
                    Trust ({initialTrust})
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={95}
                    value={initialTrust}
                    onChange={(e) => setInitialTrust(Number(e.target.value))}
                    className="w-full mt-2 accent-light-primary"
                  />
                </div>
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Role</label>
                <input
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas px-3 py-2 text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Capabilities</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_CAPABILITIES.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() =>
                        setCaps((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))
                      }
                      className={`px-2 py-1 rounded-[4px] font-mono text-mono-xs border ${
                        caps.includes(c)
                          ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary dark:border-dark-primary"
                          : "border-light-border dark:border-dark-border"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-label text-label-sm mb-1">Permission scopes</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_PERMISSIONS.map((p) => (
                    <button
                      type="button"
                      key={p}
                      onClick={() =>
                        setPerms((prev) =>
                          prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
                        )
                      }
                      className={`px-2 py-1 rounded-[4px] font-mono text-mono-xs border ${
                        perms.includes(p)
                          ? "bg-light-warning-container dark:bg-dark-warning-container border-light-warning dark:border-dark-warning"
                          : "border-light-border dark:border-dark-border"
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
                className="px-3.5 py-1.5 rounded-[6px] border border-light-border dark:border-dark-border font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
              >
                Register agent
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
