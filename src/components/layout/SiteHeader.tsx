"use client";

import React from "react";
import Link from "next/link";
import { Layers, Moon, Palette, ShieldCheck, Sun } from "lucide-react";
import { ptBR } from "@/i18n/pt-BR";
import { resolveDarkMode } from "@/lib/preferences";
import { usePreferences } from "@/components/preferences/PreferencesProvider";
import { usePwa } from "@/components/pwa/PwaProvider";

export function SiteHeader() {
  const { prefs, hydrated, setDrawerOpen, updatePrefs } = usePreferences();
  const { updateAvailable } = usePwa();

  const toggleQuickTheme = () => {
    const currentlyDark = resolveDarkMode(prefs.theme);
    updatePrefs({ theme: currentlyDark ? "light" : "dark" });
  };

  const isDark = hydrated ? resolveDarkMode(prefs.theme) : false;

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--header-bg)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          prefetch={false}
          className="group inline-flex items-center gap-2.5 rounded-[var(--radius-md)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm transition-transform group-hover:scale-105">
            <Layers className="h-4 w-4" />
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold tracking-tight text-[var(--fg)]">
              {ptBR.brand.name}
            </span>
            <span className="hidden rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--fg-muted)] sm:inline-flex">
              Local-First
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 md:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{ptBR.brand.privacyBadgeShort}</span>
          </div>

          <button
            type="button"
            onClick={toggleQuickTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            title={isDark ? "Alternar para modo claro" : "Alternar para modo escuro"}
            aria-label={isDark ? "Alternar para modo claro" : "Alternar para modo escuro"}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="relative inline-flex h-9 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{ptBR.nav.customize}</span>
            {updateAvailable && (
              <span
                title="Nova versão offline disponível"
                className="h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-[var(--surface-elevated)]"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
