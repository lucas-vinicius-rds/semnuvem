export type ToolCategoryId = "pdf" | "imagem" | "midia" | "ia";

export interface CategoryMeta {
  id: ToolCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
  accentDarkHex: string;
  accentRgb: string;
  accentDarkRgb: string;
  iconName: "FileText" | "Image" | "Film" | "Sparkles";
}

export const CATEGORIES: Record<ToolCategoryId, CategoryMeta> = {
  pdf: {
    id: "pdf",
    label: "PDFs e Documentos",
    shortLabel: "PDF",
    description: "Junte, organize, divida e crie PDFs sem sair do navegador.",
    accentHex: "#e11d48",
    accentDarkHex: "#fb7185",
    accentRgb: "225 29 72",
    accentDarkRgb: "251 113 133",
    iconName: "FileText",
  },
  imagem: {
    id: "imagem",
    label: "Imagens",
    shortLabel: "Imagem",
    description: "Converta em lote (inclusive HEIC) e comprima com controle visual.",
    accentHex: "#0284c7",
    accentDarkHex: "#38bdf8",
    accentRgb: "2 132 199",
    accentDarkRgb: "56 189 248",
    iconName: "Image",
  },
  midia: {
    id: "midia",
    label: "Áudio e Vídeo",
    shortLabel: "Mídia",
    description: "Utilitários leves de corte, extração de MP3 e GIF via WebAssembly.",
    accentHex: "#d97706",
    accentDarkHex: "#fbbf24",
    accentRgb: "217 119 6",
    accentDarkRgb: "251 191 36",
    iconName: "Film",
  },
  ia: {
    id: "ia",
    label: "IA Local",
    shortLabel: "IA Local",
    description: "Modelos rodando localmente no navegador com privacidade total.",
    accentHex: "#7c3aed",
    accentDarkHex: "#a78bfa",
    accentRgb: "124 58 237",
    accentDarkRgb: "167 139 250",
    iconName: "Sparkles",
  },
};

export const CATEGORY_ORDER: ToolCategoryId[] = ["pdf", "imagem", "midia", "ia"];
