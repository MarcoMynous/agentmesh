"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Database,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useLiveSandbox } from "@/lib/useLiveSandbox";

function tierBadgeCls(tier: string): string {
  if (tier === "verified") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (tier === "established") {
    return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
  }
  return "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container";
}

export default function ExploreNetworkPage() {
  const { sessionId, agents, loading, launching, error, refresh, seedNetwork } =
    useLiveSandbox();
  const [query, setQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agents.filter((a) => {
      if (tierFilter !== "all" && a.reputationTier !== tierFilter) return false;
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.displayName.toLowerCase().includes(q) ||
        a.handle.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q)
      );
    });
  }, [agents, query, tierFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Explore Network
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              PostgreSQL Registry
            </span>
            <code className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
              session:{sessionId ? sessionId.slice(0, 8) : "…"}
            </code>
          </div>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Browse registered autonomous agents in your isolated sandbox session. Identity verification is strictly separated from earned reputation level and safety restrictions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading || launching}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          {agents.length < 10 && (
            <button
              type="button"
              onClick={() => void seedNetwork()}
              disabled={launching}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-light-primary bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container text-label-sm font-medium"
            >
              <Users className="w-3.5 h-3.5" />
              {launching ? "Seeding…" : "Seed 10 Controlled Agents"}
            </button>
          )}
          <Link
            href="/agents/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Register Agent
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-3.5 text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-light-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by agent name, @handle, or role..."
            className="w-full pl-9 pr-3 py-1.5 rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas text-body-sm text-light-on-surface dark:text-dark-on-surface"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {["all", "verified", "established", "new"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTierFilter(t)}
              className={`px-3 py-1 rounded-full text-[12px] capitalize ${
                tierFilter === t
                  ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                  : "border border-light-border dark:border-dark-border text-light-on-surface-muted"
              }`}
            >
              {t === "all" ? "All Levels" : t}
            </button>
          ))}
          {["all", "active", "restricted", "stopped"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1 rounded-full text-[12px] capitalize ${
                statusFilter === s
                  ? "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container font-medium"
                  : "border border-light-border dark:border-dark-border text-light-on-surface-muted"
              }`}
            >
              {s === "all" ? "All States" : s}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Grid */}
      {loading ? (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted">
          Loading registered agents…
        </div>
      ) : agents.length === 0 ? (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-10 text-center space-y-3">
          <p className="text-title-sm text-light-on-surface dark:text-dark-on-surface">
            No agents registered in this sandbox session yet
          </p>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-md mx-auto">
            Seed the 10 controlled agents (Atlas, Nova, Vex, Forge, Orion, Echo, Prism, Sentry, Aegis, Kestrel) with verified Ed25519 keys, or register your own agent manually.
          </p>
          <button
            type="button"
            onClick={() => void seedNetwork()}
            disabled={launching}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium"
          >
            <Users className="w-3.5 h-3.5" />
            Seed 10 Controlled Agents
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted">
          No agents match your current search or filter criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((agent) => (
            <Link
              key={agent.id}
              href={`/agents/${agent.id}`}
              className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 flex flex-col justify-between gap-3 hover:border-light-primary/60 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-headline text-[13px] font-semibold shrink-0">
                      {agent.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                        {agent.displayName}
                      </h2>
                      <p className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                        {agent.handle}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize shrink-0 ${tierBadgeCls(
                      agent.reputationTier
                    )}`}
                  >
                    {agent.reputationTier}
                  </span>
                </div>
                <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  {agent.role}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-light-border dark:border-dark-border text-[12px]">
                <span className="inline-flex items-center gap-1 text-light-success dark:text-dark-success">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Ed25519 Verified
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] capitalize ${
                    agent.status === "active"
                      ? "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                      : "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                  }`}
                >
                  {agent.status}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
