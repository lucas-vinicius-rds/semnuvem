function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function getPdfPageCount(file: File): Promise<number> {
  const { PDFDocument } = await import("pdf-lib");
  const buffer = await file.arrayBuffer();
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: false });
  return doc.getPageCount();
}

export async function mergePdfFiles(
  files: File[],
  onProgress?: (current: number, total: number) => void
): Promise<{ blob: Blob; totalPages: number }> {
  const { PDFDocument } = await import("pdf-lib");
  const merged = await PDFDocument.create();
  let totalPages = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const buffer = await file.arrayBuffer();
    const srcDoc = await PDFDocument.load(buffer, { ignoreEncryption: false });
    const indices = srcDoc.getPageIndices();
    const copiedPages = await merged.copyPages(srcDoc, indices);

    for (const page of copiedPages) {
      merged.addPage(page);
    }

    totalPages += copiedPages.length;
    onProgress?.(i + 1, files.length);
    await yieldToMain();
  }

  const bytes = await merged.save();
  const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  return { blob, totalPages };
}
