"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  DEFAULT_PREFERENCES,
  PREFERENCES_STORAGE_KEY,
  type UserPreferences,
  type WallpaperPreferences,
  applyPreferencesToDocument,
  loadPreferences,
  sanitizePreferences,
  savePreferences,
} from "@/lib/preferences";
import {
  clearWallpaperFromDb,
  loadWallpaperFromDb,
  saveWallpaperToDb,
} from "@/lib/wallpaperDb";
import type { ToolId } from "@/registry/tools";

interface PreferencesContextValue {
  prefs: UserPreferences;
  hydrated: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  wallpaperUrl: string | null;
  wallpaperLoading: boolean;
  updatePrefs: (patch: Partial<UserPreferences>) => void;
  updateWallpaperPrefs: (patch: Partial<WallpaperPreferences>) => void;
  setWallpaperFile: (file: File) => Promise<void>;
  removeWallpaper: () => Promise<void>;
  updateToolDefaults: (patch: Partial<UserPreferences["toolDefaults"]>) => void;
  togglePinnedTool: (toolId: ToolId) => void;
  recordRecentTool: (toolId: ToolId) => void;
  clearRecentTools: () => void;
  resetPreferences: () => void;
}

const subscribeNoop = () => () => {};
const getClientTrue = () => true;
const getServerFalse = () => false;

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const hydrated = useSyncExternalStore(subscribeNoop, getClientTrue, getServerFalse);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [wallpaperUrl, setWallpaperUrl] = useState<string | null>(null);
  const [wallpaperLoading, setWallpaperLoading] = useState(false);
  const wallpaperUrlRef = useRef<string | null>(null);
  const storageLoadedRef = useRef(false);

  const replaceWallpaperUrl = useCallback((nextUrl: string | null) => {
    if (wallpaperUrlRef.current) {
      URL.revokeObjectURL(wallpaperUrlRef.current);
    }
    wallpaperUrlRef.current = nextUrl;
    setWallpaperUrl(nextUrl);
  }, []);

  const refreshWallpaperFromDb = useCallback(async () => {
    const stored = await loadWallpaperFromDb();
    if (stored?.blob) {
      replaceWallpaperUrl(URL.createObjectURL(stored.blob));
    } else {
      replaceWallpaperUrl(null);
    }
  }, [replaceWallpaperUrl]);

  // Hydrate from localStorage + IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const loaded = loadPreferences();
      storageLoadedRef.current = true;
      setPrefs(loaded);
      applyPreferencesToDocument(loaded);
      void refreshWallpaperFromDb();
    });

    return () => {
      cancelled = true;
      if (wallpaperUrlRef.current) {
        URL.revokeObjectURL(wallpaperUrlRef.current);
        wallpaperUrlRef.current = null;
      }
    };
  }, [refreshWallpaperFromDb]);

  // Sync DOM attributes + localStorage whenever prefs change after hydration
  useEffect(() => {
    if (!hydrated || !storageLoadedRef.current) return;
    applyPreferencesToDocument(prefs);
    savePreferences(prefs);
  }, [prefs, hydrated]);

  // Flag document when wallpaper is visibly active so cards apply subtle glass translucency
  useEffect(() => {
    if (typeof document === "undefined") return;
    const active = Boolean(wallpaperUrl && prefs.wallpaper.enabled);
    document.documentElement.dataset.hasWallpaper = active ? "true" : "false";
  }, [wallpaperUrl, prefs.wallpaper.enabled]);

  // React to OS theme changes when theme === "system"
  useEffect(() => {
    if (!hydrated || prefs.theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyPreferencesToDocument(prefs);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [hydrated, prefs]);

  // Sync across multiple browser tabs in real time
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== PREFERENCES_STORAGE_KEY) return;
      try {
        const next = event.newValue
          ? sanitizePreferences(JSON.parse(event.newValue))
          : DEFAULT_PREFERENCES;
        setPrefs(next);
        applyPreferencesToDocument(next);
        void refreshWallpaperFromDb();
      } catch {
        // Ignore malformed external storage
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refreshWallpaperFromDb]);

  // Keyboard shortcut Ctrl+, to toggle personalization drawer
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === ",") {
        event.preventDefault();
        setDrawerOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const commitPrefs = useCallback((updater: (prev: UserPreferences) => UserPreferences) => {
    setPrefs((prev) => {
      const base = storageLoadedRef.current ? prev : loadPreferences();
      storageLoadedRef.current = true;
      return updater(base);
    });
  }, []);

  const updatePrefs = useCallback(
    (patch: Partial<UserPreferences>) => {
      commitPrefs((prev) => sanitizePreferences({ ...prev, ...patch }));
    },
    [commitPrefs]
  );

  const updateWallpaperPrefs = useCallback(
    (patch: Partial<WallpaperPreferences>) => {
      commitPrefs((prev) =>
        sanitizePreferences({
          ...prev,
          wallpaper: { ...prev.wallpaper, ...patch },
        })
      );
    },
    [commitPrefs]
  );

  const setWallpaperFile = useCallback(
    async (file: File) => {
      setWallpaperLoading(true);
      try {
        const saved = await saveWallpaperToDb(file);
        replaceWallpaperUrl(URL.createObjectURL(saved.blob));
        commitPrefs((prev) =>
          sanitizePreferences({
            ...prev,
            wallpaper: {
              ...prev.wallpaper,
              enabled: true,
              name: saved.name,
              updatedAt: saved.updatedAt,
            },
          })
        );
      } finally {
        setWallpaperLoading(false);
      }
    },
    [commitPrefs, replaceWallpaperUrl]
  );

  const removeWallpaper = useCallback(async () => {
    await clearWallpaperFromDb();
    replaceWallpaperUrl(null);
    commitPrefs((prev) =>
      sanitizePreferences({
        ...prev,
        wallpaper: {
          ...prev.wallpaper,
          enabled: false,
          name: null,
          updatedAt: Date.now(),
        },
      })
    );
  }, [commitPrefs, replaceWallpaperUrl]);

  const updateToolDefaults = useCallback(
    (patch: Partial<UserPreferences["toolDefaults"]>) => {
      commitPrefs((prev) =>
        sanitizePreferences({
          ...prev,
          toolDefaults: { ...prev.toolDefaults, ...patch },
        })
      );
    },
    [commitPrefs]
  );

  const togglePinnedTool = useCallback(
    (toolId: ToolId) => {
      commitPrefs((prev) => {
        const exists = prev.pinnedTools.includes(toolId);
        const pinnedTools = exists
          ? prev.pinnedTools.filter((id) => id !== toolId)
          : [toolId, ...prev.pinnedTools];
        return { ...prev, pinnedTools };
      });
    },
    [commitPrefs]
  );

  const recordRecentTool = useCallback(
    (toolId: ToolId) => {
      commitPrefs((prev) => {
        if (prev.recentTools[0] === toolId) return prev;
        const recentTools = [toolId, ...prev.recentTools.filter((id) => id !== toolId)].slice(0, 4);
        return { ...prev, recentTools };
      });
    },
    [commitPrefs]
  );

  const clearRecentTools = useCallback(() => {
    commitPrefs((prev) => ({ ...prev, recentTools: [] }));
  }, [commitPrefs]);

  const resetPreferences = useCallback(() => {
    void clearWallpaperFromDb();
    replaceWallpaperUrl(null);
    storageLoadedRef.current = true;
    const fresh: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      wallpaper: { ...DEFAULT_PREFERENCES.wallpaper },
      toolDefaults: { ...DEFAULT_PREFERENCES.toolDefaults },
    };
    setPrefs(fresh);
  }, [replaceWallpaperUrl]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      prefs,
      hydrated,
      drawerOpen,
      setDrawerOpen,
      wallpaperUrl,
      wallpaperLoading,
      updatePrefs,
      updateWallpaperPrefs,
      setWallpaperFile,
      removeWallpaper,
      updateToolDefaults,
      togglePinnedTool,
      recordRecentTool,
      clearRecentTools,
      resetPreferences,
    }),
    [
      prefs,
      hydrated,
      drawerOpen,
      wallpaperUrl,
      wallpaperLoading,
      updatePrefs,
      updateWallpaperPrefs,
      setWallpaperFile,
      removeWallpaper,
      updateToolDefaults,
      togglePinnedTool,
      recordRecentTool,
      clearRecentTools,
      resetPreferences,
    ]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return ctx;
}
