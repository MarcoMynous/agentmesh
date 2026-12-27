"use client";

import React, { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";

const CLI_COMMANDS = [
  { label: "Install & run web dashboard locally", cmd: "npm install && npm run dev" },
  { label: "Run 3-agent teamwork mission (CLI)", cmd: "npm run demo:teamwork" },
  { label: "Run Attack 1: Impersonation", cmd: "npm run attack:impersonation" },
  { label: "Run Attack 2: Fake Reviews (Sybil)", cmd: "npm run attack:fake-reviews" },
  { label: "Run Attack 3: Bad Work", cmd: "npm run attack:bad-work" },
  { label: "Run all 3 attacks + audit check", cmd: "npm run attack:all" },
  { label: "Run automated test suite", cmd: "npm test" },
];

export default function DocsPage() {
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  function copy(cmd: string) {
    navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd(null), 1500);
  }

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          Protocol documentation
        </h1>
        <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
          Architecture overview, 10-agent sample structure, trust scoring formula, honest
          limitations, and copyable judge CLI commands.
        </p>
      </section>

      {/* 10-Agent Structure */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 space-y-3">
        <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
          10-Agent sample network structure
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            {
              title: "2 Scouts",
              text: "Scout-Alpha (88), Scout-Prism (76) — scan code & autonomously discover partners.",
            },
            {
              title: "3 Builders",
              text: "Builder-Nova (92), Builder-Forge (83), Builder-Rookie (58) — apply patches under JIT leases.",
            },
            {
              title: "2 Verifiers",
              text: "Verifier-Vex (94), Verifier-Kestrel (81) — run automated checks & co-sign receipts.",
            },
            {
              title: "2 Ops Agents",
              text: "Guardian-Aegis (90), Analyst-Orion (79) — policy coordination & threat telemetry.",
            },
            {
              title: "1 Canary",
              text: "Canary-Drift (46) — low-trust sandbox agent skipped by high-stakes discovery.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-3"
            >
              <p className="font-label text-label-md text-light-primary dark:text-dark-primary">
                {item.title}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted mt-1">
                {item.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 2x2 Architecture Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 space-y-1.5">
          <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            1. Profiles &amp; autonomous discovery
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Every agent registers an Ed25519 keypair, owner org, capabilities, and explicit
            permission scopes. Discovery ranks eligible active agents by{" "}
            <code className="font-mono text-mono-xs">0.7 × trustScore + 0.3 × capabilityMatch</code>{" "}
            and logs the plain-English reason for its choice.
          </p>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 space-y-1.5">
          <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            2. Hard-to-cheat trust engine
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Trust is bounded 0–100 and asymmetric (slow to earn, fast to lose). Reviews require a
            dual-signed Task Receipt, block same-owner accounts, assign 0 weight to zero-history
            burners, and slash staked trust on failed verification.
          </p>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 space-y-1.5">
          <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            Bonus: Just-in-Time permission leases
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
            Inspired by zero-trust workload identity (SPIFFE/OAuth), agents receive short-lived,
            task-bound leases (e.g., <code className="font-mono text-mono-xs">write:patch</code> for
            one task ID only) that auto-expire on completion or revoke immediately on Kill Switch.
          </p>
        </article>

        <article className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 space-y-1.5">
          <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            What we left out &amp; why
          </h3>
          <ul className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted space-y-1 list-disc pl-4">
            <li>No paid LLM APIs or external DBs (zero keys, &lt;50ms execution, offline-safe).</li>
            <li>No user login wall so judges can interact with every control immediately.</li>
            <li>
              Honest Sybil limit: patient cross-org collusion over weeks would require graph-level
              EigenTrust in production.
            </li>
          </ul>
        </article>
      </section>

      {/* CLI Commands */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 space-y-3">
        <h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
          <Terminal className="w-4 h-4 text-light-primary dark:text-dark-primary" /> Run everything
          yourself (CLI)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {CLI_COMMANDS.map((item) => (
            <div
              key={item.cmd}
              className="rounded-[6px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  {item.label}
                </p>
                <code className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface block truncate">
                  {item.cmd}
                </code>
              </div>
              <button
                type="button"
                onClick={() => copy(item.cmd)}
                className="p-1.5 rounded-[4px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated shrink-0"
                title="Copy command"
              >
                {copiedCmd === item.cmd ? (
                  <Check className="w-3.5 h-3.5 text-light-success dark:text-dark-success" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-light-on-surface-muted dark:text-dark-on-surface-muted" />
                )}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
