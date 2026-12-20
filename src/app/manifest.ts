import type { MetadataRoute } from "next";
import { ptBR } from "@/i18n/pt-BR";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${ptBR.brand.name} — PDFs, Imagens, Mídia e IA Local`,
    short_name: ptBR.brand.name,
    description: ptBR.brand.privacyPromise,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    lang: "pt-BR",
    background_color: "#09090b",
    theme_color: "#4f46e5",
    categories: ["productivity", "utilities", "photo"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
    shortcuts: [
      {
        name: "Juntar PDFs",
        short_name: "Juntar PDF",
        description: "Combine vários PDFs em um único documento no navegador",
        url: "/pdf/juntar/",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Comprimir Imagens",
        short_name: "Comprimir",
        description: "Reduza o peso de PNG, JPG, WebP e AVIF sem upload",
        url: "/imagem/comprimir/",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Converter Imagens",
        short_name: "Converter",
        description: "Converta fotos HEIC, PNG, JPG e WebP em lote",
        url: "/imagem/converter/",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Remover Fundo com IA",
        short_name: "Remover Fundo",
        description: "Recorte imagens com IA rodando localmente no navegador",
        url: "/ia/remover-fundo/",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
