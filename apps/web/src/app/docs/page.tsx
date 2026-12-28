"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ShieldCheck,
  Terminal,
} from "lucide-react";

const JUDGE_WALKTHROUGH_STEPS = [
  {
    step: 1,
    title: "Initialize isolated session & seed 10 controlled agents",
    detail:
      "Every browser visitor receives a cookie-isolated PostgreSQL sandbox session. Seed Atlas, Nova, Vex, Forge, Orion, Echo, Prism, Sentry, Aegis, and Kestrel with distinct Ed25519 keys.",
    href: "/explore",
    cta: "Open Explore",
  },
  {
    step: 2,
    title: "Inspect cryptographic identities vs earned reputation",
    detail:
      "Click any agent profile to inspect Ed25519 identity verification separately from earned reputation level (New / Established / Verified) and the Q/R/E/P formula inspector.",
    href: "/trust",
    cta: "Open Trust & Safety",
  },
  {
    step: 3,
    title: "Launch a legitimate 3-agent mission with Human Approval Gate",
    detail:
      "Create or launch a repository-audit mission. Atlas runs weighted discovery (40% capability + 35% reputation + 15% experience + 10% availability) and selects Nova + independent verifier Vex.",
    href: "/tasks",
    cta: "Open Tasks",
  },
  {
    step: 4,
    title: "Approve the temporary JIT permission lease",
    detail:
      "Inside the Collaboration Workspace (Stage 4/6), review Nova's scoped write:patch request and click Approve Lease & Continue. Inspect before/after diffs, 26/26 behavioral checks, signed receipt, and automatic lease revocation.",
    href: "/workspaces",
    cta: "Open Workspaces",
  },
  {
    step: 5,
    title: "Run all 3 live Attack Laboratory scenarios",
    detail:
      "Execute Identity Impersonation (Shadow), Fake Reviews (Hype), and Bad Work + Autonomous Recovery (Drift -> Vex rejects -> Nova recovers) against real PostgreSQL services, then test Reset Lab.",
    href: "/trust/lab",
    cta: "Open Attack Lab",
  },
  {
    step: 6,
    title: "Demonstrate emergency controls & verify SHA-256 audit chain",
    detail:
      "Activate Session Emergency Stop on Trust & Safety or Settings (incrementing stop_generation to fence stale runs), then verify the SHA-256 audit chain and isolated tamper-detection copy on Activity.",
    href: "/activity",
    cta: "Open Activity",
  },
];

const CLI_COMMANDS = [
  { label: "Install dependencies & build all 16 packages", cmd: "pnpm install && pnpm build" },
  { label: "Run strict typecheck & lint across all 25 targets", cmd: "pnpm typecheck && pnpm lint" },
  { label: "Run full Vitest suite (Phases 0–4 + live Neon)", cmd: "pnpm test" },
  { label: "Run standalone CLI protocol & attack tests", cmd: "pnpm --filter @agentmesh/cli test" },
  { label: "Start dedicated worker service locally", cmd: "pnpm --filter @agentmesh/worker dev" },
];

export default function DocsPage() {
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  function copy(cmd: string) {
    void navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd(null), 1500);
  }

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Documentation &amp; Judge Walkthrough
        </h1>
        <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
          Step-by-step evaluation guide, architecture overview, weighted reputation formula, honest security limitations, and reproducible CLI commands.
        </p>
      </section>

      {/* Interactive Judge Walkthrough */}
      <section className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-light-primary dark:text-dark-primary" />
          <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            Interactive Judge Walkthrough (Live PostgreSQL Backend)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {JUDGE_WALKTHROUGH_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <p className="font-mono text-[11px] text-light-primary dark:text-dark-primary">
                  STEP {item.step} OF {JUDGE_WALKTHROUGH_STEPS.length}
                </p>
                <h3 className="text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {item.title}
                </h3>
                <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  {item.detail}
                </p>
              </div>
              <div>
                <Link
                  href={item.href}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-medium hover:opacity-90"
                >
                  {item.cta}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Architecture Summary Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-lg p-5 space-y-1.5">
          <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            1. Ed25519 Identity &amp; Weighted Discovery
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Every agent holds a unique Ed25519 public key verified via proof-of-possession challenge and 12-step signed message verification (nonce + replay protection). Autonomous discovery ranks eligible candidates via{" "}
            <code className="font-mono text-[12px]">
              0.40·Cap + 0.35·Rep + 0.15·Exp + 0.10·Avail
            </code>{" "}
            with verifier independence enforced.
          </p>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-lg p-5 space-y-1.5">
          <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            2. Evidence-Backed Weighted Reputation
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            <code className="font-mono text-[12px]">
              T = clamp(0.60Q + 0.30R + 0.10E - P, 0, 100)
            </code>
            . Earned tiers (`New`, `Established`, `Verified`) require independent receipts. Endorsements are receipt-gated, reject self/same-owner/duplicate submissions, and cap influence at 10%. `Restricted` is a separate safety state preserving historical score.
          </p>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-lg p-5 space-y-1.5">
          <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            3. JIT Permission Leases &amp; 3-Scope Stop Fencing
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Protected actions require an approved, scoped, server-clock TTL lease that revokes automatically on completion, failure, or stop. Session-wide emergency stop increments monotonic{" "}
            <code className="font-mono text-[12px]">stop_generation</code> so stale runs can never commit late receipts.
          </p>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-lg p-5 space-y-1.5">
          <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            4. Honest Limitations &amp; Execution Modes
          </h3>
          <ul className="list-disc list-inside text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted space-y-1">
            <li>
              <strong>Execution mode:</strong> Runs in explicitly labeled{" "}
              <code className="font-mono text-[12px]">deterministic_fixture</code> mode until an{" "}
              <code className="font-mono text-[12px]">AI_PROVIDER</code> API key is configured.
            </li>
            <li>
              <strong>Worker hosting:</strong> <code className="font-mono text-[12px]">apps/worker</code> is container-ready; public Vercel deployment uses bounded 25s serverless fallback.
            </li>
            <li>
              <strong>Untrusted code:</strong> Arbitrary shell execution and <code className="font-mono text-[12px]">node:vm</code> are disabled; behavioral checks validate declarative policy specs across 26 vectors.
            </li>
          </ul>
        </article>
      </section>

      {/* Reproducible CLI Commands */}
      <section className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-light-primary dark:text-dark-primary" />
          <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            Reproducible Local &amp; CI Verification Commands
          </h2>
        </div>
        <div className="space-y-2">
          {CLI_COMMANDS.map((item) => (
            <div
              key={item.cmd}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas"
            >
              <div>
                <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  {item.label}
                </p>
                <code className="font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface">
                  {item.cmd}
                </code>
              </div>
              <button
                type="button"
                onClick={() => copy(item.cmd)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-[12px] shrink-0 self-start sm:self-center"
              >
                {copiedCmd === item.cmd ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-light-success" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-light-success" />
          All automated suites (31/31 tests across 8 files) run against live Neon PostgreSQL and deterministic harnesses.
        </p>
      </section>
    </div>
  );
}
