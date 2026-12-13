import { getFileExtension, sanitizeFilename, stripExtension } from "@/lib/format";

export type TargetImageFormat = "webp" | "jpeg" | "png" | "avif";

export interface ConvertImageOptions {
  format: TargetImageFormat;
  quality: number; // 1..100
  jpegBackground: string;
}

export interface ConvertedImageResult {
  blob: Blob;
  outputName: string;
  width: number;
  height: number;
  actualMime: string;
}

const MIME_MAP: Record<TargetImageFormat, string> = {
  webp: "image/webp",
  jpeg: "image/jpeg",
  png: "image/png",
  avif: "image/avif",
};

const EXT_MAP: Record<TargetImageFormat, string> = {
  webp: "webp",
  jpeg: "jpg",
  png: "png",
  avif: "avif",
};

export function isHeicFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  return (
    ext === ".heic" ||
    ext === ".heif" ||
    file.type === "image/heic" ||
    file.type === "image/heif"
  );
}

export async function convertSingleImage(
  file: File,
  options: ConvertImageOptions
): Promise<ConvertedImageResult> {
  let sourceBlob: Blob = file;

  if (isHeicFile(file)) {
    const heicModule = await import("heic2any");
    const heic2any = heicModule.default;
    const decoded = await heic2any({
      blob: file,
      toType: "image/png",
      quality: 1,
    });
    sourceBlob = Array.isArray(decoded) ? decoded[0] : decoded;
  }

  const bitmap = await createImageBitmap(sourceBlob);
  const width = bitmap.width;
  const height = bitmap.height;

  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D indisponível neste navegador.");

    if (options.format === "jpeg") {
      ctx.fillStyle = options.jpegBackground || "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }

    ctx.drawImage(bitmap, 0, 0);

    const targetMime = MIME_MAP[options.format];
    const qualityRatio = Math.min(1, Math.max(0.1, options.quality / 100));

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error(`Falha ao codificar imagem em ${options.format.toUpperCase()}.`));
        },
        targetMime,
        options.format === "png" ? undefined : qualityRatio
      );
    });

    canvas.width = 0;
    canvas.height = 0;

    if (options.format === "avif" && blob.type !== "image/avif") {
      throw new Error(
        "Seu navegador não suporta codificação nativa de AVIF. Escolha WebP, JPG ou PNG."
      );
    }

    const baseName = sanitizeFilename(stripExtension(file.name), "imagem");
    const outputName = `${baseName}.${EXT_MAP[options.format]}`;

    return {
      blob,
      outputName,
      width,
      height,
      actualMime: blob.type || targetMime,
    };
  } finally {
    bitmap.close();
  }
}
