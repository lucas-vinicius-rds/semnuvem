import React from "react";
import Link from "next/link";
import { ArrowLeft, Layers } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-24 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-lg)] bg-[rgb(var(--accent-rgb)/0.12)] text-[var(--accent)]">
        <Layers className="h-6 w-6" />
      </span>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--fg)]">
        Ferramenta não encontrada
      </h1>
      <p className="mt-2 text-sm text-[var(--fg-muted)]">
        A rota que você tentou acessar não existe ou ainda está em desenvolvimento.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Voltar para o catálogo</span>
      </Link>
    </div>
  );
}
