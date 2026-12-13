export interface ImageEncodingCapabilities {
  webp: boolean;
  avif: boolean;
}

let cachedCapabilities: ImageEncodingCapabilities | null = null;

async function testCanvasEncode(mimeType: string): Promise<boolean> {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(0, 0, 2, 2);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), mimeType, 0.8)
    );
    canvas.width = 0;
    canvas.height = 0;
    return Boolean(blob && blob.type === mimeType);
  } catch {
    return false;
  }
}

export async function detectImageCapabilities(): Promise<ImageEncodingCapabilities> {
  if (cachedCapabilities) return cachedCapabilities;
  const [webp, avif] = await Promise.all([
    testCanvasEncode("image/webp"),
    testCanvasEncode("image/avif"),
  ]);
  cachedCapabilities = { webp, avif };
  return cachedCapabilities;
}
