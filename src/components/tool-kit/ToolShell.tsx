"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronDown, Pin, PinOff } from "lucide-react";
import { ptBR } from "@/i18n/pt-BR";
import { CATEGORIES } from "@/registry/categories";
import type { ToolDefinition } from "@/registry/tools";
import { ToolIcon } from "@/components/icons/ToolIcon";
import { usePreferences } from "@/components/preferences/PreferencesProvider";
import { PrivacyBadge } from "./PrivacyBadge";

interface ToolShellProps {
  tool: ToolDefinition;
  children: React.ReactNode;
}

export function ToolShell({ tool, children }: ToolShellProps) {
  const { prefs, hydrated, togglePinnedTool, recordRecentTool } = usePreferences();
  const category = CATEGORIES[tool.category];
  const pinned = hydrated && prefs.pinnedTools.includes(tool.id);

  useEffect(() => {
    if (hydrated) {
      recordRecentTool(tool.id);
    }
  }, [hydrated, tool.id, recordRecentTool]);

  return (
    <div data-category={tool.category} className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Breadcrumb & actions */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          prefetch={false}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] text-xs font-medium text-[var(--fg-muted)] transition hover:text-[var(--fg)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{ptBR.common.backToHome}</span>
        </Link>

        <div className="flex items-center gap-2">
          <PrivacyBadge compact />
          <button
            type="button"
            onClick={() => togglePinnedTool(tool.id)}
            className={`inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border px-2.5 py-1 text-xs font-medium transition ${
              pinned
                ? "border-[var(--tool-accent)] bg-[rgb(var(--tool-accent-rgb)/0.12)] text-[var(--tool-accent)]"
                : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            }`}
          >
            {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            <span>{pinned ? "Fixada" : "Fixar"}</span>
          </button>
        </div>
      </div>

      {/* Tool Heading */}
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-lg)]"
            style={{
              backgroundColor: "rgb(var(--tool-accent-rgb) / 0.14)",
              color: "var(--tool-accent)",
            }}
          >
            <ToolIcon name={tool.iconName} className="h-6 w-6" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: "rgb(var(--tool-accent-rgb) / 0.12)",
                  color: "var(--tool-accent)",
                }}
              >
                {category.label}
              </span>
              <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                {tool.acceptedExtensions.join(" • ")}
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
              {tool.title}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--fg-muted)]">{tool.description}</p>
          </div>
        </div>
      </header>

      {/* Main Tool Workspace */}
      <section className="space-y-5">{children}</section>

      {/* Mini-FAQ for SEO & User Trust */}
      {tool.seo.faq.length > 0 && (
        <section className="mt-14 border-t border-[var(--border)] pt-8">
          <h2 className="mb-4 text-base font-semibold tracking-tight text-[var(--fg)]">
            {ptBR.common.faqTitle}
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {tool.seo.faq.map((item) => (
              <details
                key={item.question}
                open
                className="group rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-[var(--fg)]">
                  <span>{item.question}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-[var(--fg-subtle)] transition group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-[var(--fg-muted)]">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
