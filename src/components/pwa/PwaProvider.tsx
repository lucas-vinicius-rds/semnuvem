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
import { getActiveTools } from "@/registry/tools";
import {
  type CacheInspectionReport,
  buildWarmToolRoutes,
  clearCacheScope,
  inspectCacheStorage,
} from "@/lib/pwa";

export type SwStatus =
  | "idle"
  | "registering"
  | "ready"
  | "dev-skipped"
  | "unsupported"
  | "error";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
  swStatus: SwStatus;
  canInstall: boolean;
  isStandalone: boolean;
  updateAvailable: boolean;
  warmingOffline: boolean;
  warmMessage: string | null;
  cacheReport: CacheInspectionReport | null;
  cacheBusy: boolean;
  promptInstall: () => Promise<void>;
  applyUpdate: () => void;
  warmAllToolsOffline: () => void;
  refreshCacheReport: () => Promise<void>;
  clearLocalCaches: (scope: "ai-media" | "all") => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

const subscribeStandalone = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", onStoreChange);
  window.addEventListener("appinstalled", onStoreChange);
  return () => {
    media.removeEventListener("change", onStoreChange);
    window.removeEventListener("appinstalled", onStoreChange);
  };
};

const getStandaloneSnapshot = () => {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || Boolean(nav.standalone);
};

const getStandaloneServerSnapshot = () => false;

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [swStatus, setSwStatus] = useState<SwStatus>("idle");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [warmingOffline, setWarmingOffline] = useState(false);
  const [warmMessage, setWarmMessage] = useState<string | null>(null);
  const [cacheReport, setCacheReport] = useState<CacheInspectionReport | null>(null);
  const [cacheBusy, setCacheBusy] = useState(false);

  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    getStandaloneServerSnapshot
  );

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadingRef = useRef(false);

  const refreshCacheReport = useCallback(async () => {
    const report = await inspectCacheStorage();
    setCacheReport(report);
  }, []);

  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setInstallEvent(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      queueMicrotask(() => setSwStatus("unsupported"));
      return;
    }

    if (process.env.NODE_ENV !== "production") {
      queueMicrotask(() => setSwStatus("dev-skipped"));
      return;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setSwStatus("registering");
    });

    const onControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };

    const onSwMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (data && data.type === "WARM_DONE") {
        setWarmingOffline(false);
        setWarmMessage(
          `Pronto! ${data.cached} de ${data.total} rotas salvas para uso offline.`
        );
        void refreshCacheReport();
      }
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    navigator.serviceWorker.addEventListener("message", onSwMessage);

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        if (cancelled) return;
        registrationRef.current = registration;
        setSwStatus("ready");

        if (registration.waiting) {
          setUpdateAvailable(true);
        }

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setUpdateAvailable(true);
            }
          });
        });

        void refreshCacheReport();
      })
      .catch(() => {
        if (!cancelled) setSwStatus("error");
      });

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      navigator.serviceWorker.removeEventListener("message", onSwMessage);
    };
  }, [refreshCacheReport]);

  const promptInstall = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") {
      setInstallEvent(null);
    }
  }, [installEvent]);

  const applyUpdate = useCallback(() => {
    const waiting = registrationRef.current?.waiting;
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
    }
  }, []);

  const warmAllToolsOffline = useCallback(() => {
    const worker =
      navigator.serviceWorker?.controller || registrationRef.current?.active || null;
    if (!worker) {
      setWarmMessage("Service Worker ainda está iniciando. Tente novamente em instantes.");
      return;
    }

    const routes = buildWarmToolRoutes(getActiveTools().map((tool) => tool.slug));
    setWarmingOffline(true);
    setWarmMessage("Salvando páginas das ferramentas para uso offline...");
    worker.postMessage({ type: "WARM_ROUTES", routes });
  }, []);

  const clearLocalCaches = useCallback(
    async (scope: "ai-media" | "all") => {
      setCacheBusy(true);
      try {
        const deleted = await clearCacheScope(scope);
        setWarmMessage(
          deleted > 0
            ? scope === "all"
              ? "Cache offline do app e dos modelos limpo com sucesso."
              : "Cache de modelos de IA e FFmpeg removido."
            : "Nenhum cache correspondente encontrado para limpar."
        );
        await refreshCacheReport();
      } finally {
        setCacheBusy(false);
      }
    },
    [refreshCacheReport]
  );

  const value = useMemo<PwaContextValue>(
    () => ({
      swStatus,
      canInstall: Boolean(installEvent) && !isStandalone,
      isStandalone,
      updateAvailable,
      warmingOffline,
      warmMessage,
      cacheReport,
      cacheBusy,
      promptInstall,
      applyUpdate,
      warmAllToolsOffline,
      refreshCacheReport,
      clearLocalCaches,
    }),
    [
      swStatus,
      installEvent,
      isStandalone,
      updateAvailable,
      warmingOffline,
      warmMessage,
      cacheReport,
      cacheBusy,
      promptInstall,
      applyUpdate,
      warmAllToolsOffline,
      refreshCacheReport,
      clearLocalCaches,
    ]
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePwa(): PwaContextValue {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    throw new Error("usePwa must be used inside PwaProvider");
  }
  return ctx;
}
