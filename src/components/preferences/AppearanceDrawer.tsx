"use client";

import React, { useEffect, useRef } from "react";
import {
  Check,
  Download,
  HardDrive,
  ImagePlus,
  Loader2,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import { ptBR } from "@/i18n/pt-BR";
import { formatBytes } from "@/lib/format";
import {
  ACCENT_PRESETS,
  type AccentMode,
  type DefaultImageFormat,
  type DensityMode,
  type RadiusMode,
  type SurfaceMode,
  type ThemeMode,
} from "@/lib/preferences";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { usePwa } from "@/components/pwa/PwaProvider";
import { usePreferences } from "./PreferencesProvider";

const FREE_ACCENT_SWATCHES = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#0ea5e9",
  "#3b82f6",
];

export function AppearanceDrawer() {
  const {
    prefs,
    drawerOpen,
    setDrawerOpen,
    wallpaperUrl,
    wallpaperLoading,
    updatePrefs,
    updateWallpaperPrefs,
    setWallpaperFile,
    removeWallpaper,
    updateToolDefaults,
    resetPreferences,
  } = usePreferences();

  const {
    swStatus,
    canInstall,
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
  } = usePwa();

  const wallpaperInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    void refreshCacheReport();
  }, [drawerOpen, refreshCacheReport]);

  useEffect(() => {
    if (!drawerOpen) return;

    const html = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY;
    const scrollbarWidth = window.innerWidth - html.clientWidth;

    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPaddingRight = body.style.paddingRight;

    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.overflow = prevBodyOverflow;
      body.style.paddingRight = prevBodyPaddingRight;
      window.removeEventListener("keydown", onKeyDown);
      if (scrollY > 0) {
        window.scrollTo({ top: scrollY, behavior: "instant" as ScrollBehavior });
      }
    };
  }, [drawerOpen, setDrawerOpen]);

  if (!drawerOpen) return null;

  const t = ptBR.preferences;

  const themes: { id: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { id: "light", label: ptBR.nav.themeLight, icon: <Sun className="h-4 w-4" /> },
    { id: "dark", label: ptBR.nav.themeDark, icon: <Moon className="h-4 w-4" /> },
    { id: "system", label: ptBR.nav.themeSystem, icon: <Monitor className="h-4 w-4" /> },
  ];

  const accentModes: { id: AccentMode; label: string; desc: string }[] = [
    { id: "category", label: t.accentModeCategory, desc: t.accentModeCategoryDesc },
    { id: "custom", label: t.accentModeCustom, desc: t.accentModeCustomDesc },
  ];

  const surfaces: { id: SurfaceMode; label: string }[] = [
    { id: "clean", label: t.surfaceClean },
    { id: "tinted", label: t.surfaceTinted },
  ];

  const densities: { id: DensityMode; label: string }[] = [
    { id: "comfortable", label: t.densityComfortable },
    { id: "compact", label: t.densityCompact },
  ];

  const radii: { id: RadiusMode; label: string }[] = [
    { id: "sharp", label: t.radiusSharp },
    { id: "balanced", label: t.radiusBalanced },
    { id: "rounded", label: t.radiusRounded },
  ];

  const formats: { id: DefaultImageFormat; label: string }[] = [
    { id: "webp", label: "WebP" },
    { id: "jpeg", label: "JPG" },
    { id: "png", label: "PNG" },
  ];

  const handleWallpaperChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await setWallpaperFile(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
        onClick={() => setDrawerOpen(false)}
      />

      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border)] bg-[var(--surface-solid)] text-[var(--fg)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[rgb(var(--accent-rgb)/0.12)] text-[var(--accent)]">
              <Palette className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">{t.title}</h2>
              <p className="text-xs text-[var(--fg-muted)]">{t.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--fg-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
            aria-label={ptBR.common.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5">
          {/* Persistence pill */}
          <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--fg-muted)]">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>{t.savedNotice}</span>
          </div>

          {/* Theme */}
          <section className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              {t.themeLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {themes.map((item) => {
                const active = prefs.theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updatePrefs({ theme: item.id })}
                    className={`flex items-center justify-center gap-2 rounded-[var(--radius-md)] border px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.1)] text-[var(--accent)]"
                        : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Accent Mode (Hybrid vs Single) */}
          <section className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              {t.accentModeLabel}
            </label>
            <div className="grid grid-cols-1 gap-2">
              {accentModes.map((mode) => {
                const active = prefs.accentMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => updatePrefs({ accentMode: mode.id })}
                    className={`flex items-start justify-between rounded-[var(--radius-md)] border p-3 text-left transition ${
                      active
                        ? "border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.08)]"
                        : "border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="pr-3">
                      <div className="text-sm font-medium text-[var(--fg)]">{mode.label}</div>
                      <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{mode.desc}</p>
                    </div>
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        active
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "border-[var(--border-strong)]"
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Accent Presets + Free Color Picker */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                {t.customAccentLabel}
              </label>
              <span className="text-[11px] text-[var(--fg-subtle)]">
                {prefs.accentMode === "category"
                  ? "Home e controles globais"
                  : "Aplicada em todo o app"}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {ACCENT_PRESETS.map((preset) => {
                const active = prefs.customAccent === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => updatePrefs({ customAccent: preset.id })}
                    className={`flex items-center gap-2 rounded-[var(--radius-md)] border px-2.5 py-2 text-xs font-medium transition ${
                      active
                        ? "border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.1)] text-[var(--fg)]"
                        : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: preset.swatchLight }}
                    />
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Free color toggle + inline picker */}
            <button
              type="button"
              onClick={() => updatePrefs({ customAccent: "free" })}
              className={`flex w-full items-center justify-between rounded-[var(--radius-md)] border px-3 py-2 text-xs font-medium transition ${
                prefs.customAccent === "free"
                  ? "border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.1)] text-[var(--fg)]"
                  : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
              }`}
            >
              <span className="flex items-center gap-2">
                <span
                  className="h-4 w-4 rounded-full ring-1 ring-black/20"
                  style={{
                    background:
                      prefs.customAccent === "free"
                        ? prefs.customAccentHex
                        : "conic-gradient(#ef4444, #eab308, #22c55e, #0ea5e9, #8b5cf6, #ef4444)",
                  }}
                />
                <span>Cor personalizada livre (seletor)</span>
              </span>
              <span className="font-mono text-[11px] uppercase text-[var(--fg-subtle)]">
                {prefs.customAccent === "free" ? prefs.customAccentHex : "Abrir"}
              </span>
            </button>

            {prefs.customAccent === "free" && (
              <ColorPicker
                inline
                value={prefs.customAccentHex}
                swatches={FREE_ACCENT_SWATCHES}
                onChange={(hex) => updatePrefs({ customAccent: "free", customAccentHex: hex })}
              />
            )}
          </section>

          {/* Local Wallpaper (Custom Photo Background) */}
          <section className="space-y-2.5 border-t border-[var(--border)] pt-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Plano de fundo (sua foto)</span>
              </div>
              {wallpaperUrl && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.wallpaper.enabled}
                  onClick={() =>
                    updateWallpaperPrefs({ enabled: !prefs.wallpaper.enabled })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                    prefs.wallpaper.enabled ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${
                      prefs.wallpaper.enabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              )}
            </div>

            <input
              ref={wallpaperInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={handleWallpaperChange}
              className="hidden"
            />

            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
              {wallpaperUrl ? (
                <div className="space-y-3">
                  <div className="relative h-24 w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={wallpaperUrl}
                      alt="Prévia do plano de fundo"
                      style={{
                        opacity: prefs.wallpaper.enabled ? prefs.wallpaper.opacity / 100 : 0.25,
                        filter:
                          prefs.wallpaper.blur > 0
                            ? `blur(${Math.round(prefs.wallpaper.blur / 2)}px)`
                            : undefined,
                      }}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/55 px-2.5 py-1 text-[11px] text-white backdrop-blur-xs">
                      <span className="truncate">{prefs.wallpaper.name || "Imagem local"}</span>
                      <span className="shrink-0 text-[10px] opacity-80">Salvo offline</span>
                    </div>
                  </div>

                  {/* Opacity slider */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--fg-muted)]">Visibilidade</span>
                      <span className="font-mono font-semibold text-[var(--accent)]">
                        {prefs.wallpaper.opacity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={prefs.wallpaper.opacity}
                      onChange={(e) =>
                        updateWallpaperPrefs({ opacity: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>

                  {/* Blur slider */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--fg-muted)]">Desfoque (Blur)</span>
                      <span className="font-mono font-semibold text-[var(--accent)]">
                        {prefs.wallpaper.blur}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={prefs.wallpaper.blur}
                      onChange={(e) => updateWallpaperPrefs({ blur: Number(e.target.value) })}
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={wallpaperLoading}
                      onClick={() => wallpaperInputRef.current?.click()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--border-strong)]"
                    >
                      {wallpaperLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      <span>Trocar foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeWallpaper()}
                      className="inline-flex items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remover</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={wallpaperLoading}
                  onClick={() => wallpaperInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] py-5 text-center transition hover:border-[var(--accent)] hover:bg-[rgb(var(--accent-rgb)/0.05)]"
                >
                  {wallpaperLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
                  ) : (
                    <ImagePlus className="h-5 w-5 text-[var(--accent)]" />
                  )}
                  <span className="text-xs font-semibold text-[var(--fg)]">
                    Escolher foto do computador
                  </span>
                  <span className="max-w-[240px] text-[11px] text-[var(--fg-muted)]">
                    Fica salva localmente no navegador (IndexedDB) e continua ativa ao reabrir.
                  </span>
                </button>
              )}
            </div>
          </section>

          {/* Surface + Density */}
          <div className="grid grid-cols-2 gap-4">
            <section className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                {t.surfaceLabel}
              </label>
              <div className="flex flex-col gap-1.5">
                {surfaces.map((s) => {
                  const active = prefs.surface === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updatePrefs({ surface: s.id })}
                      className={`rounded-[var(--radius-md)] border px-3 py-2 text-left text-xs font-medium transition ${
                        active
                          ? "border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.1)] text-[var(--accent)]"
                          : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                {t.densityLabel}
              </label>
              <div className="flex flex-col gap-1.5">
                {densities.map((d) => {
                  const active = prefs.density === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => updatePrefs({ density: d.id })}
                      className={`rounded-[var(--radius-md)] border px-3 py-2 text-left text-xs font-medium transition ${
                        active
                          ? "border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.1)] text-[var(--accent)]"
                          : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Border radius */}
          <section className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              {t.radiusLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {radii.map((r) => {
                const active = prefs.radius === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => updatePrefs({ radius: r.id })}
                    className={`rounded-[var(--radius-md)] border px-3 py-2 text-xs font-medium transition ${
                      active
                        ? "border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.1)] text-[var(--accent)]"
                        : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Reduced motion */}
          <section className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
            <div className="pr-4">
              <div className="text-sm font-medium text-[var(--fg)]">{t.motionLabel}</div>
              <p className="text-xs text-[var(--fg-muted)]">{t.motionDesc}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.reducedMotion}
              onClick={() => updatePrefs({ reducedMotion: !prefs.reducedMotion })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                prefs.reducedMotion ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                  prefs.reducedMotion ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </section>

          {/* Tool Defaults */}
          <section className="space-y-3 border-t border-[var(--border)] pt-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{t.toolDefaultsLabel}</span>
            </div>

            <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--fg)]">{t.defaultQualityLabel}</span>
                <span className="font-mono font-semibold text-[var(--accent)]">
                  {prefs.toolDefaults.imageQuality}%
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                step={1}
                value={prefs.toolDefaults.imageQuality}
                onChange={(e) =>
                  updateToolDefaults({ imageQuality: Number(e.target.value) })
                }
                className="w-full accent-[var(--accent)]"
              />

              <div className="pt-2">
                <div className="mb-1.5 text-xs font-medium text-[var(--fg)]">
                  {t.defaultFormatLabel}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {formats.map((fmt) => {
                    const active = prefs.toolDefaults.defaultImageFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => updateToolDefaults({ defaultImageFormat: fmt.id })}
                        className={`rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs font-medium transition ${
                          active
                            ? "border-[var(--accent)] bg-[rgb(var(--accent-rgb)/0.1)] text-[var(--accent)]"
                            : "border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        {fmt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Offline PWA & Local Cache */}
          <section className="space-y-3 border-t border-[var(--border)] pt-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                <HardDrive className="h-3.5 w-3.5" />
                <span>App Offline & Cache Local</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  swStatus === "ready"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-[var(--bg-subtle)] text-[var(--fg-muted)]"
                }`}
              >
                <Wifi className="h-3 w-3" />
                {isStandalone
                  ? "App instalado"
                  : swStatus === "ready"
                  ? "Pronto offline"
                  : swStatus === "dev-skipped"
                  ? "Ativo em produção"
                  : swStatus === "registering"
                  ? "Registrando..."
                  : "Offline indisponível"}
              </span>
            </div>

            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--fg-muted)]">Armazenamento estimado do site</span>
                <span className="font-mono font-semibold text-[var(--fg)]">
                  {cacheReport?.usageBytes != null ? formatBytes(cacheReport.usageBytes) : "—"}
                </span>
              </div>

              {cacheReport && (
                <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                  <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5">
                    <div className="font-mono font-semibold text-[var(--fg)]">
                      {cacheReport.summary.appEntries}
                    </div>
                    <div className="text-[10px] text-[var(--fg-muted)]">Páginas/App</div>
                  </div>
                  <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5">
                    <div className="font-mono font-semibold text-[var(--fg)]">
                      {cacheReport.summary.mediaEntries}
                    </div>
                    <div className="text-[10px] text-[var(--fg-muted)]">FFmpeg/Mídia</div>
                  </div>
                  <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5">
                    <div className="font-mono font-semibold text-[var(--fg)]">
                      {cacheReport.summary.aiEntries}
                    </div>
                    <div className="text-[10px] text-[var(--fg-muted)]">Modelos IA</div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {canInstall && (
                  <button
                    type="button"
                    onClick={() => void promptInstall()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-95"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Instalar app (PWA)</span>
                  </button>
                )}

                {updateAvailable && (
                  <button
                    type="button"
                    onClick={applyUpdate}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Atualizar versão</span>
                  </button>
                )}

                {swStatus === "ready" && (
                  <button
                    type="button"
                    disabled={warmingOffline}
                    onClick={warmAllToolsOffline}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-60"
                  >
                    {warmingOffline ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
                    )}
                    <span>Salvar todas as ferramentas para uso offline</span>
                  </button>
                )}
              </div>

              {warmMessage && (
                <p className="text-[11px] leading-relaxed text-[var(--fg-muted)]">
                  {warmMessage}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
                <button
                  type="button"
                  disabled={cacheBusy}
                  onClick={() => void clearLocalCaches("ai-media")}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fg-muted)] transition hover:text-[var(--fg)] disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Limpar modelos IA/Mídia</span>
                </button>
                <button
                  type="button"
                  disabled={cacheBusy}
                  onClick={() => void clearLocalCaches("all")}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 transition hover:text-rose-500 disabled:opacity-50 dark:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Limpar todo cache</span>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--border)] px-5 py-3.5">
          <button
            type="button"
            onClick={resetPreferences}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.resetButton}</span>
          </button>
          <span className="text-[11px] text-[var(--fg-subtle)]">Atalho: Ctrl + ,</span>
        </div>
      </aside>
    </div>
  );
}
