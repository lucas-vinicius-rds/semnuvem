import { isHeicFile } from "@/engines/image/convertImages";
import { sanitizeFilename, stripExtension } from "@/lib/format";

export type BgModelId = "isnet_quint8" | "isnet_fp16" | "isnet";
export type BgOutputFormat = "png" | "webp" | "jpeg";

export interface BgRemovalProgress {
  stage: "loading-model" | "processing";
  label: string;
  percent: number;
}

export interface BgModelMeta {
  id: BgModelId;
  label: string;
  sizeHint: string;
  desc: string;
}

export const BG_MODELS: BgModelMeta[] = [
  {
    id: "isnet_quint8",
    label: "Rápido",
    sizeHint: "~40 MB",
    desc: "Download leve e recorte veloz para fotos comuns",
  },
  {
    id: "isnet_fp16",
    label: "Equilibrado",
    sizeHint: "~80 MB",
    desc: "Ótima precisão em cabelos e bordas complexas",
  },
  {
    id: "isnet",
    label: "Alta precisão",
    sizeHint: "~160 MB",
    desc: "Máxima fidelidade para produtos e retratos",
  },
];

export async function removeImageBackground(
  file: File,
  model: BgModelId,
  onProgress?: (info: BgRemovalProgress) => void
): Promise<Blob> {
  let inputBlob: Blob = file;

  if (isHeicFile(file)) {
    onProgress?.({
      stage: "processing",
      label: "Decodificando foto HEIC localmente...",
      percent: 10,
    });
    const heicModule = await import("heic2any");
    const decoded = await heicModule.default({
      blob: file,
      toType: "image/png",
      quality: 1,
    });
    inputBlob = Array.isArray(decoded) ? decoded[0] : decoded;
  }

  onProgress?.({
    stage: "loading-model",
    label: "Preparando motor de IA local...",
    percent: 5,
  });

  const { removeBackground } = await import("@imgly/background-removal");

  const resultBlob = await removeBackground(inputBlob, {
    model,
    proxyToWorker: true,
    output: {
      format: "image/png",
      quality: 1,
    },
    progress: (key: string, current: number, total: number) => {
      const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
      if (key.startsWith("fetch:")) {
        onProgress?.({
          stage: "loading-model",
          label: "Baixando modelo de IA para cache local (apenas no 1º uso)...",
          percent: pct,
        });
      } else {
        onProgress?.({
          stage: "processing",
          label: "Recortando fundo com IA no seu dispositivo...",
          percent: pct || 65,
        });
      }
    },
  });

  return resultBlob;
}

/**
 * Exports a transparent cutout PNG directly or composites it onto a solid color background.
 */
export async function exportCutoutBlob(
  cutoutPng: Blob,
  originalFilename: string,
  options: {
    backgroundColor: string | null; // null = transparent
    format: BgOutputFormat;
  }
): Promise<{ blob: Blob; outputName: string }> {
  const baseName = sanitizeFilename(stripExtension(originalFilename), "recorte");
  const ext = options.format === "jpeg" ? "jpg" : options.format;
  const outputName = `${baseName}-sem-fundo.${ext}`;

  if (!options.backgroundColor && options.format === "png") {
    return { blob: cutoutPng, outputName };
  }

  const bitmap = await createImageBitmap(cutoutPng);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D indisponível.");

    if (options.backgroundColor || options.format === "jpeg") {
      ctx.fillStyle = options.backgroundColor || "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.drawImage(bitmap, 0, 0);

    const mime =
      options.format === "jpeg"
        ? "image/jpeg"
        : options.format === "webp"
          ? "image/webp"
          : "image/png";

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Falha ao exportar imagem recortada."))),
        mime,
        options.format === "png" ? undefined : 0.92
      );
    });

    canvas.width = 0;
    canvas.height = 0;

    return { blob, outputName };
  } finally {
    bitmap.close();
  }
}
