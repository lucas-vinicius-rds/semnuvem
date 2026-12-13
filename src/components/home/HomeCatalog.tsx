"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Pin, Search, ShieldCheck, X } from "lucide-react";
import { ptBR } from "@/i18n/pt-BR";
import { CATEGORIES, CATEGORY_ORDER, type ToolCategoryId } from "@/registry/categories";
import { TOOLS_REGISTRY, getToolById, type ToolDefinition } from "@/registry/tools";
import { CategoryIcon } from "@/components/icons/ToolIcon";
import { usePreferences } from "@/components/preferences/PreferencesProvider";
import { ToolCard } from "./ToolCard";

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function HomeCatalog() {
  const { prefs, hydrated, togglePinnedTool, clearRecentTools } = usePreferences();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<ToolCategoryId | "all">("all");
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut Ctrl+K or '/' to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (!isTyping && e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const pinnedTools = useMemo(() => {
    if (!hydrated) return [];
    return prefs.pinnedTools
      .map((id) => getToolById(id))
      .filter((t): t is ToolDefinition => Boolean(t && t.status === "active"));
  }, [hydrated, prefs.pinnedTools]);

  const recentTools = useMemo(() => {
    if (!hydrated) return [];
    return prefs.recentTools
      .map((id) => getToolById(id))
      .filter(
        (t): t is ToolDefinition =>
          Boolean(t && t.status === "active" && !prefs.pinnedTools.includes(t.id))
      );
  }, [hydrated, prefs.recentTools, prefs.pinnedTools]);

  const filteredTools = useMemo(() => {
    const normalizedQuery = normalizeText(query.trim());
    return TOOLS_REGISTRY.filter((tool) => {
      if (activeCategory !== "all" && tool.category !== activeCategory) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = normalizeText(
        [
          tool.title,
          tool.description,
          CATEGORIES[tool.category].label,
          ...tool.keywords,
          ...tool.acceptedExtensions,
        ].join(" ")
      );
      return haystack.includes(normalizedQuery);
    });
  }, [query, activeCategory]);

  const activeCount = useMemo(
    () => TOOLS_REGISTRY.filter((t) => t.status === "active").length,
    []
  );

  const isFiltering = query.trim().length > 0 || activeCategory !== "all";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Hero */}
      <section className="mx-auto max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 text-xs font-medium text-[var(--fg-muted)] shadow-xs">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>{ptBR.home.eyebrow}</span>
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight text-[var(--fg)] sm:text-4xl lg:text-5xl">
          {ptBR.home.heroTitle}{" "}
          <span className="text-[var(--accent)]">{ptBR.home.heroTitleAccent}</span>
        </h1>

        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[var(--fg-muted)] sm:text-base">
          {ptBR.home.heroSubtitle}
        </p>

        {/* Search bar */}
        <div className="mx-auto mt-7 max-w-xl">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--fg-subtle)]" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ptBR.nav.searchPlaceholder}
              aria-label={ptBR.nav.searchPlaceholder}
              className="h-11 w-full rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] pl-10 pr-20 text-sm text-[var(--fg)] shadow-xs outline-none transition placeholder:text-[var(--fg-subtle)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgb(var(--accent-rgb)/0.2)]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 rounded-[var(--radius-sm)] p-1 text-[var(--fg-subtle)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                aria-label={ptBR.home.clearSearch}
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-3 hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--fg-subtle)] sm:inline-block">
                {ptBR.nav.searchShortcut}
              </kbd>
            )}
          </div>
        </div>

        {/* Category pills */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setActiveCategory("all")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              activeCategory === "all"
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            }`}
          >
            <span>{ptBR.home.allCategories}</span>
            <span className="opacity-75">({TOOLS_REGISTRY.length})</span>
          </button>

          {CATEGORY_ORDER.map((catId) => {
            const cat = CATEGORIES[catId];
            const count = TOOLS_REGISTRY.filter((t) => t.category === catId).length;
            const active = activeCategory === catId;
            return (
              <button
                key={catId}
                type="button"
                data-category={catId}
                onClick={() => setActiveCategory(catId)}
                style={
                  active
                    ? {
                        borderColor: "var(--tool-accent)",
                        backgroundColor: "rgb(var(--tool-accent-rgb) / 0.14)",
                        color: "var(--tool-accent)",
                      }
                    : undefined
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "font-semibold"
                    : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                }`}
              >
                <CategoryIcon name={cat.iconName} className="h-3.5 w-3.5" />
                <span>{cat.shortLabel}</span>
                <span className="opacity-65">({count})</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Pinned section */}
      {!isFiltering && pinnedTools.length > 0 && (
        <section style={{ marginTop: "var(--section-gap)" }}>
          <div className="mb-3 flex items-center gap-2">
            <Pin className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              {ptBR.home.pinnedSection}
            </h2>
          </div>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            style={{ gap: "var(--grid-gap)" }}
          >
            {pinnedTools.map((tool) => (
              <ToolCard
                key={`pinned-${tool.id}`}
                tool={tool}
                pinned={true}
                onTogglePin={togglePinnedTool}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recent section */}
      {!isFiltering && recentTools.length > 0 && (
        <section style={{ marginTop: "var(--section-gap)" }}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--fg-muted)]" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                {ptBR.home.recentSection}
              </h2>
            </div>
            <button
              type="button"
              onClick={clearRecentTools}
              className="text-xs text-[var(--fg-subtle)] transition hover:text-[var(--fg)]"
            >
              {ptBR.home.clearRecents}
            </button>
          </div>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            style={{ gap: "var(--grid-gap)" }}
          >
            {recentTools.map((tool) => (
              <ToolCard
                key={`recent-${tool.id}`}
                tool={tool}
                pinned={false}
                onTogglePin={togglePinnedTool}
              />
            ))}
          </div>
        </section>
      )}

      {/* Main Catalog */}
      <section style={{ marginTop: "var(--section-gap)" }}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
            {ptBR.home.catalogSection}
          </h2>
          <span className="text-xs text-[var(--fg-subtle)]">
            {ptBR.home.activeCountLabel(activeCount)}
          </span>
        </div>

        {filteredTools.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border)] bg-[var(--surface-elevated)] p-10 text-center">
            <p className="text-base font-medium text-[var(--fg)]">{ptBR.home.noResultsTitle}</p>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              {ptBR.home.noResultsDescription}
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveCategory("all");
              }}
              className="mt-4 inline-flex items-center rounded-[var(--radius-md)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
            >
              {ptBR.home.clearSearch}
            </button>
          </div>
        ) : (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            style={{ gap: "var(--grid-gap)" }}
          >
            {filteredTools.map((tool) => (
              <ToolCard
                key={tool.id}
                tool={tool}
                pinned={hydrated && prefs.pinnedTools.includes(tool.id)}
                onTogglePin={togglePinnedTool}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
