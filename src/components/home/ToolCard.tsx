"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Pin, PinOff } from "lucide-react";
import { CATEGORIES } from "@/registry/categories";
import type { ToolDefinition } from "@/registry/tools";
import { ToolIcon } from "@/components/icons/ToolIcon";
import { ptBR } from "@/i18n/pt-BR";

interface ToolCardProps {
  tool: ToolDefinition;
  pinned: boolean;
  onTogglePin: (toolId: ToolDefinition["id"]) => void;
}

export function ToolCard({ tool, pinned, onTogglePin }: ToolCardProps) {
  const category = CATEGORIES[tool.category];
  const isComingSoon = tool.status === "coming-soon";

  const content = (
    <article
      data-category={tool.category}
      style={{ padding: "var(--card-pad)" }}
      className={`group relative flex h-full flex-col justify-between rounded-[var(--radius-lg)] border bg-[var(--surface-elevated)] transition ${
        isComingSoon
          ? "border-dashed border-[var(--border)] opacity-75"
          : "border-[var(--border)] hover:-translate-y-0.5 hover:border-[rgb(var(--tool-accent-rgb)/0.55)] hover:shadow-md"
      }`}
    >
      {/* Top accent bar */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-b-full opacity-0 transition-opacity group-hover:opacity-100"
        style={{ backgroundColor: "var(--tool-accent)" }}
      />

      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] transition-transform group-hover:scale-105"
              style={{
                backgroundColor: "rgb(var(--tool-accent-rgb) / 0.12)",
                color: "var(--tool-accent)",
              }}
            >
              <ToolIcon name={tool.iconName} className="h-5 w-5" />
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: "rgb(var(--tool-accent-rgb) / 0.1)",
                  color: "var(--tool-accent)",
                }}
              >
                {category.shortLabel}
              </span>
              {isComingSoon && (
                <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--fg-muted)]">
                  {ptBR.home.comingSoonBadge}
                </span>
              )}
            </div>
          </div>

          {!isComingSoon && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onTogglePin(tool.id);
              }}
              title={pinned ? ptBR.home.unpinTooltip : ptBR.home.pinTooltip}
              aria-label={pinned ? ptBR.home.unpinTooltip : ptBR.home.pinTooltip}
              className={`relative z-10 rounded-[var(--radius-sm)] p-1.5 transition ${
                pinned
                  ? "bg-[rgb(var(--tool-accent-rgb)/0.14)] text-[var(--tool-accent)]"
                  : "text-[var(--fg-subtle)] opacity-0 hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] group-hover:opacity-100 focus:opacity-100"
              }`}
            >
              {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>

        <h3 className="mt-3.5 flex items-center gap-1.5 text-base font-semibold tracking-tight text-[var(--fg)]">
          <span>{tool.title}</span>
          {!isComingSoon && (
            <ArrowUpRight className="h-4 w-4 text-[var(--fg-subtle)] opacity-0 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--tool-accent)] group-hover:opacity-100" />
          )}
        </h3>

        <p className="mt-1.5 text-sm leading-relaxed text-[var(--fg-muted)]">
          {tool.description}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5 pt-2">
        {tool.capabilities.map((cap) => (
          <span
            key={cap}
            className="rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]"
          >
            {cap}
          </span>
        ))}
      </div>
    </article>
  );

  if (isComingSoon) {
    return <div className="h-full cursor-not-allowed">{content}</div>;
  }

  return (
    <Link
      href={`${tool.slug}/`}
      prefetch={false}
      className="block h-full rounded-[var(--radius-lg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    >
      {content}
    </Link>
  );
}
