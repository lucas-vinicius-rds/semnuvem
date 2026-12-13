const DB_NAME = "lokalkit-media-db";
const DB_VERSION = 1;
const STORE_NAME = "wallpapers";
const WALLPAPER_KEY = "active-wallpaper";

export interface StoredWallpaper {
  blob: Blob;
  name: string;
  updatedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB indisponível."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Erro ao abrir banco local."));
  });
}

/**
 * Downscales very large wallpaper images (max 1920px) so they load fast from IndexedDB
 * without consuming excessive memory while staying crisp on Full HD / 2K displays.
 */
async function optimizeWallpaperBlob(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1920;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    try {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(bitmap, 0, 0, width, height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/webp", 0.86)
      );
      canvas.width = 0;
      canvas.height = 0;

      if (blob && blob.type === "image/webp") return blob;

      // Fallback JPEG if WebP encode unavailable
      const canvas2 = document.createElement("canvas");
      canvas2.width = width;
      canvas2.height = height;
      const ctx2 = canvas2.getContext("2d");
      if (!ctx2) return file;
      ctx2.drawImage(bitmap, 0, 0, width, height);
      const jpgBlob = await new Promise<Blob | null>((resolve) =>
        canvas2.toBlob((b) => resolve(b), "image/jpeg", 0.86)
      );
      canvas2.width = 0;
      canvas2.height = 0;
      return jpgBlob || file;
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}

export async function saveWallpaperToDb(file: File): Promise<StoredWallpaper> {
  const optimized = await optimizeWallpaperBlob(file);
  const record: StoredWallpaper = {
    blob: optimized,
    name: file.name,
    updatedAt: Date.now(),
  };

  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record, WALLPAPER_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }

  return record;
}

export async function loadWallpaperFromDb(): Promise<StoredWallpaper | null> {
  try {
    const db = await openDb();
    try {
      return await new Promise<StoredWallpaper | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(WALLPAPER_KEY);
        req.onsuccess = () => resolve((req.result as StoredWallpaper) || null);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function clearWallpaperFromDb(): Promise<void> {
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(WALLPAPER_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore cleanup errors
  }
}
