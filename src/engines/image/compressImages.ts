import { getFileExtension, sanitizeFilename, stripExtension } from "@/lib/format";

export type CompressionPreset = "high" | "balanced" | "maximum" | "meme";

export interface CompressImageOptions {
  quality: number; // 20..98 (or 1..35 in meme mode)
  maxWidthOrHeight?: number; // undefined = keep original
  memeMode?: boolean;
  pixelBlockSize?: number; // 2..28 (higher = chunkier meme pixels)
  memeJpegQuality?: number; // 1..35 (lower = heavier JPEG crunch)
  deepFry?: boolean; // boosts saturation/contrast + double JPEG pass
}

export interface CompressedImageResult {
  blob: Blob;
  outputName: string;
  originalSize: number;
  resultSize: number;
  keptOriginal: boolean;
}

export const COMPRESSION_PRESETS: Record<
  CompressionPreset,
  { label: string; desc: string; quality: number; maxDim?: number; badge?: string }
> = {
  high: {
    label: "Alta fidelidade",
    desc: "Visual quase idêntico",
    quality: 88,
  },
  balanced: {
    label: "Equilibrado",
    desc: "Melhor relação peso/nitidez",
    quality: 75,
  },
  maximum: {
    label: "Máxima redução",
    desc: "Ideal para web e envios rápidos",
    quality: 56,
    maxDim: 1920,
  },
  meme: {
    label: "Pixelado",
    desc: "Estilo 144p, blocos e artefatos JPEG",
    quality: 10,
    badge: "144p",
  },
};

async function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Falha ao codificar imagem pixelada."))),
      "image/jpeg",
      Math.min(0.95, Math.max(0.01, quality))
    );
  });
}

async function compressMemeStyle(
  file: File,
  options: CompressImageOptions,
  onProgress?: (percent: number) => void
): Promise<CompressedImageResult> {
  onProgress?.(20);
  const bitmap = await createImageBitmap(file);
  const baseName = sanitizeFilename(stripExtension(file.name), "imagem");
  const outputName = `${baseName}-pixelado.jpg`;

  const block = Math.min(28, Math.max(2, Math.round(options.pixelBlockSize ?? 10)));
  const jpegQuality = Math.min(0.4, Math.max(0.01, (options.memeJpegQuality ?? 8) / 100));

  try {
    // Cap working dimensions so huge 4K photos don't waste memory while keeping meme proportions
    const maxCanvas = 1080;
    const fitScale = Math.min(1, maxCanvas / Math.max(bitmap.width, bitmap.height));
    const outW = Math.max(64, Math.round(bitmap.width * fitScale));
    const outH = Math.max(64, Math.round(bitmap.height * fitScale));

    // Step 1: Downscale aggressively to create blocky pixels
    const tinyW = Math.max(20, Math.round(outW / block));
    const tinyH = Math.max(20, Math.round(outH / block));

    const tinyCanvas = document.createElement("canvas");
    tinyCanvas.width = tinyW;
    tinyCanvas.height = tinyH;
    const tinyCtx = tinyCanvas.getContext("2d");
    if (!tinyCtx) throw new Error("Canvas 2D indisponível.");

    tinyCtx.fillStyle = "#ffffff";
    tinyCtx.fillRect(0, 0, tinyW, tinyH);
    if (options.deepFry) {
      tinyCtx.filter = "contrast(1.55) saturate(2.1) brightness(1.05)";
    }
    tinyCtx.drawImage(bitmap, 0, 0, tinyW, tinyH);
    onProgress?.(55);

    // Step 2: Upscale back with nearest-neighbor (imageSmoothingEnabled = false) for crisp blocks
    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) throw new Error("Canvas 2D indisponível.");

    outCtx.fillStyle = "#ffffff";
    outCtx.fillRect(0, 0, outW, outH);
    outCtx.imageSmoothingEnabled = false;
    outCtx.drawImage(tinyCanvas, 0, 0, tinyW, tinyH, 0, 0, outW, outH);

    let blob = await canvasToJpegBlob(outCanvas, jpegQuality);
    onProgress?.(80);

    // Optional second crunch pass for authentic "forwarded 47 times on WhatsApp" deep-fry artifacts
    if (options.deepFry) {
      const friedBitmap = await createImageBitmap(blob);
      try {
        outCtx.imageSmoothingEnabled = false;
        outCtx.filter = "contrast(1.25) saturate(1.35)";
        outCtx.drawImage(friedBitmap, 0, 0, outW, outH);
        blob = await canvasToJpegBlob(outCanvas, Math.max(0.01, jpegQuality * 0.7));
      } finally {
        friedBitmap.close();
      }
    }

    tinyCanvas.width = 0;
    tinyCanvas.height = 0;
    outCanvas.width = 0;
    outCanvas.height = 0;
    onProgress?.(100);

    return {
      blob,
      outputName,
      originalSize: file.size,
      resultSize: blob.size,
      keptOriginal: false,
    };
  } finally {
    bitmap.close();
  }
}

export async function compressSingleImage(
  file: File,
  options: CompressImageOptions,
  onProgress?: (percent: number) => void
): Promise<CompressedImageResult> {
  if (options.memeMode) {
    return compressMemeStyle(file, options, onProgress);
  }

  const { default: imageCompression } = await import("browser-image-compression");

  const qualityRatio = Math.min(0.98, Math.max(0.2, options.quality / 100));
  const ext = getFileExtension(file.name) || ".jpg";
  const baseName = sanitizeFilename(stripExtension(file.name), "imagem");
  const outputName = `${baseName}-otimizada${ext}`;

  const compressed = await imageCompression(file, {
    useWebWorker: true,
    initialQuality: qualityRatio,
    maxWidthOrHeight: options.maxWidthOrHeight,
    alwaysKeepResolution: !options.maxWidthOrHeight,
    maxIteration: 6,
    fileType: file.type || undefined,
    onProgress: (p) => onProgress?.(p),
  });

  if (compressed.size >= file.size) {
    return {
      blob: file,
      outputName,
      originalSize: file.size,
      resultSize: file.size,
      keptOriginal: true,
    };
  }

  return {
    blob: compressed,
    outputName,
    originalSize: file.size,
    resultSize: compressed.size,
    keptOriginal: false,
  };
}
