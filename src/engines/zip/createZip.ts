export interface ZipEntry {
  name: string;
  blob: Blob;
}

/**
 * Dynamically imports jszip only when the user clicks "Baixar tudo (.zip)".
 */
export async function createZipArchive(entries: ZipEntry[]): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();

  const usedNames = new Map<string, number>();

  for (const entry of entries) {
    let finalName = entry.name;
    const count = usedNames.get(finalName) || 0;
    if (count > 0) {
      const dot = finalName.lastIndexOf(".");
      finalName =
        dot > 0
          ? `${finalName.slice(0, dot)}-${count + 1}${finalName.slice(dot)}`
          : `${finalName}-${count + 1}`;
    }
    usedNames.set(entry.name, count + 1);
    zip.file(finalName, entry.blob);
  }

  return zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
}
