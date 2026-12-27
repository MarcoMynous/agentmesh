"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Database,
  FlaskConical,
  KeyRound,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { AuditCategory, AuditEntry } from "@agentmesh/core";
import { useNetwork } from "@/components/NetworkProvider";

type ActivityView = "feed" | "ledger";
type Severity = "info" | "success" | "warning" | "incident";

interface NormalizedEvent {
  id: string;
  block: number;
  timestamp: string;
  timeShort: string;
  dateLabel: string;
  category: string;
  rawCategory: AuditCategory;
  severity: Severity;
  outcome: string;
  title: string;
  actor: string;
  did: string;
  contextLabel: string;
  summary: string;
  action: string;
  reason: string;
  evidence: string;
  prevHash: string;
  currHash: string;
  verifyStatus: "Valid" | "Unverified" | "Tampered";
}

function mapCategoryLabel(cat: AuditCategory): string {
  switch (cat) {
    case "registration":
      return "Identity";
    case "discovery":
      return "Discovery";
    case "teamwork":
      return "Collaboration";
    case "lease":
      return "Permissions";
    case "trust":
      return "Reputation";
    case "attack":
      return "Security";
    case "human_control":
      return "Human control";
    default:
      return "Verification";
  }
}

function mapSeverityAndOutcome(entry: AuditEntry): { severity: Severity; outcome: string } {
  const act = entry.action.toLowerCase();
  if (entry.category === "attack" || act.includes("block") || act.includes("slash") || act.includes("reject")) {
    return { severity: "incident", outcome: act.includes("recover") ? "Recovered" : "Blocked" };
  }
  if (entry.category === "human_control" || act.includes("revok") || act.includes("pause") || act.includes("stop")) {
    return { severity: "warning", outcome: "Enforced" };
  }
  if (
    act.includes("verif") ||
    act.includes("complete") ||
    act.includes("register") ||
    act.includes("grant") ||
    act.includes("issue")
  ) {
    return {
      severity: "success",
      outcome: act.includes("register") ? "Registered" : act.includes("issue") ? "Granted" : "Verified",
    };
  }
  return { severity: "info", outcome: "Recorded" };
}

function badgeClass(severity: Severity): string {
  if (severity === "success") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (severity === "warning") {
    return "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container";
  }
  if (severity === "incident") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  return "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container";
}

function verifyBadgeClass(status: "Valid" | "Unverified" | "Tampered"): string {
  if (status === "Valid") {
    return "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container";
  }
  if (status === "Tampered") {
    return "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container";
  }
  return "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container";
}

function CategoryIcon({ cat }: { cat: AuditCategory }) {
  const cls = "w-4 h-4 mt-0.5 text-light-on-neutral-container dark:text-dark-on-surface-muted shrink-0";
  switch (cat) {
    case "attack":
      return <ShieldAlert className={cls} />;
    case "human_control":
      return <UserCheck className={cls} />;
    case "lease":
      return <KeyRound className={cls} />;
    case "teamwork":
      return <Users className={cls} />;
    default:
      return <ShieldCheck className={cls} />;
  }
}

export default function AuditPage() {
  const {
    snapshot,
    chainVerification,
    tamperTestResult,
    busy,
    verifyChain,
    simulateTamper,
    setAgentStatus,
    setEmergencyStop,
    loadSampleData,
  } = useNetwork();

  const [view, setView] = useState<ActivityView>("feed");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [actorFilter, setActorFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [verifyFilter, setVerifyFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string>("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Human control modal
  const [controlOpen, setControlOpen] = useState(false);
  const [controlTarget, setControlTarget] = useState<string>("emergency-stop");
  const [controlReason, setControlReason] = useState(
    "Manual operator review requested prior to downstream execution."
  );

  const agents = useMemo(() => snapshot?.agents ?? [], [snapshot?.agents]);
  const auditEntries = useMemo(() => snapshot?.auditLog ?? [], [snapshot?.auditLog]);

  const brokenIndex =
    tamperTestResult && !tamperTestResult.valid ? tamperTestResult.brokenAtIndex : undefined;

  const events = useMemo<NormalizedEvent[]>(() => {
    const agentNameMap = new Map(agents.map((a) => [a.id, a.name]));
    return [...auditEntries]
      .reverse()
      .map((entry) => {
        const { severity, outcome } = mapSeverityAndOutcome(entry);
        const actorName = agentNameMap.get(entry.actorId) ?? entry.actorId;
        const tsDate = new Date(entry.timestamp);
        const timeShort = Number.isNaN(tsDate.getTime())
          ? entry.timestamp
          : `${tsDate.toISOString().slice(11, 19)} UTC`;
        const dateLabel = Number.isNaN(tsDate.getTime())
          ? "Session Log"
          : `Recorded — ${tsDate.toISOString().slice(0, 10)}`;
        const metaStr =
          entry.metadata && Object.keys(entry.metadata).length > 0
            ? JSON.stringify(entry.metadata)
            : "Signed SHA-256 block linked to previous audit hash.";
        const verifyStatus: NormalizedEvent["verifyStatus"] =
          brokenIndex !== undefined && entry.index === brokenIndex
            ? "Tampered"
            : chainVerification?.valid
              ? "Valid"
              : "Unverified";

        return {
          id: entry.id,
          block: entry.index,
          timestamp: entry.timestamp.replace("T", " ").replace(/\.\d+Z$/, " UTC"),
          timeShort,
          dateLabel,
          category: mapCategoryLabel(entry.category),
          rawCategory: entry.category,
          severity,
          outcome,
          title: entry.action,
          actor: actorName,
          did:
            entry.actorId === "human-operator" || entry.category === "human_control"
              ? "did:mesh:operator:op-014"
              : `did:mesh:agent:${entry.actorId}`,
          contextLabel: `block #${entry.index} · ${entry.category}`,
          summary: entry.reason,
          action: entry.action,
          reason: entry.reason,
          evidence: metaStr,
          prevHash: entry.prevHash,
          currHash: entry.hash,
          verifyStatus,
        };
      });
  }, [auditEntries, agents, brokenIndex, chainVerification?.valid]);

  const uniqueActors = useMemo(() => {
    const set = new Set(events.map((e) => e.actor));
    return Array.from(set);
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (categoryFilter !== "all" && e.category !== categoryFilter) return false;
      if (actorFilter !== "all" && e.actor !== actorFilter) return false;
      if (severityFilter !== "all" && e.severity !== severityFilter) return false;
      if (verifyFilter !== "all" && e.verifyStatus !== verifyFilter) return false;
      if (q) {
        const hay = `${e.id} #${e.block} ${e.title} ${e.actor} ${e.did} ${e.category} ${e.summary} ${e.currHash}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, search, categoryFilter, actorFilter, severityFilter, verifyFilter]);

  const inspected =
    filteredEvents.find((e) => e.id === selectedId) ?? filteredEvents[0] ?? null;

  const groupedEvents = useMemo(() => {
    const groups: Array<{ label: string; items: NormalizedEvent[] }> = [];
    for (const e of filteredEvents) {
      let g = groups.find((x) => x.label === e.dateLabel);
      if (!g) {
        g = { label: e.dateLabel, items: [] };
        groups.push(g);
      }
      g.items.push(e);
    }
    return groups;
  }, [filteredEvents]);

  function resetFilters() {
    setSearch("");
    setCategoryFilter("all");
    setActorFilter("all");
    setSeverityFilter("all");
    setVerifyFilter("all");
  }

  function handleCopy(key: string, value: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  }

  async function handleVerifyChainClick() {
    setView("ledger");
    await verifyChain();
  }

  async function handleControlConfirm() {
    setControlOpen(false);
    if (controlTarget === "emergency-stop") {
      await setEmergencyStop(!(snapshot?.globalEmergencyStop ?? false));
    } else {
      const targetAgent = agents.find((a) => a.id === controlTarget);
      if (targetAgent) {
        await setAgentStatus(
          targetAgent.id,
          targetAgent.status === "active" ? "paused" : "active"
        );
      }
    }
  }

  const chainIsBroken = Boolean(tamperTestResult && !tamperTestResult.valid);
  const chainIsValid = Boolean(!chainIsBroken && chainVerification?.valid);

  return (
    <div className="flex flex-col gap-5">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 font-label text-label-xs px-2.5 py-1 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
          <span className="w-1.5 h-1.5 rounded-full bg-light-on-success-container dark:bg-dark-on-success-container" />
          Recording active · SHA-256 chain ({events.length} blocks)
        </span>

        <button
          type="button"
          onClick={() => setControlOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
        >
          <UserCheck className="w-4 h-4" />
          <span>Human controls</span>
        </button>
      </div>

      {/* Page Header */}
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-[600px]">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Network activity
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Every significant action, decision and intervention.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Switcher */}
          <div
            role="tablist"
            aria-label="Activity view mode"
            className="inline-flex p-1 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "feed"}
              onClick={() => setView("feed")}
              className={`px-3 py-1 rounded-[4px] font-label text-label-sm border transition-colors ${
                view === "feed"
                  ? "bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border-light-border dark:border-dark-border"
                  : "text-light-on-neutral-container dark:text-dark-on-surface-muted border-transparent"
              }`}
            >
              Activity feed
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "ledger"}
              onClick={() => setView("ledger")}
              className={`px-3 py-1 rounded-[4px] font-label text-label-sm border transition-colors ${
                view === "ledger"
                  ? "bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border-light-border dark:border-dark-border"
                  : "text-light-on-neutral-container dark:text-dark-on-surface-muted border-transparent"
              }`}
            >
              Audit ledger
            </button>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleVerifyChainClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Verify chain</span>
          </button>
        </div>
      </section>

      {/* Search & Filter Bar */}
      <section
        aria-label="Search and filters"
        className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-light-on-surface-muted dark:text-dark-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events, actors, tasks, hashes or block index..."
              aria-label="Search network activity"
              className="w-full pl-9 pr-3 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-neutral-container dark:placeholder:text-dark-on-surface-muted focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Event category"
            className="px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
          >
            <option value="all">All categories</option>
            <option value="Identity">Identity</option>
            <option value="Discovery">Discovery</option>
            <option value="Collaboration">Collaboration</option>
            <option value="Permissions">Permissions</option>
            <option value="Verification">Verification</option>
            <option value="Reputation">Reputation</option>
            <option value="Security">Security</option>
            <option value="Human control">Human control</option>
          </select>

          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            aria-label="Actor filter"
            className="px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
          >
            <option value="all">All actors</option>
            {uniqueActors.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-light-border dark:border-dark-border">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              aria-label="Event severity"
              className="px-2.5 py-1 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="all">All severities</option>
              <option value="info">Informational</option>
              <option value="success">Success</option>
              <option value="warning">Warning</option>
              <option value="incident">Security incident</option>
            </select>

            <select
              value={verifyFilter}
              onChange={(e) => setVerifyFilter(e.target.value)}
              aria-label="Verification status"
              className="px-2.5 py-1 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="all">All verification states</option>
              <option value="Valid">Valid</option>
              <option value="Unverified">Unverified</option>
              <option value="Tampered">Tampered</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
              {filteredEvents.length} {filteredEvents.length === 1 ? "record" : "records"}
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-label text-label-xs text-light-primary dark:text-dark-primary hover:underline"
            >
              Reset filters
            </button>
          </div>
        </div>
      </section>

      {/* VIEW 1: Activity Feed + Contextual Event Inspector */}
      {view === "feed" && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Chronological Event List */}
          <div className="lg:col-span-7 flex flex-col gap-4 max-h-[680px] overflow-y-auto custom-scroll pr-1">
            {filteredEvents.length === 0 ? (
              <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-8 flex flex-col items-center text-center gap-2">
                <Search className="w-6 h-6 text-light-on-surface-muted dark:text-dark-on-surface-muted" />
                <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  No matching activity records
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-[360px]">
                  {events.length === 0
                    ? "Load the 10-agent sample dataset or run a mission/attack to populate the SHA-256 audit log."
                    : "No recorded events match the current search query or filter combination."}
                </p>
                {events.length === 0 ? (
                  <button
                    type="button"
                    onClick={loadSampleData}
                    disabled={busy}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
                  >
                    <Database className="w-3.5 h-3.5" /> Try Sample Data
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-2 px-3 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    Clear all filters
                  </button>
                )}
              </div>
            ) : (
              groupedEvents.map((g) => (
                <div key={g.label} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      {g.label}
                    </span>
                    <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted tabular-nums">
                      {g.items.length} events
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    {g.items.map((e) => {
                      const isSel = inspected?.id === e.id;
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => setSelectedId(e.id)}
                          className={`w-full text-left p-4 rounded-[8px] border bg-light-surface dark:bg-dark-surface flex flex-col gap-2.5 transition-colors ${
                            isSel
                              ? "border-light-primary dark:border-dark-primary"
                              : "border-light-border dark:border-dark-border hover:border-light-on-surface-muted/50"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <CategoryIcon cat={e.rawCategory} />
                              <div className="flex flex-col gap-0.5 min-w-0">
                                <span className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                                  {e.title}
                                </span>
                                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted line-clamp-2">
                                  {e.summary}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] shrink-0 ${badgeClass(
                                e.severity
                              )}`}
                            >
                              {e.outcome}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-border dark:border-dark-border">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-label text-label-xs text-light-on-surface dark:text-dark-on-surface">
                                {e.actor}
                              </span>
                              <span className="text-light-on-surface-muted">·</span>
                              <span className="font-label text-label-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                                {e.category}
                              </span>
                              <span className="text-light-on-surface-muted">·</span>
                              <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                                {e.contextLabel}
                              </span>
                            </div>
                            <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums">
                              {e.timeShort}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Right Column: Contextual Event Inspector */}
          <aside
            aria-label="Event inspector"
            className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-4 sticky top-4"
          >
            {!inspected ? (
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted py-10 text-center">
                Select an event to inspect its cryptographic proof and SHA-256 hash linkage.
              </p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-light-border dark:border-dark-border">
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border text-light-on-neutral-container dark:text-dark-on-surface-muted">
                        #{inspected.block} · {inspected.id.slice(0, 10)}
                      </span>
                      <span className="font-label text-label-xs px-1.5 py-0.5 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">
                        {inspected.category}
                      </span>
                    </div>
                    <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                      {inspected.title}
                    </h2>
                  </div>
                  <span
                    className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] shrink-0 ${badgeClass(
                      inspected.severity
                    )}`}
                  >
                    {inspected.outcome}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Responsible actor
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate">
                      {inspected.actor}
                    </span>
                    <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted truncate">
                      {inspected.did}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Context
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate">
                      {inspected.contextLabel}
                    </span>
                    <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted truncate">
                      {inspected.timestamp}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Action performed
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    {inspected.action}
                  </p>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Reason for action
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    {inspected.reason}
                  </p>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Supporting evidence &amp; metadata
                  </span>
                  <p className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted break-all">
                    {inspected.evidence}
                  </p>
                </div>

                <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                      Cryptographic SHA-256 chain
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy("insp", inspected.currHash)}
                      className="inline-flex items-center gap-1 font-label text-label-xs text-light-primary dark:text-dark-primary hover:underline"
                    >
                      {copiedKey === "insp" ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy hash
                        </>
                      )}
                    </button>
                  </div>
                  <span className="font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface break-all">
                    sha256:{inspected.currHash}
                  </span>
                  <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted break-all">
                    prev:{inspected.prevHash}
                  </span>
                </div>
              </>
            )}
          </aside>
        </section>
      )}

      {/* VIEW 2: Cryptographic Audit Ledger */}
      {view === "ledger" && (
        <section className="flex flex-col gap-4">
          {/* Chain Verification Banner & Controlled Tamper Demo */}
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {chainIsBroken ? (
                <ShieldAlert className="w-5 h-5 text-light-danger dark:text-dark-danger shrink-0 mt-0.5" />
              ) : chainIsValid ? (
                <ShieldCheck className="w-5 h-5 text-light-success dark:text-dark-success shrink-0 mt-0.5" />
              ) : (
                <Shield className="w-5 h-5 text-light-on-neutral-container dark:text-dark-on-surface-muted shrink-0 mt-0.5" />
              )}

              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    SHA-256 hash chain integrity
                  </h2>
                  <span
                    className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${
                      chainIsBroken
                        ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                        : chainIsValid
                          ? "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                          : "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container"
                    }`}
                  >
                    {chainIsBroken
                      ? "Broken linkage detected"
                      : chainIsValid
                        ? "Valid chain"
                        : "Not yet verified"}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  {chainIsBroken
                    ? tamperTestResult?.message
                    : chainIsValid
                      ? chainVerification?.message ??
                        `All ${events.length} blocks verified. Every previous-hash pointer matches.`
                      : "Run chain verification to recompute SHA-256 linkage across all visible audit blocks."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => (chainIsBroken ? verifyChain() : simulateTamper())}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface hover:opacity-90 disabled:opacity-50"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>{chainIsBroken ? "Restore & verify chain" : "Simulate tamper (test data)"}</span>
              </button>
            </div>
          </div>

          {/* Affected Record Alert */}
          {chainIsBroken && (
            <div className="p-4 rounded-[8px] bg-light-danger-container dark:bg-dark-danger-container border border-light-danger/30 dark:border-dark-danger/30 text-light-on-danger-container dark:text-dark-on-danger-container flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-md">
                    Broken linkage detected at block{" "}
                    <span className="font-mono">#{brokenIndex ?? 0}</span>
                  </span>
                  <p className="font-body text-body-sm">
                    {tamperTestResult?.message ??
                      "Computed SHA-256 digest does not match stored previous-hash pointer on downstream block."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={verifyChain}
                className="px-2.5 py-1 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-xs text-light-on-surface dark:text-dark-on-surface shrink-0"
              >
                Restore test chain
              </button>
            </div>
          )}

          {/* Ledger Table */}
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] overflow-x-auto max-h-[560px] overflow-y-auto custom-scroll">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-elevated">
                  <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Block
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Recorded event
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Actor ID
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Timestamp (UTC)
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Previous hash
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Current hash
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-xs uppercase text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {filteredEvents.map((e) => {
                  const isTampered = e.verifyStatus === "Tampered";
                  const dispHash = isTampered ? `deadbeef${e.currHash.slice(8)}` : e.currHash;
                  return (
                    <tr
                      key={e.id}
                      className={
                        isTampered ? "bg-light-danger-container dark:bg-dark-danger-container" : ""
                      }
                    >
                      <td className="px-3 py-3 font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                        #{e.block}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                            {e.title}
                          </span>
                          <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                            {e.id.slice(0, 12)} · {e.category}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                        {e.actor}
                      </td>
                      <td className="px-3 py-3 font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted tabular-nums whitespace-nowrap">
                        {e.timestamp}
                      </td>
                      <td className="px-3 py-3 font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleCopy(`prev-${e.id}`, e.prevHash)}
                          className="inline-flex items-center gap-1 hover:text-light-primary dark:hover:text-dark-primary"
                        >
                          <span>{e.prevHash.slice(0, 10)}…</span>
                          {copiedKey === `prev-${e.id}` ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-3 font-mono text-mono-xs text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleCopy(`curr-${e.id}`, dispHash)}
                          className="inline-flex items-center gap-1 hover:text-light-primary dark:hover:text-dark-primary"
                        >
                          <span>{dispHash.slice(0, 10)}…</span>
                          {copiedKey === `curr-${e.id}` ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`font-label text-label-xs px-2 py-0.5 rounded-[4px] ${verifyBadgeClass(
                            e.verifyStatus
                          )}`}
                        >
                          {e.verifyStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Human Control Confirmation Modal */}
      {controlOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
          <div
            onClick={() => setControlOpen(false)}
            className="fixed inset-0 bg-black/40"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="control-modal-title"
            className="relative z-10 w-full max-w-[460px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <h2
                  id="control-modal-title"
                  className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  Authorized human control
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Interventions are signed by your operator key and recorded immutably in the
                  activity feed and SHA-256 audit ledger.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setControlOpen(false)}
                className="p-1 rounded-[4px] text-light-on-surface-muted hover:text-light-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="control-action-select"
                  className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  Intervention type
                </label>
                <select
                  id="control-action-select"
                  value={controlTarget}
                  onChange={(e) => setControlTarget(e.target.value)}
                  className="px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  <option value="emergency-stop">
                    {snapshot?.globalEmergencyStop
                      ? "Deactivate Global Emergency Stop (Resume Mesh)"
                      : "Activate Global Emergency Stop (Freeze All Agents)"}
                  </option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.status === "active"
                        ? `Pause agent execution (${a.name})`
                        : `Restore agent to active (${a.name})`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="control-reason-input"
                  className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  Operator justification
                </label>
                <input
                  id="control-reason-input"
                  type="text"
                  value={controlReason}
                  onChange={(e) => setControlReason(e.target.value)}
                  className="px-2.5 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-light-border dark:border-dark-border">
              <button
                type="button"
                onClick={() => setControlOpen(false)}
                className="px-3 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleControlConfirm}
                className="px-3 py-1.5 rounded-[6px] bg-light-danger dark:bg-dark-danger text-light-on-danger dark:text-dark-on-danger font-label text-label-sm"
              >
                Confirm &amp; record intervention
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
