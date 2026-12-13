import React from "react";
import { ShieldCheck } from "lucide-react";
import { ptBR } from "@/i18n/pt-BR";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-[var(--border)] bg-[var(--bg-subtle)]/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-[var(--fg-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            <strong className="font-semibold text-[var(--fg)]">{ptBR.brand.name}</strong> —{" "}
            {ptBR.footer.localNote}
          </span>
        </div>
        <div className="text-[var(--fg-subtle)]">{ptBR.footer.roadmapNote}</div>
      </div>
    </footer>
  );
}
