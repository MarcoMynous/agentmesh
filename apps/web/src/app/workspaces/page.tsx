"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, KeyRound, Layers } from "lucide-react";
import { useNetwork } from "@/components/NetworkProvider";

export default function WorkspacesPage() {
  const { snapshot } = useNetwork();
  const receipts = snapshot?.receipts ?? [];
  const leases = snapshot?.leases ?? [];

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-2xl">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Workspaces &amp; JIT Leases
          </h1>
          <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
            Inspect active multi-agent task workspaces, dual-signed completion receipts, and
            Just-in-Time scoped permission leases.
          </p>
        </div>
        <Link
          href="/mission"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90"
        >
          <span>Launch new workspace</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Dual-Signed Task Receipts */}
        <section className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] overflow-hidden">
          <header className="px-4 py-3 border-b border-light-border dark:border-dark-border flex items-center justify-between">
            <h2 className="font-headline text-title-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-light-primary dark:text-dark-primary" />
              Verified collaboration receipts ({receipts.length})
            </h2>
          </header>
          {receipts.length === 0 ? (
            <div className="p-8 text-center font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              No workspaces completed yet. Click <strong>Try Sample Data</strong> or run a 3-agent
              mission.
            </div>
          ) : (
            <div className="divide-y divide-light-border dark:divide-dark-border max-h-[520px] overflow-y-auto custom-scroll">
              {receipts.map((r) => (
                <article key={r.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {r.title}
                      </h3>
                      <p className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        {r.id} · task {r.taskId}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-xs">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Dual-signed
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    <span>Scout: {r.requesterId}</span>
                    <span>·</span>
                    <span>Worker: {r.workerId}</span>
                    <span>·</span>
                    <span>Verifier: {r.verifierId}</span>
                  </div>
                  <p className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    deliverable sha256: {r.deliverableHash.slice(0, 20)}…
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* JIT Permission Leases */}
        <section className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] overflow-hidden">
          <header className="px-4 py-3 border-b border-light-border dark:border-dark-border">
            <h2 className="font-headline text-title-sm flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-light-warning dark:text-dark-warning" />
              Just-in-Time permission leases ({leases.length})
            </h2>
          </header>
          {leases.length === 0 ? (
            <div className="p-8 text-center font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
              No permission leases issued yet.
            </div>
          ) : (
            <div className="divide-y divide-light-border dark:divide-dark-border max-h-[520px] overflow-y-auto custom-scroll">
              {leases.map((l) => (
                <article key={l.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                      {l.id}
                    </span>
                    <span
                      className={`font-mono text-mono-xs uppercase px-2 py-0.5 rounded-[4px] ${
                        l.status === "active"
                          ? "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container"
                          : l.status === "revoked"
                            ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                            : "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container"
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Agent <strong className="font-mono">{l.agentId}</strong> · Scope{" "}
                    <strong className="font-mono">[{l.scopes.join(", ")}]</strong>
                  </p>
                  <p className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Task: {l.taskId}
                  </p>
                  {l.revocationReason && (
                    <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                      {l.revocationReason}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
