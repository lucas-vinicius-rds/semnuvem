import Link from "next/link";
import { WifiOff, Home } from "lucide-react";

export const metadata = {
  title: "Você está offline",
  description:
    "Esta página ainda não foi salva no cache offline do SemNuvem. Conecte-se uma vez para deixá-la disponível sem internet.",
};

export default function OfflinePage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-24 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--accent)] shadow-sm">
        <WifiOff className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">
        Página ainda não disponível offline
      </h1>
      <p className="mt-2 text-sm text-[var(--fg-muted)]">
        Você está sem conexão e esta rota ainda não foi visitada neste dispositivo. Volte ao início
        para usar as ferramentas já salvas em cache ou abra o painel Personalizar → App Offline quando
        estiver conectado para baixar todas as páginas antecipadamente.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-[var(--radius-md)] bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-fg)] shadow-sm transition hover:opacity-95"
      >
        <Home className="h-4 w-4" />
        <span>Ir para o catálogo inicial</span>
      </Link>
    </div>
  );
}
