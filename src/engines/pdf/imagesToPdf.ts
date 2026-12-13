import { getFileExtension } from "@/lib/format";

export type PdfPageSizeOption = "a4" | "letter" | "fit";
export type PdfOrientationOption = "auto" | "portrait" | "landscape";
export type PdfMarginOption = "none" | "small" | "medium";

export interface ImagesToPdfOptions {
  pageSize: PdfPageSizeOption;
  orientation: PdfOrientationOption;
  margin: PdfMarginOption;
}

export interface ImageToPdfInputItem {
  file: File;
  rotation?: number; // 0, 90, 180, 270 clockwise
}

const PAGE_POINTS: Record<Exclude<PdfPageSizeOption, "fit">, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

const MARGIN_POINTS: Record<PdfMarginOption, number> = {
  none: 0,
  small: 24,
  medium: 48,
};

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function renderBlobToCanvasBytes(
  blob: Blob,
  rotation: number,
  preferJpeg: boolean
): Promise<{ bytes: Uint8Array; kind: "jpg" | "png" }> {
  const bitmap = await createImageBitmap(blob);
  const normRot = ((rotation % 360) + 360) % 360;
  const swapDims = normRot === 90 || normRot === 270;

  try {
    const canvas = document.createElement("canvas");
    canvas.width = swapDims ? bitmap.height : bitmap.width;
    canvas.height = swapDims ? bitmap.width : bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Contexto 2D indisponível.");

    if (preferJpeg) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((normRot * Math.PI) / 180);
    ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);

    const mime = preferJpeg ? "image/jpeg" : "image/png";
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Falha ao processar imagem para PDF."))),
        mime,
        preferJpeg ? 0.92 : undefined
      );
    });
    canvas.width = 0;
    canvas.height = 0;

    return {
      bytes: new Uint8Array(await outBlob.arrayBuffer()),
      kind: preferJpeg ? "jpg" : "png",
    };
  } finally {
    bitmap.close();
  }
}

async function normalizeImageToEmbeddable(
  file: File,
  rotation = 0
): Promise<{ bytes: Uint8Array; kind: "jpg" | "png" }> {
  const ext = getFileExtension(file.name);
  const normRot = ((rotation % 360) + 360) % 360;
  const isHeic =
    ext === ".heic" ||
    ext === ".heif" ||
    file.type === "image/heic" ||
    file.type === "image/heif";
  const isJpeg = file.type === "image/jpeg" || ext === ".jpg" || ext === ".jpeg";
  const isPng = file.type === "image/png" || ext === ".png";

  let workingBlob: Blob = file;

  if (isHeic) {
    const heicModule = await import("heic2any");
    const heic2any = heicModule.default;
    const converted = await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.92,
    });
    workingBlob = Array.isArray(converted) ? converted[0] : converted;
    if (normRot === 0) {
      return {
        bytes: new Uint8Array(await workingBlob.arrayBuffer()),
        kind: "jpg",
      };
    }
    return renderBlobToCanvasBytes(workingBlob, normRot, true);
  }

  if (normRot === 0) {
    if (isJpeg) {
      return {
        bytes: new Uint8Array(await workingBlob.arrayBuffer()),
        kind: "jpg",
      };
    }
    if (isPng) {
      return {
        bytes: new Uint8Array(await workingBlob.arrayBuffer()),
        kind: "png",
      };
    }
  }

  return renderBlobToCanvasBytes(workingBlob, normRot, isJpeg);
}

export async function convertImagesToPdf(
  inputs: (File | ImageToPdfInputItem)[],
  options: ImagesToPdfOptions,
  onProgress?: (current: number, total: number) => void
): Promise<Blob> {
  const { PDFDocument } = await import("pdf-lib");
  const pdfDoc = await PDFDocument.create();
  const margin = MARGIN_POINTS[options.margin];

  for (let i = 0; i < inputs.length; i++) {
    const item = inputs[i];
    const file = item instanceof File ? item : item.file;
    const rotation = item instanceof File ? 0 : item.rotation || 0;

    const { bytes, kind } = await normalizeImageToEmbeddable(file, rotation);
    const embedded =
      kind === "jpg" ? await pdfDoc.embedJpg(bytes) : await pdfDoc.embedPng(bytes);

    const imgW = embedded.width;
    const imgH = embedded.height;

    if (options.pageSize === "fit") {
      const pageW = imgW + margin * 2;
      const pageH = imgH + margin * 2;
      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, {
        x: margin,
        y: margin,
        width: imgW,
        height: imgH,
      });
    } else {
      const [baseW, baseH] = PAGE_POINTS[options.pageSize];
      const useLandscape =
        options.orientation === "landscape" ||
        (options.orientation === "auto" && imgW > imgH);
      const pageW = useLandscape ? baseH : baseW;
      const pageH = useLandscape ? baseW : baseH;

      const availW = Math.max(10, pageW - margin * 2);
      const availH = Math.max(10, pageH - margin * 2);
      const scale = Math.min(availW / imgW, availH / imgH);

      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, { x, y, width: drawW, height: drawH });
    }

    onProgress?.(i + 1, inputs.length);
    await yieldToMain();
  }

  const outBytes = await pdfDoc.save();
  return new Blob([new Uint8Array(outBytes)], { type: "application/pdf" });
}
