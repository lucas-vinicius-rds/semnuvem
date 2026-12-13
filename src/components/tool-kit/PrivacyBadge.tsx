import React from "react";
import { ShieldCheck } from "lucide-react";
import { ptBR } from "@/i18n/pt-BR";

export function PrivacyBadge({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 font-medium text-emerald-700 dark:text-emerald-300 ${
        compact ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs"
      }`}
    >
      <ShieldCheck className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      <span>{compact ? ptBR.brand.privacyBadgeShort : ptBR.brand.privacyBadge}</span>
    </div>
  );
}
