"use client";

import React from "react";
import {
  Activity,
  BookOpen,
  Cpu,
  Database,
  ScrollText,
  ShieldAlert,
  Sparkles,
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
    title: "Agents & Orbital Trust Topology",
    subtitle: "See who is on the network, their verified Ed25519 identity, and who holds the highest trust.",
    icon: Cpu,
    bullets: [
      {
        label: "Orbital Trust Rings",
        text: "Higher-trust agents (85+) orbit closest to the glowing core in emerald. Lower-trust or adversarial agents sit further out in amber/crimson.",
      },
      {
        label: "10 Structured Roles",
        text: "Sample data loads 2 Scouts (discover & scan), 3 Builders (apply patches), 2 Verifiers (audit & sign receipts), 1 Guardian (leases), 1 Analyst, and 1 low-trust Canary.",
      },
      {
        label: "Click Any Node or Card",
        text: "Hover to pause the orbit, then click any agent to open its full inspector overlay (Ed25519 key, trust history, and leases) or flip its Kill Switch.",
      },
    ],
    tryNext:
      'Click "Try Sample Data" in the top bar to populate 10 live agents, then pause Builder-Nova and watch Scout auto-route to Builder-Forge in Mission Control.',
  },
  "/mission": {
    title: "Mission Control — 3-Agent Teamwork",
    subtitle: "Watch three independent agents discover each other and complete one real verifiable security audit.",
    icon: Activity,
    bullets: [
      {
        label: "Autonomous Discovery",
        text: "No human chooses the partner. Scout-Alpha ranks all active candidates by 70% trust + 30% capability match and logs exactly why it picked the winner.",
      },
      {
        label: "Just-in-Time Lease (Bonus)",
        text: "The chosen Builder gets a temporary, task-scoped write:patch lease that auto-expires the instant Verifier-Vex signs the receipt.",
      },
      {
        label: "Real Code Diffs & Checks",
        text: "Every step animates live and streams real before/after code patches + 4 objective automated checks into the scrollable viewer.",
      },
    ],
    tryNext: 'Click "Run 3-Agent Audit" to watch the animated discovery, patching, and verification pipeline.',
  },
  "/attacks": {
    title: "Interactive Attack Lab",
    subtitle: "Test how AgentMesh survives Impersonation, Fake Reviews (Sybil), and Bad Work live.",
    icon: ShieldAlert,
    bullets: [
      {
        label: "Attack 1 · Impersonation",
        text: "Shadow-Mimic forges an Ed25519 key and replays a captured nonce pretending to be Builder-Nova — blocked at signature & nonce verification.",
      },
      {
        label: "Attack 2 · Fake Reviews",
        text: "Hype-Bot spins up 5 sockpuppets to post 5★ reviews & circular self-tasks — blocked by receipt-gating and same-owner Sybil detection.",
      },
      {
        label: "Attack 3 · Bad Work",
        text: "Lazy-Coder returns fake '// FIXED' comments — Verifier catches 3/4 failed checks, slashes its stake, and Scout auto-recovers with a trusted Builder.",
      },
    ],
    tryNext: 'Click any attack card (or "Run All 3 Attacks") to watch the live defense animation and inspect the reputation drop.',
  },
  "/audit": {
    title: "Human Control & SHA-256 Audit Ledger",
    subtitle: "Full glass-box visibility into every decision and instant human override controls.",
    icon: ScrollText,
    bullets: [
      {
        label: "Tamper-Evident Hash Chain",
        text: "Every audit block includes the SHA-256 hash of the previous block. Click 'Test Tamper Detection' to see a single fake edit break the chain.",
      },
      {
        label: "Instant Kill Switches",
        text: "Pause any agent individually on the right panel—or hit EMERGENCY STOP in the top bar—to immediately revoke active leases and halt all work.",
      },
    ],
    tryNext: 'Click "Verify SHA-256 Chain" and then "Test Tamper Detection" to verify cryptographic integrity.',
  },
  "/docs": {
    title: "Protocol Docs & Judge Guide",
    subtitle: "Full architecture breakdown, trust math, CLI commands, and honest limitations.",
    icon: BookOpen,
    bullets: [
      {
        label: "Copy-Paste CLI Commands",
        text: "Judges can run the exact same 3-agent mission, all 3 attacks, and 7 automated tests directly from the terminal.",
      },
      {
        label: "Zero API Keys",
        text: "Everything runs locally and on Vercel with zero external credentials or database setup.",
      },
    ],
    tryNext: "Copy any CLI command or jump back to Agents to explore the live orbital network.",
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
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-obsidian shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3 bg-zinc-50 dark:bg-surface">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-500 shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-semibold">
                Interactive Walkthrough
              </span>
              <h2 className="text-base font-bold text-zinc-900 dark:text-white">{guide.title}</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {guide.subtitle}
          </p>

          <div className="space-y-2.5">
            {guide.bullets.map((b, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-surface p-3"
              >
                <p className="text-xs font-semibold text-zinc-900 dark:text-white">{b.label}</p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                  {b.text}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
            <span>
              <strong>What to try:</strong> {guide.tryNext}
            </span>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-surface flex items-center justify-between gap-2">
          {!hasAgents ? (
            <button
              onClick={() => {
                onLoadSample();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              <Database className="w-3.5 h-3.5" /> Try Sample Data (10 Agents)
            </button>
          ) : (
            <span className="text-[11px] font-mono text-zinc-500">
              Tip: Click &quot;Guide&quot; anytime in the top bar
            </span>
          )}
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:opacity-90"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
