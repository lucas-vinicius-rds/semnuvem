export type CacheBucketKind = "app" | "media" | "ai" | "other";

export interface CacheBucketSummary {
  totalEntries: number;
  appEntries: number;
  mediaEntries: number;
  aiEntries: number;
  otherEntries: number;
  appCacheNames: string[];
  mediaCacheNames: string[];
  aiCacheNames: string[];
  otherCacheNames: string[];
}

export interface CacheInspectionReport {
  cacheApiSupported: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  cacheCount: number;
  summary: CacheBucketSummary;
}

export function classifyCacheName(name: string): CacheBucketKind {
  const lower = name.toLowerCase();
  if (lower.startsWith("semnuvem-app-") || lower.startsWith("semnuvem-static-")) {
    return "app";
  }
  if (lower.startsWith("semnuvem-media-")) {
    return "media";
  }
  if (
    lower.includes("transformers") ||
    lower.includes("imgly") ||
    lower.includes("huggingface") ||
    lower.includes("onnx") ||
    lower.includes("ort-wasm") ||
    lower.includes("whisper")
  ) {
    return "ai";
  }
  return "other";
}

export function summarizeCaches(
  cachesInfo: Array<{ name: string; entryCount: number }>
): CacheBucketSummary {
  const summary: CacheBucketSummary = {
    totalEntries: 0,
    appEntries: 0,
    mediaEntries: 0,
    aiEntries: 0,
    otherEntries: 0,
    appCacheNames: [],
    mediaCacheNames: [],
    aiCacheNames: [],
    otherCacheNames: [],
  };

  for (const item of cachesInfo) {
    const count = Math.max(0, Math.floor(item.entryCount));
    summary.totalEntries += count;
    const kind = classifyCacheName(item.name);
    if (kind === "app") {
      summary.appEntries += count;
      summary.appCacheNames.push(item.name);
    } else if (kind === "media") {
      summary.mediaEntries += count;
      summary.mediaCacheNames.push(item.name);
    } else if (kind === "ai") {
      summary.aiEntries += count;
      summary.aiCacheNames.push(item.name);
    } else {
      summary.otherEntries += count;
      summary.otherCacheNames.push(item.name);
    }
  }

  return summary;
}

export function buildWarmToolRoutes(slugs: string[]): string[] {
  const seen = new Set<string>(["/", "/offline/"]);
  for (const raw of slugs) {
    if (!raw || typeof raw !== "string") continue;
    const withLeading = raw.startsWith("/") ? raw : `/${raw}`;
    const normalized = withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
    seen.add(normalized);
  }
  return Array.from(seen);
}

export async function inspectCacheStorage(): Promise<CacheInspectionReport> {
  const cacheApiSupported = typeof caches !== "undefined";
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      usageBytes = typeof estimate.usage === "number" ? estimate.usage : null;
      quotaBytes = typeof estimate.quota === "number" ? estimate.quota : null;
    } catch {
      // Ignore storage estimate errors on restricted origins
    }
  }

  if (!cacheApiSupported) {
    return {
      cacheApiSupported: false,
      usageBytes,
      quotaBytes,
      cacheCount: 0,
      summary: summarizeCaches([]),
    };
  }

  try {
    const names = await caches.keys();
    const details = await Promise.all(
      names.map(async (name) => {
        try {
          const cache = await caches.open(name);
          const keys = await cache.keys();
          return { name, entryCount: keys.length };
        } catch {
          return { name, entryCount: 0 };
        }
      })
    );

    return {
      cacheApiSupported: true,
      usageBytes,
      quotaBytes,
      cacheCount: names.length,
      summary: summarizeCaches(details),
    };
  } catch {
    return {
      cacheApiSupported,
      usageBytes,
      quotaBytes,
      cacheCount: 0,
      summary: summarizeCaches([]),
    };
  }
}

export async function clearCacheScope(scope: "ai-media" | "all"): Promise<number> {
  if (typeof caches === "undefined") return 0;

  try {
    const names = await caches.keys();
    const targets = names.filter((name) => {
      if (scope === "all") return true;
      const kind = classifyCacheName(name);
      return kind === "ai" || kind === "media";
    });

    const results = await Promise.all(targets.map((name) => caches.delete(name)));
    return results.filter(Boolean).length;
  } catch {
    return 0;
  }
}
