"use client";

import React from "react";
import {
  BookOpen,
  CheckSquare,
  Database,
  Network,
  ScrollText,
  ShieldCheck,
  X,
} from "lucide-react";

interface TutorialOverlayProps {
  open: boolean;
  pathname: string;
  onClose: () => void;
  onLoadSample: () => void;
  hasAgents: boolean;
}

const PAGE_GUIDES: Record<
  string,
  {
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    bullets: Array<{ label: string; text: string }>;
    tryNext: string;
  }
> = {
  "/": {
    title: "Network overview",
    subtitle: "Real-time topology, active multi-agent collaborations, and human oversight gates across the mesh.",
    icon: Network,
    bullets: [
      {
        label: "Trust Tiers on the Graph",
        text: "Agents are grouped into Verified (85+), Established (65–84), New (50–64), and Restricted (<50 or paused). Click any node to preview its reputation and capabilities.",
      },
      {
        label: "10-Agent Sample Network",
        text: 'Click "Try Sample Data" in the top bar to load 10 structured agents (2 Scouts, 3 Builders, 2 Verifiers, 2 Ops, 1 Canary) with real Ed25519 keys and starter receipts.',
      },
      {
        label: "Human Oversight & Emergency Controls",
        text: "Approve or deny pending scope requests on the bottom right, inspect any agent to flip its Kill Switch, or click Pause delegations for a global stop.",
      },
    ],
    tryNext: 'Click "Try Sample Data", click any node in the graph, then click "Create task" to run a real 3-agent mission.',
  },
  "/mission": {
    title: "Tasks & 3-Agent Mission",
    subtitle: "Watch Scout-Alpha, Builder-Nova, and Verifier-Vex collaborate on a real verifiable security audit.",
    icon: CheckSquare,
    bullets: [
      {
        label: "Autonomous Discovery",
        text: "Scout-Alpha ranks all eligible active agents by 70% trust + 30% capability match with zero human picking.",
      },
      {
        label: "Just-in-Time Lease",
        text: "The chosen Builder gets a temporary task-scoped write:patch lease that auto-expires on completion.",
      },
      {
        label: "Real Code Diffs & Verifier Checks",
        text: "Inspect the actual before/after patches and all 4 automated checks Verifier-Vex runs before co-signing.",
      },
    ],
    tryNext: 'Click "Run 3-Agent Audit" to watch the animated execution trace and code diffs.',
  },
  "/attacks": {
    title: "Trust & Safety · Attack Lab",
    subtitle: "Simulate Impersonation, Fake Reviews (Sybil), and Bad Work directly against AgentMesh.",
    icon: ShieldCheck,
    bullets: [
      {
        label: "Attack 1 · Impersonation",
        text: "Forged Ed25519 signature + replayed nonce are both blocked immediately; attacker loses 30 trust.",
      },
      {
        label: "Attack 2 · Fake Reviews",
        text: "5 sockpuppet accounts are blocked by dual-signed Task Receipt gating and same-owner Sybil detection.",
      },
      {
        label: "Attack 3 · Bad Work",
        text: "Verifier-Vex catches 3/4 failed assertions, revokes the JIT lease, slashes stake, and Scout auto-recovers.",
      },
    ],
    tryNext: 'Click "Run All 3 Attacks" to watch each defense animate and generate its judge report.',
  },
  "/audit": {
    title: "Activity & SHA-256 Audit Ledger",
    subtitle: "Tamper-evident cryptographic log of every agent decision and human override.",
    icon: ScrollText,
    bullets: [
      {
        label: "Hash Chain Integrity",
        text: 'Click "Verify SHA-256 Chain" to validate every block, then click "Test Tamper Detection" to prove edits are caught.',
      },
      {
        label: "Per-Agent Kill Switches",
        text: "Pause any agent instantly from the right-hand panel; active JIT leases revoke automatically.",
      },
    ],
    tryNext: 'Filter by "Attacks" or "Discovery" to inspect plain-English decision traces.',
  },
  "/docs": {
    title: "Protocol Documentation",
    subtitle: "Architecture guide, 10-agent structure, trust math, honest limitations, and CLI commands.",
    icon: BookOpen,
    bullets: [
      {
        label: "Judge CLI Commands",
        text: "Copy any command to run the 3-agent demo, all 3 attacks, and the 7 automated tests locally.",
      },
    ],
    tryNext: "Copy a CLI command or return to Overview to interact with the live mesh.",
  },
};

export function TutorialOverlay({
  open,
  pathname,
  onClose,
  onLoadSample,
  hasAgents,
}: TutorialOverlayProps) {
  if (!open) return null;

  const key = pathname === "/" ? "/" : `/${pathname.split("/")[1]}`;
  const guide = PAGE_GUIDES[key] ?? PAGE_GUIDES["/"];
  const Icon = guide.icon;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface shadow-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-light-border dark:border-dark-border flex items-start justify-between gap-3 bg-light-surface-secondary dark:bg-dark-surface-elevated">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <span className="font-label text-label-xs uppercase text-light-primary dark:text-dark-primary">
                Workspace Guide
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                {guide.title}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-[4px] hover:bg-light-canvas dark:hover:bg-dark-surface text-light-on-surface-muted dark:text-dark-on-surface-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted">
            {guide.subtitle}
          </p>

          <div className="space-y-2.5">
            {guide.bullets.map((b, idx) => (
              <div
                key={idx}
                className="rounded-[8px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-3"
              >
                <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {b.label}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted mt-0.5">
                  {b.text}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-[8px] border border-light-border dark:border-dark-border bg-light-primary-container dark:bg-dark-primary-container p-3 font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">
            <strong>Try next:</strong> {guide.tryNext}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-elevated flex items-center justify-between gap-2">
          {!hasAgents ? (
            <button
              onClick={() => {
                onLoadSample();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90"
            >
              <Database className="w-3.5 h-3.5" /> Try Sample Data (10 Agents)
            </button>
          ) : (
            <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted">
              Open anytime via &quot;Guide&quot;
            </span>
          )}
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-canvas dark:hover:bg-dark-surface-elevated"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
