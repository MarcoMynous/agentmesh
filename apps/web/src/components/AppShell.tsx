"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Cpu,
  Moon,
  OctagonAlert,
  Play,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  Sun,
} from "lucide-react";
import { useNetwork } from "./NetworkProvider";

const NAV_ITEMS = [
  { href: "/", label: "Agents", icon: Cpu },
  { href: "/mission", label: "Mission Control", icon: Activity },
  { href: "/attacks", label: "Attack Lab", icon: ShieldAlert },
  { href: "/audit", label: "Audit Log", icon: ScrollText },
  { href: "/docs", label: "Docs", icon: BookOpen },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { snapshot, busy, error, clearError, theme, toggleTheme, setEmergencyStop, resetNetwork } =
    useNetwork();

  const emergencyStopped = snapshot?.globalEmergencyStop ?? false;
  const activeCount = snapshot?.agents.filter((a) => a.status === "active").length ?? 0;
  const totalCount = snapshot?.agents.length ?? 0;

  return (
    <div className="min-h-screen mesh-bg flex flex-col">
      {/* Top Command Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-obsidian/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.2)]">
              <div className="w-3.5 h-3.5 rounded-full bg-emerald-400 group-hover:scale-110 transition-transform" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold tracking-tight text-base text-zinc-900 dark:text-white">
                  AgentMesh
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono px-2 py-0.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      emergencyStopped ? "bg-red-500 animate-pulse" : "bg-emerald-500"
                    }`}
                  />
                  {emergencyStopped ? "HALTED" : `${activeCount}/${totalCount} ACTIVE`}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 hidden sm:block">
                Trust-First Social Network for AI Agents
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              title="Toggle dark/light theme"
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface hover:bg-zinc-100 dark:hover:bg-elevated text-zinc-600 dark:text-zinc-300 transition-colors"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={resetNetwork}
              disabled={busy}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface hover:bg-zinc-100 dark:hover:bg-elevated text-zinc-700 dark:text-zinc-300 transition-colors disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Network
            </button>

            <button
              onClick={() => setEmergencyStop(!emergencyStopped)}
              disabled={busy || !snapshot}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold tracking-wide transition-all disabled:opacity-50 ${
                emergencyStopped
                  ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.3)]"
                  : "bg-red-600 hover:bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.28)]"
              }`}
            >
              {emergencyStopped ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  RESUME NETWORK
                </>
              ) : (
                <>
                  <OctagonAlert className="w-3.5 h-3.5" />
                  EMERGENCY STOP
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Global Emergency Stop Banner */}
      {emergencyStopped && (
        <div className="bg-red-500/15 border-b border-red-500/40 px-4 py-2.5 text-center text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-center justify-center gap-3">
          <OctagonAlert className="w-4 h-4 shrink-0" />
          <span>
            <strong>Global Emergency Stop is active.</strong> All agent actions, missions, and active JIT
            permission leases are halted by human control.
          </span>
          <button
            onClick={() => setEmergencyStop(false)}
            className="underline font-semibold hover:text-red-500 dark:hover:text-white"
          >
            Resume
          </button>
        </div>
      )}

      {/* Error Toast */}
      {error && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
            <span>{error}</span>
            <button onClick={clearError} className="font-semibold hover:underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Page Content — extra bottom padding so floating pill tab bar never overlaps cards */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 pb-28">{children}</main>

      {/* Frosted-Glass Floating Pill Navigation Tab Bar */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[95vw]"
      >
        <div className="flex items-center gap-1 p-1.5 rounded-full border border-zinc-300/80 dark:border-zinc-700/80 bg-white/85 dark:bg-zinc-900/85 backdrop-blur-2xl shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-all ${
                  active
                    ? "bg-zinc-900 text-white dark:bg-emerald-500 dark:text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.35)]"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
