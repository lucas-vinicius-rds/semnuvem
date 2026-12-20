import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { PREFERENCES_INIT_SCRIPT } from "@/lib/preferences";
import { PreferencesProvider } from "@/components/preferences/PreferencesProvider";
import { PwaProvider } from "@/components/pwa/PwaProvider";
import { BackgroundLayer } from "@/components/preferences/BackgroundLayer";
import { AppearanceDrawer } from "@/components/preferences/AppearanceDrawer";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ptBR } from "@/i18n/pt-BR";
import { SITE_URL } from "@/lib/seo";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${ptBR.brand.name} — Canivete Suíço de PDFs e Imagens 100% no Navegador`,
    template: `%s | ${ptBR.brand.name}`,
  },
  description:
    "Junte, organize e divida PDFs, converta fotos HEIC/PNG/JPG/WebP e comprima imagens 100% no seu navegador. Sem upload, sem cadastro e privacidade total.",
  applicationName: ptBR.brand.name,
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: ptBR.brand.name,
    statusBarStyle: "default",
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: ptBR.brand.name,
    title: `${ptBR.brand.name} — PDFs e Imagens 100% no Navegador`,
    description: ptBR.brand.privacyPromise,
  },
  twitter: {
    card: "summary_large_image",
    title: `${ptBR.brand.name} — PDFs e Imagens 100% no Navegador`,
    description: ptBR.brand.privacyPromise,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFERENCES_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <PreferencesProvider>
          <PwaProvider>
            <BackgroundLayer />
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <SiteFooter />
            <AppearanceDrawer />
          </PwaProvider>
        </PreferencesProvider>
        <Analytics />
      </body>
    </html>
  );
}
