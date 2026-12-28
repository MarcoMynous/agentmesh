"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Database,
  FileSignature,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { ensureSandboxSession } from "@/lib/useLiveSandbox";

interface AuditEventRow {
  id: string;
  blockIndex: number;
  category: string;
  actorId: string;
  action: string;
  reason: string;
  prevHash: string;
  currHash: string;
  createdAt: string;
}

interface ProtocolMessageRow {
  id: string;
  messageId: string;
  senderAgentId: string;
  recipientAgentId: string;
  messageType: string;
  nonce: string;
  signature: string;
  acceptedAt: string;
}

interface ReceiptRow {
  id: string;
  taskId: string;
  workspaceId: string;
  workerAgentId: string;
  verifierAgentId: string;
  deliverableHash: string;
  passed: boolean;
  verifierSignature: string;
  createdAt: string;
}

interface AttemptRow {
  id: string;
  kind: string;
  status: string;
  errorMessage: string | null;
  metadata: Record<string, unknown> | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

interface ChainVerifyResult {
  valid: boolean;
  recordsChecked: number;
  simulatedTamperOnCopy: boolean;
  brokenBlockIndex: number | null;
  brokenEventId: string | null;
  detail: string;
  limitation: string;
}

export default function ActivityPage() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [tab, setTab] = useState<"audit" | "messages" | "receipts" | "attempts">("audit");
  const [auditEvents, setAuditEvents] = useState<AuditEventRow[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [protocolMessages, setProtocolMessages] = useState<ProtocolMessageRow[]>([]);
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [chainResult, setChainResult] = useState<ChainVerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function verifyChain(simulateTamperOnCopy: boolean) {
    setVerifying(true);
    try {
      await ensureSandboxSession();
      const res = await fetch("/api/v1/activity/verify-chain", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ simulateTamperOnCopy }),
      });
      if (res.ok) {
        setChainResult((await res.json()) as ChainVerifyResult);
      }
    } finally {
      setVerifying(false);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sess = await ensureSandboxSession();
      setSessionId(sess.sessionId);
      const res = await fetch("/api/v1/activity", { credentials: "include" });
      if (!res.ok) throw new Error(`Failed to fetch activity (${res.status})`);
      const data = (await res.json()) as {
        auditEvents: AuditEventRow[];
        protocolMessages: ProtocolMessageRow[];
        receipts: ReceiptRow[];
        executionAttempts: AttemptRow[];
      };
      setAuditEvents(data.auditEvents ?? []);
      setProtocolMessages(data.protocolMessages ?? []);
      setReceipts(data.receipts ?? []);
      setAttempts(data.executionAttempts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load activity ledger.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Network Activity & Audit Ledger
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
              <Database className="w-3 h-3" />
              SHA-256 Hash Chain · Live DB
            </span>
          </div>
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Cryptographically verifiable audit events, Ed25519-signed protocol messages, independent verification receipts, and worker execution attempts for session{" "}
            <code className="font-mono text-[12px]">{sessionId ? sessionId.slice(0, 12) : "…"}</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void verifyChain(false)}
            disabled={verifying}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {verifying ? "Verifying…" : "Verify Chain"}
          </button>
          <button
            type="button"
            onClick={() => void verifyChain(true)}
            disabled={verifying}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-warning/50 bg-light-warning-container/50 dark:bg-dark-warning-container/40 text-light-on-warning-container dark:text-dark-on-warning-container text-label-sm"
          >
            Test Tamper Detection (Copy)
          </button>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {chainResult && (
        <div
          className={`rounded-lg border p-4 space-y-1 text-body-sm ${
            chainResult.valid
              ? "border-light-success/40 bg-light-success-container/60 dark:bg-dark-success-container/40 text-light-on-success-container dark:text-dark-on-success-container"
              : "border-light-danger/40 bg-light-danger-container/60 dark:bg-dark-danger-container/40 text-light-on-danger-container dark:text-dark-on-danger-container"
          }`}
        >
          <p className="font-semibold">
            {chainResult.valid ? "Audit Chain Intact" : "Tamper Detected"}{" "}
            ({chainResult.recordsChecked} block(s) checked
            {chainResult.simulatedTamperOnCopy ? " · Isolated In-Memory Copy Only" : ""})
          </p>
          <p>{chainResult.detail}</p>
          <p className="text-[12px] opacity-80">{chainResult.limitation}</p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-light-border dark:border-dark-border pb-3">
        {[
          { id: "audit" as const, label: `Audit Chain (${auditEvents.length})`, icon: ShieldCheck },
          { id: "messages" as const, label: `Signed Messages (${protocolMessages.length})`, icon: FileSignature },
          { id: "receipts" as const, label: `Verification Receipts (${receipts.length})`, icon: CheckCircle2 },
          { id: "attempts" as const, label: `Execution Attempts (${attempts.length})`, icon: Terminal },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-DEFAULT text-label-sm font-medium transition-colors ${
                tab === item.id
                  ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                  : "bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-4 text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
          Loading persisted cryptographic records…
        </div>
      ) : (
        <div className="space-y-3">
          {tab === "audit" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter audit action or reason..."
                  className="px-3 py-1.5 rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-body-sm w-full sm:w-64"
                />
                {["all", "identity", "reputation", "policy", "governance", "attack_lab"].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-full text-[11px] capitalize ${
                      categoryFilter === cat
                        ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                        : "border border-light-border dark:border-dark-border text-light-on-surface-muted"
                    }`}
                  >
                    {cat.replace("_", " ")}
                  </button>
                ))}
              </div>
              {(() => {
                const q = searchQuery.trim().toLowerCase();
                const filteredAudit = auditEvents.filter((ev) => {
                  if (categoryFilter !== "all" && ev.category !== categoryFilter) return false;
                  if (!q) return true;
                  return (
                    ev.action.toLowerCase().includes(q) ||
                    ev.reason.toLowerCase().includes(q) ||
                    ev.actorId.toLowerCase().includes(q)
                  );
                });
                return filteredAudit.length === 0 ? (
                  <EmptyLedgerState label="No audit events match your current filter." />
                ) : (
                  filteredAudit.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded-xs bg-light-surface-secondary dark:bg-dark-surface-elevated">
                            Block #{ev.blockIndex}
                          </span>
                          <span className="text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                            {ev.action}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
                            {ev.category}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          {new Date(ev.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {ev.reason}
                      </p>
                      <div className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                        hash: {ev.currHash} · prev: {ev.prevHash.slice(0, 16)}…
                      </div>
                    </div>
                  ))
                );
              })()}
            </div>
          )}

          {tab === "messages" &&
            (protocolMessages.length === 0 ? (
              <EmptyLedgerState label="No signed protocol messages recorded yet." />
            ) : (
              protocolMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-xs bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
                        {msg.messageType}
                      </span>
                      <span className="text-body-sm text-light-on-surface dark:text-dark-on-surface">
                        {msg.senderAgentId.slice(0, 8)} → {msg.recipientAgentId.slice(0, 8)}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                        verified
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {new Date(msg.acceptedAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                    Ed25519 sig: {msg.signature.slice(0, 48)}… · nonce: {msg.nonce.slice(0, 16)}…
                  </div>
                </div>
              ))
            ))}

          {tab === "receipts" &&
            (receipts.length === 0 ? (
              <EmptyLedgerState label="No signed verification receipts issued yet." />
            ) : (
              receipts.map((rcp) => (
                <div
                  key={rcp.id}
                  className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                        Receipt {rcp.id.slice(0, 8)}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                        {rcp.passed ? "Verified · Signed" : "Failed"}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {new Date(rcp.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted break-all">
                    deliverableHash: {rcp.deliverableHash}
                  </div>
                  <div className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                    verifierSignature: {rcp.verifierSignature.slice(0, 56)}…
                  </div>
                </div>
              ))
            ))}

          {tab === "attempts" &&
            (attempts.length === 0 ? (
              <EmptyLedgerState label="No worker execution attempts recorded yet." />
            ) : (
              attempts.map((att) => (
                <div
                  key={att.id}
                  className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface">
                        {att.kind}
                      </code>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container capitalize">
                        {att.status}
                      </span>
                      {typeof att.metadata?.executionMode === "string" && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container">
                          {att.metadata.executionMode}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {new Date(att.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {att.errorMessage && (
                    <p className="text-body-sm text-light-danger dark:text-dark-danger">
                      {att.errorMessage}
                    </p>
                  )}
                </div>
              ))
            ))}
        </div>
      )}
    </div>
  );
}

function EmptyLedgerState({ label }: { label: string }) {
  return (
    <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
      {label}
    </div>
  );
}
