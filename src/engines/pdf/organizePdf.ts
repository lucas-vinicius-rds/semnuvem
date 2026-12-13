export interface PdfRenderedThumb {
  pageIndex: number; // 0-based original page index
  pageNumber: number; // 1-based original page number
  width: number;
  height: number;
  blob: Blob;
}

export interface PdfPageOperation {
  originalIndex: number;
  extraRotation: number; // 0, 90, 180, 270
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export interface RenderThumbnailsOptions {
  maxPages?: number;
  targetWidth?: number;
}

export async function renderPdfThumbnails(
  file: File,
  onPageRendered: (thumb: PdfRenderedThumb, totalPages: number) => void,
  signal?: AbortSignal,
  options?: RenderThumbnailsOptions
): Promise<number> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/workers/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const limit = options?.maxPages ? Math.min(totalPages, options.maxPages) : totalPages;
  const targetWidth = options?.targetWidth || 280;

  try {
    for (let pageNum = 1; pageNum <= limit; pageNum++) {
      if (signal?.aborted) break;

      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(1.5, targetWidth / Math.max(1, baseViewport.width));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext("2d");

      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({
          canvasContext: ctx,
          viewport,
          canvas,
        }).promise;
      }

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) resolve(result);
            else reject(new Error("Falha ao renderizar miniatura da página."));
          },
          "image/jpeg",
          0.78
        );
      });

      // Release canvas bitmap memory immediately
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      if (signal?.aborted) break;

      onPageRendered(
        {
          pageIndex: pageNum - 1,
          pageNumber: pageNum,
          width: baseViewport.width,
          height: baseViewport.height,
          blob,
        },
        totalPages
      );

      await yieldToMain();
    }
  } finally {
    await loadingTask.destroy();
  }

  return totalPages;
}

export async function buildOrganizedPdf(
  file: File,
  operations: PdfPageOperation[]
): Promise<Blob> {
  if (operations.length === 0) {
    throw new Error("Selecione ao menos uma página para gerar o PDF.");
  }

  const { PDFDocument, degrees } = await import("pdf-lib");
  const buffer = await file.arrayBuffer();
  const srcDoc = await PDFDocument.load(buffer, { ignoreEncryption: false });
  const outDoc = await PDFDocument.create();

  const indices = operations.map((op) => op.originalIndex);
  const copiedPages = await outDoc.copyPages(srcDoc, indices);

  copiedPages.forEach((page, idx) => {
    const extra = operations[idx].extraRotation % 360;
    if (extra !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + extra) % 360));
    }
    outDoc.addPage(page);
  });

  const bytes = await outDoc.save();
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}

/**
 * Parses page selection ranges like "1-3, 5, 8-10" into 1-based page indices.
 */
export function parsePageRangeExpression(expr: string, totalPages: number): number[] {
  const result = new Set<number>();
  const parts = expr
    .split(/[,\s;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Math.min(totalPages, Number(rangeMatch[1])));
      const end = Math.max(1, Math.min(totalPages, Number(rangeMatch[2])));
      const [lo, hi] = start <= end ? [start, end] : [end, start];
      for (let i = lo; i <= hi; i++) result.add(i);
    } else if (/^\d+$/.test(part)) {
      const num = Number(part);
      if (num >= 1 && num <= totalPages) result.add(num);
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}
