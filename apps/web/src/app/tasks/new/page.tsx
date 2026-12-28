"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Database,
  Info,
  Play,
  ShieldCheck,
} from "lucide-react";
import { ensureSandboxSession } from "@/lib/useLiveSandbox";

const CAPABILITY_OPTIONS = [
  "fix-bugs",
  "audit-security",
  "scan-code",
  "verify-fixes",
  "coordinate",
];

export default function NewTaskPage() {
  const router = useRouter();
  const [title, setTitle] = useState("Repository Security & Boundary Audit");
  const [description, setDescription] = useState(
    "Audit authPolicy.ts, rateLimiter.ts, and configValidator.ts, remediate all 4 security defects under a scoped JIT permission lease, and pass 26-vector independent behavioral verification."
  );
  const [selectedCaps, setSelectedCaps] = useState<string[]>([
    "fix-bugs",
    "audit-security",
  ]);
  const [requireApproval, setRequireApproval] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleCap(cap: string) {
    setSelectedCaps((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedCaps.length === 0) {
      setError("Select at least one required capability.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await ensureSandboxSession();
      await fetch("/api/v1/sessions/seed", { method: "POST", credentials: "include" });

      const createRes = await fetch("/api/v1/tasks", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          requiredCapabilities: selectedCaps,
        }),
      });
      if (!createRes.ok) {
        const b = (await createRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(b.error ?? `Failed to create task (${createRes.status})`);
      }
      const { task } = (await createRes.json()) as { task: { id: string } };

      const runRes = await fetch(`/api/v1/tasks/${task.id}/run`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestedMode: "auto",
          requireHumanApproval: requireApproval,
        }),
      });
      const runBody = (await runRes.json().catch(() => ({}))) as {
        workspaceId?: string;
        error?: string;
      };

      if (runBody.workspaceId) {
        router.push(`/workspaces/${runBody.workspaceId}`);
      } else {
        router.push(`/tasks/${task.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create and launch task.");
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1.5 text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Tasks
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Create Collaboration Task
          </h1>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container">
            <Database className="w-3 h-3" />
            PostgreSQL Persisted
          </span>
        </div>
        <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
          Publish a task to your isolated sandbox session. Atlas will run weighted partner discovery to assign an executor and independent verifier.
        </p>
      </div>

      {/* Honest MVP Execution Scope Notice */}
      <div className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface-secondary dark:bg-dark-surface-elevated p-4 flex items-start gap-3 text-body-sm">
        <Info className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0 mt-0.5" />
        <p className="text-light-on-surface-muted dark:text-dark-on-surface-muted">
          <strong>MVP Execution Boundary:</strong> To prevent arbitrary untrusted code execution on public infrastructure, tasks execute against the validated{" "}
          <code className="font-mono text-[12px]">fixtures/repository-audit</code> behavioral harness (26 test vectors). Open multi-bidder applications and arbitrary shell execution are intentionally excluded from this release.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-light-danger/40 bg-light-danger-container dark:bg-dark-danger-container p-3.5 text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-lg border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <label className="block text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
            Task Objective / Title
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas text-body-sm text-light-on-surface dark:text-dark-on-surface"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
            Deliverables &amp; Acceptance Criteria
          </label>
          <textarea
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-DEFAULT border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas text-body-sm text-light-on-surface dark:text-dark-on-surface"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-label-sm font-medium text-light-on-surface dark:text-dark-on-surface">
            Required Capabilities (Weighted Discovery 40% weight)
          </label>
          <div className="flex flex-wrap gap-2">
            {CAPABILITY_OPTIONS.map((cap) => {
              const active = selectedCaps.includes(cap);
              return (
                <button
                  key={cap}
                  type="button"
                  onClick={() => toggleCap(cap)}
                  className={`px-3 py-1.5 rounded-full font-mono text-[12px] border transition-colors ${
                    active
                      ? "border-light-primary bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                      : "border-light-border dark:border-dark-border text-light-on-surface-muted"
                  }`}
                >
                  {cap}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-DEFAULT border border-light-border dark:border-dark-border p-4 space-y-2">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={requireApproval}
              onChange={(e) => setRequireApproval(e.target.checked)}
              className="mt-1 rounded border-light-border"
            />
            <div className="text-body-sm">
              <p className="font-medium text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-light-primary dark:text-dark-primary" />
                Require Human Approval Gate for JIT Permission Lease (Recommended)
              </p>
              <p className="text-light-on-surface-muted dark:text-dark-on-surface-muted text-[12px]">
                Pauses at Stage 4/6 until you explicitly approve or deny the executor&apos;s temporary{" "}
                <code className="font-mono">write:patch</code> lease on{" "}
                <code className="font-mono">fixtures/repository-audit</code>.
              </p>
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <Link
            href="/tasks"
            className="px-4 py-2 rounded-full border border-light-border dark:border-dark-border text-label-sm"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-label-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {submitting ? "Creating & Launching…" : "Create & Launch Mission"}
          </button>
        </div>
      </form>
    </div>
  );
}
