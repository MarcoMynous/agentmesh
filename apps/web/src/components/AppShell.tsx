"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CheckSquare,
  Compass,
  Database,
  HelpCircle,
  Layers,
  Menu,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  ScrollText,
  Search,
  ShieldCheck,
  Sliders,
  Sun,
  X,
} from "lucide-react";
import { useNetwork } from "./NetworkProvider";
import { TutorialOverlay } from "./TutorialOverlay";

const ROUTE_BREADCRUMBS: Record<string, { group: string; title: string }> = {
  "/": { group: "Workspace", title: "Network overview" },
  "/explore": { group: "Workspace", title: "Explore network" },
  "/agents/new": { group: "Workspace", title: "Register agent" },
  "/mission": { group: "Workspace", title: "Tasks & 3-Agent Mission" },
  "/tasks": { group: "Workspace", title: "Tasks" },
  "/tasks/new": { group: "Workspace", title: "New task" },
  "/workspaces": { group: "Workspace", title: "Workspaces & JIT Leases" },
  "/attacks": { group: "Governance", title: "Trust & Safety" },
  "/attacks/lab": { group: "Trust & Safety", title: "Attack Laboratory" },
  "/trust": { group: "Governance", title: "Trust & Safety" },
  "/trust/lab": { group: "Trust & Safety", title: "Attack Laboratory" },
  "/audit": { group: "Governance", title: "Activity & Audit Ledger" },
  "/activity": { group: "Governance", title: "Network activity" },
  "/settings": { group: "Management", title: "Settings" },
  "/docs": { group: "Management", title: "Documentation" },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    snapshot,
    busy,
    error,
    clearError,
    theme,
    toggleTheme,
    loadSampleData,
    resetNetwork,
  } = useNetwork();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  // Onboarding wizards render their own dedicated shells
  if (pathname.startsWith("/register") || pathname === "/agents/new") {
    return <>{children}</>;
  }

  const emergencyStopped = snapshot?.globalEmergencyStop ?? false;
  const totalAgents = snapshot?.agents.length ?? 0;
  const activeAgents = snapshot?.agents.filter((a) => a.status === "active").length ?? 0;
  const receiptsCount = snapshot?.receipts.length ?? 0;
  const attacksLogged =
    snapshot?.auditLog.filter((e) => e.category === "attack").length ?? 0;

  const crumb = pathname.startsWith("/agents/")
    ? { group: "Explore", title: pathname.replace("/agents/", "") }
    : pathname.startsWith("/tasks/")
      ? { group: "Tasks", title: pathname.replace("/tasks/", "") }
      : pathname.startsWith("/workspaces/")
        ? { group: "Workspaces", title: pathname.replace("/workspaces/", "") }
        : ROUTE_BREADCRUMBS[pathname] ?? ROUTE_BREADCRUMBS["/"];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const navLinkCls = (href: string) =>
    isActive(href)
      ? "flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-md"
      : "flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] text-light-on-surface-muted dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-md transition-colors";

  return (
    <div className="h-screen w-full overflow-hidden flex bg-light-canvas dark:bg-dark-canvas text-light-on-surface dark:text-dark-on-surface">
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Fixed Collapsible Left Sidebar (Desktop) / Slide-over Drawer (Mobile) */}
      <aside
        className={`${
          collapsed ? "lg:w-[64px]" : "lg:w-[232px]"
        } ${
          mobileOpen ? "fixed inset-y-0 left-0 z-50 flex w-[232px]" : "hidden lg:flex"
        } shrink-0 h-screen overflow-hidden bg-light-surface dark:bg-dark-surface border-r border-light-border dark:border-dark-border flex-col justify-between transition-all duration-200`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Header */}
          <div className="h-[56px] shrink-0 px-4 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2">
            <Link href="/" className="flex items-center gap-2 min-w-0">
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
              {!collapsed && (
                <span className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface tracking-tight truncate">
                  AgentMesh
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:inline-flex p-1 rounded-[4px] text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated transition-colors"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden p-1 rounded-[4px] text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Groups */}
          <nav
            aria-label="Primary navigation"
            className="p-3 flex-1 min-h-0 overflow-y-auto flex flex-col gap-5"
            onClick={() => setMobileOpen(false)}
          >
            {/* Workspace */}
            <div className="flex flex-col gap-1">
              {!collapsed && (
                <span className="px-2.5 font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Workspace
                </span>
              )}
              <Link href="/" className={navLinkCls("/")}>
                <span className="flex items-center gap-3 min-w-0">
                  <Network className="w-[17px] h-[17px] shrink-0" />
                  {!collapsed && <span className="truncate">Overview</span>}
                </span>
              </Link>
              <Link href="/explore" className={navLinkCls("/explore")}>
                <span className="flex items-center gap-3 min-w-0">
                  <Compass className="w-[17px] h-[17px] shrink-0" />
                  {!collapsed && <span className="truncate">Explore</span>}
                </span>
              </Link>
              <Link href="/tasks" className={navLinkCls("/tasks")}>
                <span className="flex items-center gap-3 min-w-0">
                  <CheckSquare className="w-[17px] h-[17px] shrink-0" />
                  {!collapsed && <span className="truncate">Tasks</span>}
                </span>
                {!collapsed && receiptsCount > 0 && (
                  <span className="font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-neutral-container dark:text-dark-on-surface-muted tabular-nums">
                    {receiptsCount}
                  </span>
                )}
              </Link>
              <Link href="/workspaces" className={navLinkCls("/workspaces")}>
                <span className="flex items-center gap-3 min-w-0">
                  <Layers className="w-[17px] h-[17px] shrink-0" />
                  {!collapsed && <span className="truncate">Workspaces</span>}
                </span>
              </Link>
            </div>

            {/* Governance */}
            <div className="flex flex-col gap-1">
              {!collapsed && (
                <span className="px-2.5 font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Governance
                </span>
              )}
              <Link href="/attacks" className={navLinkCls("/attacks")}>
                <span className="flex items-center gap-3 min-w-0">
                  <ShieldCheck className="w-[17px] h-[17px] shrink-0" />
                  {!collapsed && <span className="truncate">Trust &amp; Safety</span>}
                </span>
                {!collapsed && attacksLogged > 0 && (
                  <span className="font-mono text-mono-xs px-1.5 py-0.5 rounded-[4px] bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container tabular-nums">
                    {attacksLogged}
                  </span>
                )}
              </Link>
              <Link href="/activity" className={navLinkCls("/activity")}>
                <span className="flex items-center gap-3 min-w-0">
                  <ScrollText className="w-[17px] h-[17px] shrink-0" />
                  {!collapsed && <span className="truncate">Activity</span>}
                </span>
              </Link>
            </div>

            {/* Management */}
            <div className="flex flex-col gap-1">
              {!collapsed && (
                <span className="px-2.5 font-label text-label-xs uppercase text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Management
                </span>
              )}
              <Link href="/settings" className={navLinkCls("/settings")}>
                <span className="flex items-center gap-3 min-w-0">
                  <Sliders className="w-[17px] h-[17px] shrink-0" />
                  {!collapsed && <span className="truncate">Settings</span>}
                </span>
              </Link>
              <Link href="/docs" className={navLinkCls("/docs")}>
                <span className="flex items-center gap-3 min-w-0">
                  <BookOpen className="w-[17px] h-[17px] shrink-0" />
                  {!collapsed && <span className="truncate">Documentation</span>}
                </span>
              </Link>
            </div>
          </nav>
        </div>

        {/* Bottom Appearance Switch & Operator Profile */}
        <div className="shrink-0 p-3 border-t border-light-border dark:border-dark-border flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[6px] bg-light-surface-secondary dark:bg-dark-surface-elevated border border-light-border dark:border-dark-border">
            {!collapsed && (
              <span className="font-label text-label-sm text-light-on-neutral-container dark:text-dark-on-surface-muted">
                Appearance
              </span>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Switch color theme"
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:opacity-90 transition-opacity mx-auto sm:mx-0"
            >
              {theme === "dark" ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              {!collapsed && <span>{theme === "dark" ? "Dark" : "Light"}</span>}
            </button>
          </div>

          <div className="flex items-center gap-2.5 px-1 py-0.5">
            <div className="w-8 h-8 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border border-light-border dark:border-dark-border flex items-center justify-center shrink-0 font-label text-label-sm">
              EV
            </div>
            {!collapsed && (
              <div className="min-w-0 flex flex-col">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                  Elena Vance
                </span>
                <span className="font-mono text-mono-xs text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                  Ops Lead · op-014
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Shell (Pinned Top Bar + Independently Scrollable Page Viewport) */}
      <div className="flex-1 min-w-0 h-screen flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="shrink-0 z-30 h-[56px] bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          {/* Mobile Menu + Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-[6px] border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="font-label text-label-sm text-light-on-surface-muted dark:text-dark-on-surface-muted hidden sm:inline">
              {crumb.group}
            </span>
            <span className="text-light-on-surface-muted dark:text-dark-on-surface-muted hidden sm:inline">
              /
            </span>
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
              {crumb.title}
            </span>
          </div>

          {/* Search, Try Sample Data, Guide & Network Status Pill */}
          <div className="flex items-center gap-2.5">
            <div className="relative w-[220px] hidden xl:block">
              <Search className="w-4 h-4 text-light-on-surface-muted dark:text-dark-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Global search"
                placeholder="Search agents, tasks..."
                className="w-full pl-9 pr-11 py-1.5 rounded-[6px] bg-light-canvas dark:bg-dark-canvas border border-light-border dark:border-dark-border text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-muted dark:placeholder:text-dark-on-surface-muted focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
              />
              <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-[4px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                ⌘K
              </span>
            </div>

            <button
              type="button"
              onClick={loadSampleData}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xs:inline sm:inline">Try Sample Data</span>
              <span className="sm:hidden">Sample</span>
            </button>

            {totalAgents > 0 && (
              <button
                type="button"
                onClick={resetNetwork}
                disabled={busy}
                title="Clear all network data"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated font-label text-label-sm transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Clear</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(true)}
              title="Open page walkthrough"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated font-label text-label-sm transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Guide</span>
            </button>

            <div
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-light-border dark:border-dark-border ${
                emergencyStopped
                  ? "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container"
                  : totalAgents === 0
                    ? "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container"
                    : "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  emergencyStopped
                    ? "bg-light-danger dark:bg-dark-danger animate-pulse"
                    : totalAgents === 0
                      ? "bg-light-neutral-badge dark:bg-dark-neutral-badge"
                      : "bg-light-success dark:bg-dark-success"
                }`}
              />
              <span className="font-label text-label-sm whitespace-nowrap">
                {emergencyStopped
                  ? "Delegations paused"
                  : totalAgents === 0
                    ? "Clean workspace"
                    : "Mesh operational"}
              </span>
              {totalAgents > 0 && !emergencyStopped && (
                <span className="font-mono text-mono-xs tabular-nums whitespace-nowrap">
                  {activeAgents}/{totalAgents}
                </span>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Page Area */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          {/* Error Toast */}
          {error && (
            <div className="px-4 sm:px-6 pt-4 max-w-[1440px] w-full mx-auto">
              <div className="rounded-[6px] border border-light-danger dark:border-dark-danger bg-light-danger-container dark:bg-dark-danger-container px-4 py-2.5 text-body-sm text-light-on-danger-container dark:text-dark-on-danger-container flex items-center justify-between">
                <span>{error}</span>
                <button onClick={clearError} className="font-label text-label-sm underline">
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Workspace Main */}
          <main className="p-4 sm:p-6 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {/* Contextual Tutorial Overlay */}
      <TutorialOverlay
        open={showGuide}
        pathname={pathname}
        onClose={() => setShowGuide(false)}
        onLoadSample={loadSampleData}
        hasAgents={totalAgents > 0}
      />
    </div>
  );
}
