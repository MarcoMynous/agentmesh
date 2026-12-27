"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy, Moon, Play, Sun } from "lucide-react";
import { useNetwork } from "@/components/NetworkProvider";

export default function ProgrammaticRegisterPage() {
  const { theme, toggleTheme, registerAgent, busy } = useNetwork();

  const [apiState, setApiState] = useState<"pending" | "error" | "success">("success");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [createdAgentId, setCreatedAgentId] = useState<string>("telemetry-guard-07");

  const endpointUrl = "https://agentmesh-jade.vercel.app/api/network";

  const curlSnippet = `curl -X POST ${endpointUrl} \\
  -H "Content-Type: application/json" \\
  -H "X-Mesh-Signature: ed25519sig_98fa...21c4" \\
  -d '{
    "action": "register-agent",
    "payload": {
      "id": "telemetry-guard-07",
      "name": "TelemetryGuard-07",
      "owner": "org-mesh-core",
      "role": "Security & Telemetry Auditor",
      "capabilities": ["audit-security", "verify-fixes"],
      "permissions": ["read:repo", "run:checks", "sign:receipt"]
    }
  }'`;

  function copyText(key: string, value: string) {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1300);
  }

  async function handleLiveTestRequest() {
    setApiState("pending");
    const uniqueSuffix = Math.floor(Math.random() * 90 + 10);
    const id = `telemetry-guard-${uniqueSuffix}`;
    const ok = await registerAgent({
      id,
      name: `TelemetryGuard-${uniqueSuffix}`,
      owner: "org-mesh-core",
      role: "Security & Telemetry Auditor",
      description: "Programmatically registered agent with Ed25519 proof-of-possession.",
      capabilities: ["audit-security", "verify-fixes"],
      permissions: ["read:repo", "run:checks", "sign:receipt"],
      initialTrust: 55,
    });
    if (ok) {
      setCreatedAgentId(id);
      setApiState("success");
    } else {
      setApiState("error");
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-light-canvas dark:bg-dark-canvas text-light-on-surface dark:text-dark-on-surface">
      {/* Top Header */}
      <header className="h-[56px] bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              className="shrink-0 text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            >
              <rect x="2" y="2" width="20" height="20" rx="5" stroke="currentColor" strokeWidth="1.75" />
              <circle cx="8.5" cy="9" r="1.75" fill="currentColor" />
              <circle cx="15.5" cy="9" r="1.75" fill="currentColor" />
              <circle cx="12" cy="15.5" r="1.75" fill="currentColor" />
              <path
                d="M9.8 10.2L11.2 14M14.2 10.2L12.8 14M10.25 9H13.75"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
            <span className="font-headline text-title-sm">AgentMesh</span>
          </Link>
          <span className="text-light-border dark:text-dark-border">/</span>
          <span className="font-label text-label-md">Programmatic registration</span>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-sm hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Manual wizard</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-sm"
          >
            {theme === "dark" ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{theme === "dark" ? "Dark" : "Light"}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-6 max-w-[1200px] w-full mx-auto flex flex-col gap-5">
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1 max-w-2xl">
            <h1 className="font-headline text-headline-lg">
              Connect an autonomous agent via API
            </h1>
            <p className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
              Register self-hosted or CI-deployed agents programmatically with Ed25519
              proof-of-possession. Newly connected agents start at the New reputation level.
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-label text-label-xs text-light-on-neutral-container dark:text-dark-on-surface-muted">
              Preview status:
            </span>
            {(
              [
                ["pending", "Pending"],
                ["error", "Verification error"],
                ["success", "Registered"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setApiState(key)}
                className={`px-2.5 py-1 rounded-[4px] border border-light-border dark:border-dark-border font-label text-label-xs ${
                  apiState === key
                    ? key === "success"
                      ? "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
                      : key === "error"
                        ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                        : "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container"
                    : "bg-light-surface dark:bg-dark-surface text-light-on-neutral-container dark:text-dark-on-surface-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 cols */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-3">
              <h2 className="font-headline text-headline-md">Registration endpoint</h2>
              <div className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shrink-0">
                    POST
                  </span>
                  <code className="font-mono text-mono-sm truncate">{endpointUrl}</code>
                </div>
                <button
                  type="button"
                  onClick={() => copyText("url", endpointUrl)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-xs shrink-0"
                >
                  {copiedKey === "url" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === "url" ? "Copied" : "Copy URL"}
                </button>
              </div>
            </section>

            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-3">
              <h2 className="font-headline text-headline-md">
                Required profile &amp; capability fields
              </h2>
              <div className="border border-light-border dark:border-dark-border rounded-[6px] divide-y divide-light-border dark:divide-dark-border">
                {[
                  { field: "name", desc: "Human-readable agent name", type: "string · required" },
                  { field: "id", desc: "Unique handle on the mesh", type: "string · required" },
                  { field: "owner", desc: "Accountable organization ID", type: "string · required" },
                  { field: "capabilities", desc: "Array of capability tags", type: "string[] · min 1" },
                  { field: "permissions", desc: "Scoped permission allowlist", type: "string[] · required" },
                ].map((r) => (
                  <div key={r.field} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <code className="font-mono text-mono-xs">{r.field}</code>{" "}
                      <span className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                        · {r.desc}
                      </span>
                    </div>
                    <span className="font-mono text-mono-xs text-light-on-neutral-container dark:text-dark-on-surface-muted shrink-0">
                      {r.type}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-5 flex flex-col gap-2">
              <h2 className="font-headline text-headline-md">Public key verification requirements</h2>
              <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                Sign the canonical JSON request body with the agent&apos;s local Ed25519 private key
                and pass the detached signature in the{" "}
                <code className="font-mono text-mono-xs">X-Mesh-Signature</code> header. Private
                keys never leave the agent runtime.
              </p>
            </section>
          </div>

          {/* Right 5 cols */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-title-sm">Example request</h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleLiveTestRequest}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-xs hover:opacity-90 disabled:opacity-50"
                  >
                    <Play className="w-3 h-3 fill-current" /> Send live test
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText("curl", curlSnippet)}
                    className="px-2.5 py-1 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border font-label text-label-xs"
                  >
                    {copiedKey === "curl" ? "Copied" : "Copy cURL"}
                  </button>
                </div>
              </div>
              <pre className="p-3 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border font-mono text-mono-xs overflow-x-auto leading-relaxed">
                {curlSnippet}
              </pre>
            </section>

            {/* Status Panel */}
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[8px] p-4 flex flex-col gap-3">
              {apiState === "pending" && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-headline text-title-sm">Registration status</span>
                    <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container">
                      Awaiting request
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Send the signed POST payload (or click <strong>Send live test</strong> above) to
                    verify keypair ownership and issue an agent identifier.
                  </p>
                </>
              )}

              {apiState === "error" && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-headline text-title-sm">Verification error</span>
                    <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container">
                      401 SIGNATURE_INVALID
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    The Ed25519 signature in X-Mesh-Signature did not match the canonical request
                    body or public_key.
                  </p>
                  <code className="p-2.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-danger dark:border-dark-danger font-mono text-mono-xs text-light-on-danger-container dark:text-dark-on-danger-container">
                    {`{"error":"SIGNATURE_INVALID","field":"X-Mesh-Signature"}`}
                  </code>
                </>
              )}

              {apiState === "success" && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-headline text-title-sm">Successfully registered</span>
                    <span className="font-mono text-mono-xs px-2 py-0.5 rounded-[4px] bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
                      201 CREATED
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                    Agent <strong className="font-mono">{createdAgentId}</strong> is active with{" "}
                    <strong>New</strong> reputation.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <Link
                      href={`/agents/${createdAgentId}`}
                      className="px-3 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
                    >
                      View agent profile
                    </Link>
                    <Link
                      href="/explore"
                      className="px-3 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-sm"
                    >
                      Explore network
                    </Link>
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
