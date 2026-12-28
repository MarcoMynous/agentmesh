"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  List,
  Search,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import {
  DOC_ARTICLES,
  DOC_CATEGORIES,
  JUDGE_WALKTHROUGH_STEPS,
  type DocArticle,
  type DocSectionBlock,
} from "./docsData";

function renderInlineCode(text: string): React.ReactNode {
  // Renders **bold** and `inline code` cleanly without unsafe HTML
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-light-on-surface dark:text-dark-on-surface">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code
          key={i}
          className="font-mono text-[12px] px-1.5 py-0.5 rounded-[4px] bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-surface dark:text-dark-on-surface"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function CollaborationArchitectureDiagram() {
  const nodes = [
    {
      step: "1",
      title: "Atlas (Initiator)",
      sub: "Audits fixture · Gemini 2.5 Flash / Fixture",
      accent: "border-light-primary dark:border-dark-primary",
    },
    {
      step: "2",
      title: "DiscoveryService",
      sub: "40% Cap · 35% Rep · 15% Exp · 10% Avail",
      accent: "border-light-border dark:border-dark-border",
    },
    {
      step: "3",
      title: "PolicyService & JIT Lease",
      sub: "Human approval gate · TTL · stop_generation",
      accent: "border-light-warning dark:border-dark-warning",
    },
    {
      step: "4",
      title: "Nova (Executor)",
      sub: "Zod-validated policy spec · Ed25519 signed",
      accent: "border-light-primary dark:border-dark-primary",
    },
    {
      step: "5",
      title: "Vex (Independent Verifier)",
      sub: "26 behavioral vectors · verifier !== worker",
      accent: "border-light-success dark:border-dark-success",
    },
    {
      step: "6",
      title: "Receipts, Trust & Audit",
      sub: "Unique receipt · Q/R/E/P update · Lease revoked · SHA-256 chain",
      accent: "border-light-success dark:border-dark-success",
    },
  ];

  return (
    <div className="rounded-[8px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="font-mono text-[11px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
          Architecture — Three-Agent Collaboration &amp; Trust Pipeline
        </span>
        <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary">
          All steps persisted &amp; scoped by session_id
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {nodes.map((n) => (
          <div
            key={n.step}
            className={`rounded-[6px] border ${n.accent} bg-light-surface dark:bg-dark-surface p-3 space-y-1`}
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-light-surface-secondary dark:bg-dark-surface-elevated font-mono text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {n.step}
              </span>
              <span className="font-label text-label-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                {n.title}
              </span>
            </div>
            <p className="font-body text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
              {n.sub}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DocsPortal() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedSlug = searchParams.get("article") ?? "judge-walkthrough";

  const [query, setQuery] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  const activeIndex = useMemo(() => {
    const idx = DOC_ARTICLES.findIndex((a) => a.slug === requestedSlug);
    return idx >= 0 ? idx : 0;
  }, [requestedSlug]);

  const activeArticle: DocArticle = DOC_ARTICLES[activeIndex];
  const prevArticle = activeIndex > 0 ? DOC_ARTICLES[activeIndex - 1] : null;
  const nextArticle =
    activeIndex < DOC_ARTICLES.length - 1 ? DOC_ARTICLES[activeIndex + 1] : null;

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_ARTICLES;
    return DOC_ARTICLES.filter((a) => {
      const haystack = [
        a.title,
        a.category,
        a.summary,
        ...a.keywords,
        ...a.sections.map((s) => s.heading),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query]);

  const groupedNav = useMemo(() => {
    return DOC_CATEGORIES.map((category) => ({
      category,
      items: filteredArticles.filter((a) => a.category === category),
    })).filter((g) => g.items.length > 0);
  }, [filteredArticles]);

  const tocItems = useMemo(() => {
    if (activeArticle.slug === "judge-walkthrough") {
      return [
        { id: "how-to-evaluate", label: "How to evaluate AgentMesh" },
        ...JUDGE_WALKTHROUGH_STEPS.map((s) => ({
          id: `judge-step-${s.step}`,
          label: `${s.step}. ${s.title}`,
        })),
      ];
    }
    return activeArticle.sections.map((s) => ({ id: s.id, label: s.heading }));
  }, [activeArticle]);

  function selectArticle(slug: string) {
    setMobileNavOpen(false);
    router.push(`/docs?article=${encodeURIComponent(slug)}`);
  }

  function copyCode(id: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  }

  function toggleJudgeStep(step: number) {
    setCheckedSteps((prev) => ({ ...prev, [step]: !prev[step] }));
  }

  const completedJudgeCount = Object.values(checkedSteps).filter(Boolean).length;

  const renderSectionBlock = (sec: DocSectionBlock) => (
    <section key={sec.id} id={sec.id} className="scroll-mt-6 space-y-3">
      <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface border-b border-light-border dark:border-dark-border pb-2">
        {sec.heading}
      </h2>

      {sec.paragraphs?.map((p, idx) => (
        <p
          key={idx}
          className="font-body text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted leading-relaxed"
        >
          {renderInlineCode(p)}
        </p>
      ))}

      {sec.bullets && (
        <ul className="space-y-1.5 pl-5 list-disc text-body-md text-light-on-neutral-container dark:text-dark-on-surface-muted">
          {sec.bullets.map((b, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineCode(b)}
            </li>
          ))}
        </ul>
      )}

      {sec.diagram === "collaboration-architecture" && <CollaborationArchitectureDiagram />}

      {sec.table && (
        <div className="overflow-x-auto rounded-[8px] border border-light-border dark:border-dark-border">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-light-surface-secondary dark:bg-dark-surface-elevated border-b border-light-border dark:border-dark-border">
                {sec.table.headers.map((h) => (
                  <th
                    key={h}
                    className="px-3.5 py-2.5 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-border dark:divide-dark-border bg-light-surface dark:bg-dark-surface">
              {sec.table.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3.5 py-2.5 font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted align-top"
                    >
                      {renderInlineCode(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sec.code && (
        <div className="rounded-[8px] border border-light-border dark:border-dark-border overflow-hidden bg-[#111214] text-[#F4F4F5]">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[#303238] bg-[#1A1C20]">
            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="w-3.5 h-3.5 text-[#818CF8] shrink-0" />
              <span className="font-mono text-[11px] text-[#9CA3AF] truncate">
                {sec.code.label ?? sec.code.language}
              </span>
            </div>
            {sec.code.copyable && (
              <button
                type="button"
                onClick={() => copyCode(`${activeArticle.slug}-${sec.id}`, sec.code!.content)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#303238] bg-[#25272D] text-[11px] font-label text-[#F4F4F5] hover:border-[#818CF8] transition-colors shrink-0"
              >
                {copiedId === `${activeArticle.slug}-${sec.id}` ? (
                  <>
                    <Check className="w-3 h-3 text-[#34D399]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
          </div>
          <pre className="p-4 overflow-x-auto font-mono text-[12.5px] leading-relaxed text-[#E5E7EB]">
            <code>{sec.code.content}</code>
          </pre>
        </div>
      )}

      {sec.callout && (
        <div
          className={`rounded-[8px] border p-4 space-y-1 ${
            sec.callout.tone === "warning"
              ? "border-light-warning/40 dark:border-dark-warning/40 bg-light-warning-container dark:bg-dark-warning-container"
              : sec.callout.tone === "success"
                ? "border-light-success/40 dark:border-dark-success/40 bg-light-success-container dark:bg-dark-success-container"
                : "border-light-primary/30 dark:border-dark-primary/30 bg-light-primary-container dark:bg-dark-primary-container"
          }`}
        >
          <p className="font-label text-label-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
            {sec.callout.title}
          </p>
          <p className="font-body text-body-sm text-light-on-neutral-container dark:text-dark-on-surface-muted leading-relaxed">
            {renderInlineCode(sec.callout.body)}
          </p>
        </div>
      )}

      {sec.cta && (
        <div className="pt-1">
          <Link
            href={sec.cta.href}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 transition-opacity"
          >
            <span>{sec.cta.label}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </section>
  );

  const sidebarContent = (
    <div className="flex flex-col gap-4">
      {/* Prominent Start Judge Walkthrough Button */}
      <button
        type="button"
        onClick={() => selectArticle("judge-walkthrough")}
        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-full font-label text-label-sm transition-colors ${
          activeArticle.slug === "judge-walkthrough"
            ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
            : "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container hover:opacity-90"
        }`}
      >
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Start Judge Walkthrough</span>
        </span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
      </button>

      {/* Searchable Documentation Input */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-light-on-surface-muted dark:text-dark-on-surface-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search docs…"
          aria-label="Search documentation"
          className="w-full pl-8 pr-7 py-1.5 rounded-[6px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-muted focus:outline-none focus:ring-2 focus:ring-light-primary/40"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-light-on-surface-muted hover:text-light-on-surface"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Grouped Navigation Tree */}
      <nav aria-label="Documentation sections" className="space-y-4">
        {groupedNav.length === 0 ? (
          <p className="text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted px-2">
            No articles match &ldquo;{query}&rdquo;.
          </p>
        ) : (
          groupedNav.map((group) => (
            <div key={group.category} className="space-y-1">
              <p className="px-2 font-mono text-[10.5px] uppercase tracking-wider text-light-on-surface-muted dark:text-dark-on-surface-muted">
                {group.category}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = item.slug === activeArticle.slug;
                  return (
                    <li key={item.slug}>
                      <button
                        type="button"
                        onClick={() => selectArticle(item.slug)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-[6px] text-[13px] transition-colors ${
                          isActive
                            ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-medium"
                            : "text-light-on-neutral-container dark:text-dark-on-surface-muted hover:bg-light-surface-secondary dark:hover:bg-dark-surface-elevated hover:text-light-on-surface dark:hover:text-dark-on-surface"
                        }`}
                      >
                        {item.title}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </nav>
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Mobile Documentation Menu Toggle */}
      <div className="lg:hidden flex items-center justify-between gap-2 rounded-[8px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" />
          <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate">
            {activeArticle.category} / {activeArticle.title}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-light-border dark:border-dark-border text-label-sm text-light-on-surface dark:text-dark-on-surface shrink-0"
        >
          <span>{mobileNavOpen ? "Close" : "Menu"}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${mobileNavOpen ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {mobileNavOpen && (
        <div className="lg:hidden rounded-[8px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4">
          {sidebarContent}
        </div>
      )}

      {/* 3-Column Documentation Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Documentation Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 sticky top-0 max-h-[calc(100vh-110px)] overflow-y-auto custom-scroll pr-2">
          {sidebarContent}
        </aside>

        {/* Central Reading Area */}
        <article className="lg:col-span-9 xl:col-span-7 min-w-0 rounded-[8px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5 sm:p-7 space-y-7">
          <header className="space-y-2 border-b border-light-border dark:border-dark-border pb-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-mono text-[11px] uppercase tracking-wider text-light-primary dark:text-dark-primary">
                {activeArticle.category}
              </span>
              <span className="font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                Article {activeIndex + 1} of {DOC_ARTICLES.length}
              </span>
            </div>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              {activeArticle.title}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted leading-relaxed">
              {activeArticle.summary}
            </p>
          </header>

          {/* Standard Sections */}
          <div className="space-y-7">
            {activeArticle.sections.map((sec) => renderSectionBlock(sec))}
          </div>

          {/* 12-Step Interactive Judge Guide (when activeArticle is judge-walkthrough) */}
          {activeArticle.slug === "judge-walkthrough" && (
            <section className="space-y-4 pt-2">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    12-Step Live Evaluation Checklist
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                    Track your progress as you verify each requirement directly against the deployed application.
                  </p>
                </div>
                <span className="font-mono text-mono-xs px-2.5 py-1 rounded-full bg-light-surface-secondary dark:bg-dark-surface-elevated text-light-on-surface dark:text-dark-on-surface">
                  {completedJudgeCount} / {JUDGE_WALKTHROUGH_STEPS.length} checked
                </span>
              </div>

              <ol className="space-y-3">
                {JUDGE_WALKTHROUGH_STEPS.map((s) => {
                  const checked = Boolean(checkedSteps[s.step]);
                  return (
                    <li
                      key={s.step}
                      id={`judge-step-${s.step}`}
                      className="scroll-mt-6 rounded-[8px] border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => toggleJudgeStep(s.step)}
                          className="flex items-start gap-2.5 text-left group"
                        >
                          {checked ? (
                            <CheckCircle2 className="w-5 h-5 text-light-success dark:text-dark-success shrink-0 mt-0.5" />
                          ) : (
                            <Circle className="w-5 h-5 text-light-on-surface-muted dark:text-dark-on-surface-muted group-hover:text-light-primary shrink-0 mt-0.5" />
                          )}
                          <div>
                            <span className="font-mono text-[11px] text-light-primary dark:text-dark-primary">
                              STEP {s.step} OF {JUDGE_WALKTHROUGH_STEPS.length}
                            </span>
                            <h3 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
                              {s.title}
                            </h3>
                          </div>
                        </button>
                        <Link
                          href={s.route}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 shrink-0"
                        >
                          <span>{s.cta}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>

                      <div className="pl-7 space-y-1.5 text-body-sm">
                        <p className="text-light-on-neutral-container dark:text-dark-on-surface-muted">
                          <strong className="text-light-on-surface dark:text-dark-on-surface">
                            Action:{" "}
                          </strong>
                          {renderInlineCode(s.action)}
                        </p>
                        <p className="text-light-on-neutral-container dark:text-dark-on-surface-muted">
                          <strong className="text-light-on-surface dark:text-dark-on-surface">
                            Expected outcome:{" "}
                          </strong>
                          {renderInlineCode(s.expectedOutcome)}
                        </p>
                        <p className="text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                          Next: {s.nextStepHint}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {/* Previous / Next Article Navigation */}
          <footer className="pt-6 border-t border-light-border dark:border-dark-border grid grid-cols-1 sm:grid-cols-2 gap-3">
            {prevArticle ? (
              <button
                type="button"
                onClick={() => selectArticle(prevArticle.slug)}
                className="flex flex-col items-start gap-1 p-3.5 rounded-[8px] border border-light-border dark:border-dark-border hover:bg-light-canvas dark:hover:bg-dark-canvas transition-colors text-left"
              >
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  <ArrowLeft className="w-3 h-3" />
                  Previous
                </span>
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {prevArticle.title}
                </span>
              </button>
            ) : (
              <div />
            )}

            {nextArticle ? (
              <button
                type="button"
                onClick={() => selectArticle(nextArticle.slug)}
                className="flex flex-col items-end gap-1 p-3.5 rounded-[8px] border border-light-border dark:border-dark-border hover:bg-light-canvas dark:hover:bg-dark-canvas transition-colors text-right"
              >
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-light-on-surface-muted dark:text-dark-on-surface-muted">
                  Next
                  <ArrowRight className="w-3 h-3" />
                </span>
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {nextArticle.title}
                </span>
              </button>
            ) : (
              <div />
            )}
          </footer>
        </article>

        {/* Right "On This Page" Table of Contents */}
        <aside className="hidden xl:block xl:col-span-2 sticky top-0 max-h-[calc(100vh-110px)] overflow-y-auto custom-scroll">
          <div className="space-y-2.5 pl-2 border-l border-light-border dark:border-dark-border">
            <div className="flex items-center gap-1.5 text-light-on-surface dark:text-dark-on-surface">
              <List className="w-3.5 h-3.5" />
              <span className="font-mono text-[11px] uppercase tracking-wider">On this page</span>
            </div>
            <ul className="space-y-1.5">
              {tocItems.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="block text-[12px] text-light-on-surface-muted dark:text-dark-on-surface-muted hover:text-light-primary dark:hover:text-dark-primary transition-colors leading-snug"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
