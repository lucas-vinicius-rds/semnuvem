import { getContrastForeground, hexToRgbTriplet, normalizeHex } from "@/lib/color";
import type { ToolId } from "@/registry/tools";

export type ThemeMode = "system" | "light" | "dark";
export type AccentMode = "category" | "custom";
export type CustomAccentId = "indigo" | "emerald" | "rose" | "amber" | "cyan" | "mono" | "free";
export type SurfaceMode = "clean" | "tinted";
export type DensityMode = "comfortable" | "compact";
export type RadiusMode = "sharp" | "balanced" | "rounded";
export type DefaultImageFormat = "webp" | "jpeg" | "png";

export interface WallpaperPreferences {
  enabled: boolean;
  opacity: number; // 10..100
  blur: number; // 0..24 px
  name: string | null;
  updatedAt: number;
}

export interface UserPreferences {
  version: 1;
  theme: ThemeMode;
  accentMode: AccentMode;
  customAccent: CustomAccentId;
  customAccentHex: string;
  surface: SurfaceMode;
  density: DensityMode;
  radius: RadiusMode;
  reducedMotion: boolean;
  wallpaper: WallpaperPreferences;
  pinnedTools: ToolId[];
  recentTools: ToolId[];
  toolDefaults: {
    imageQuality: number;
    defaultImageFormat: DefaultImageFormat;
  };
}

export const PREFERENCES_STORAGE_KEY = "semnuvem:prefs:v1";
const LEGACY_PREFERENCES_STORAGE_KEY = "lokalkit:prefs:v1";

export const DEFAULT_PREFERENCES: UserPreferences = {
  version: 1,
  theme: "system",
  accentMode: "category",
  customAccent: "indigo",
  customAccentHex: "#6366f1",
  surface: "clean",
  density: "comfortable",
  radius: "balanced",
  reducedMotion: false,
  wallpaper: {
    enabled: false,
    opacity: 38,
    blur: 6,
    name: null,
    updatedAt: 0,
  },
  pinnedTools: [],
  recentTools: [],
  toolDefaults: {
    imageQuality: 82,
    defaultImageFormat: "webp",
  },
};

export interface AccentPresetMeta {
  id: Exclude<CustomAccentId, "free">;
  label: string;
  swatchLight: string;
  swatchDark: string;
}

export const ACCENT_PRESETS: AccentPresetMeta[] = [
  { id: "indigo", label: "Índigo", swatchLight: "#4f46e5", swatchDark: "#818cf8" },
  { id: "emerald", label: "Esmeralda", swatchLight: "#059669", swatchDark: "#34d399" },
  { id: "cyan", label: "Ciano", swatchLight: "#0284c7", swatchDark: "#38bdf8" },
  { id: "rose", label: "Coral", swatchLight: "#e11d48", swatchDark: "#fb7185" },
  { id: "amber", label: "Âmbar", swatchLight: "#d97706", swatchDark: "#fbbf24" },
  { id: "mono", label: "Grafite", swatchLight: "#18181b", swatchDark: "#e4e4e7" },
];

const VALID_THEMES = new Set<ThemeMode>(["system", "light", "dark"]);
const VALID_ACCENT_MODES = new Set<AccentMode>(["category", "custom"]);
const VALID_ACCENTS = new Set<CustomAccentId>([
  "indigo",
  "emerald",
  "rose",
  "amber",
  "cyan",
  "mono",
  "free",
]);
const VALID_SURFACES = new Set<SurfaceMode>(["clean", "tinted"]);
const VALID_DENSITIES = new Set<DensityMode>(["comfortable", "compact"]);
const VALID_RADII = new Set<RadiusMode>(["sharp", "balanced", "rounded"]);
const VALID_FORMATS = new Set<DefaultImageFormat>(["webp", "jpeg", "png"]);
const VALID_TOOL_IDS = new Set<ToolId>([
  "pdf-merge",
  "pdf-organize",
  "images-to-pdf",
  "pdf-convert",
  "image-convert",
  "image-compress",
  "ai-remove-bg",
  "media-studio",
  "ai-transcribe",
]);

export function sanitizePreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_PREFERENCES,
      wallpaper: { ...DEFAULT_PREFERENCES.wallpaper },
      toolDefaults: { ...DEFAULT_PREFERENCES.toolDefaults },
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawDefaults =
    obj.toolDefaults && typeof obj.toolDefaults === "object"
      ? (obj.toolDefaults as Record<string, unknown>)
      : {};
  const rawWallpaper =
    obj.wallpaper && typeof obj.wallpaper === "object"
      ? (obj.wallpaper as Record<string, unknown>)
      : {};

  const qualityNum =
    typeof rawDefaults.imageQuality === "number" && Number.isFinite(rawDefaults.imageQuality)
      ? Math.min(100, Math.max(20, Math.round(rawDefaults.imageQuality)))
      : DEFAULT_PREFERENCES.toolDefaults.imageQuality;

  const wpOpacity =
    typeof rawWallpaper.opacity === "number" && Number.isFinite(rawWallpaper.opacity)
      ? Math.min(100, Math.max(10, Math.round(rawWallpaper.opacity)))
      : DEFAULT_PREFERENCES.wallpaper.opacity;

  const wpBlur =
    typeof rawWallpaper.blur === "number" && Number.isFinite(rawWallpaper.blur)
      ? Math.min(24, Math.max(0, Math.round(rawWallpaper.blur)))
      : DEFAULT_PREFERENCES.wallpaper.blur;

  const pinnedTools = Array.isArray(obj.pinnedTools)
    ? Array.from(
        new Set(
          obj.pinnedTools.filter(
            (id): id is ToolId => typeof id === "string" && VALID_TOOL_IDS.has(id as ToolId)
          )
        )
      )
    : [];

  const recentTools = Array.isArray(obj.recentTools)
    ? Array.from(
        new Set(
          obj.recentTools.filter(
            (id): id is ToolId => typeof id === "string" && VALID_TOOL_IDS.has(id as ToolId)
          )
        )
      ).slice(0, 4)
    : [];

  return {
    version: 1,
    theme: VALID_THEMES.has(obj.theme as ThemeMode)
      ? (obj.theme as ThemeMode)
      : DEFAULT_PREFERENCES.theme,
    accentMode: VALID_ACCENT_MODES.has(obj.accentMode as AccentMode)
      ? (obj.accentMode as AccentMode)
      : DEFAULT_PREFERENCES.accentMode,
    customAccent: VALID_ACCENTS.has(obj.customAccent as CustomAccentId)
      ? (obj.customAccent as CustomAccentId)
      : DEFAULT_PREFERENCES.customAccent,
    customAccentHex:
      typeof obj.customAccentHex === "string"
        ? normalizeHex(obj.customAccentHex, DEFAULT_PREFERENCES.customAccentHex)
        : DEFAULT_PREFERENCES.customAccentHex,
    surface: VALID_SURFACES.has(obj.surface as SurfaceMode)
      ? (obj.surface as SurfaceMode)
      : DEFAULT_PREFERENCES.surface,
    density: VALID_DENSITIES.has(obj.density as DensityMode)
      ? (obj.density as DensityMode)
      : DEFAULT_PREFERENCES.density,
    radius: VALID_RADII.has(obj.radius as RadiusMode)
      ? (obj.radius as RadiusMode)
      : DEFAULT_PREFERENCES.radius,
    reducedMotion:
      typeof obj.reducedMotion === "boolean"
        ? obj.reducedMotion
        : DEFAULT_PREFERENCES.reducedMotion,
    wallpaper: {
      enabled:
        typeof rawWallpaper.enabled === "boolean"
          ? rawWallpaper.enabled
          : DEFAULT_PREFERENCES.wallpaper.enabled,
      opacity: wpOpacity,
      blur: wpBlur,
      name: typeof rawWallpaper.name === "string" ? rawWallpaper.name : null,
      updatedAt:
        typeof rawWallpaper.updatedAt === "number" && Number.isFinite(rawWallpaper.updatedAt)
          ? rawWallpaper.updatedAt
          : 0,
    },
    pinnedTools,
    recentTools,
    toolDefaults: {
      imageQuality: qualityNum,
      defaultImageFormat: VALID_FORMATS.has(rawDefaults.defaultImageFormat as DefaultImageFormat)
        ? (rawDefaults.defaultImageFormat as DefaultImageFormat)
        : DEFAULT_PREFERENCES.toolDefaults.defaultImageFormat,
    },
  };
}

export function loadPreferences(): UserPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_PREFERENCES;
  }
  try {
    const raw =
      window.localStorage.getItem(PREFERENCES_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_PREFERENCES_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}

export function resolveDarkMode(theme: ThemeMode): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyPreferencesToDocument(prefs: UserPreferences): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const isDark = resolveDarkMode(prefs.theme);
  root.classList.toggle("dark", isDark);
  root.dataset.theme = prefs.theme;
  root.dataset.accentMode = prefs.accentMode;
  root.dataset.accent = prefs.customAccent;
  root.dataset.surface = prefs.surface;
  root.dataset.density = prefs.density;
  root.dataset.radius = prefs.radius;
  root.dataset.motion = prefs.reducedMotion ? "reduced" : "normal";

  if (prefs.customAccent === "free") {
    const hex = normalizeHex(prefs.customAccentHex, DEFAULT_PREFERENCES.customAccentHex);
    root.style.setProperty("--accent", hex);
    root.style.setProperty("--accent-rgb", hexToRgbTriplet(hex));
    root.style.setProperty("--accent-fg", getContrastForeground(hex));
  } else {
    root.style.removeProperty("--accent");
    root.style.removeProperty("--accent-rgb");
    root.style.removeProperty("--accent-fg");
  }
}

/**
 * Executed inline in <head> before hydration to prevent theme/personalization flash (FOUC).
 */
export const PREFERENCES_INIT_SCRIPT = `(function(){try{var k="${PREFERENCES_STORAGE_KEY}";var raw=localStorage.getItem(k);var p=raw?JSON.parse(raw):{};var t=p.theme||"system";var dark=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;if(dark){r.classList.add("dark");}else{r.classList.remove("dark");}r.dataset.theme=t;r.dataset.accentMode=p.accentMode||"category";var acc=p.customAccent||"indigo";r.dataset.accent=acc;r.dataset.surface=p.surface||"clean";r.dataset.density=p.density||"comfortable";r.dataset.radius=p.radius||"balanced";r.dataset.motion=p.reducedMotion?"reduced":"normal";if(acc==="free"&&typeof p.customAccentHex==="string"&&/^#[0-9a-fA-F]{6}$/.test(p.customAccentHex)){var h=p.customAccentHex.slice(1);var R=parseInt(h.slice(0,2),16),G=parseInt(h.slice(2,4),16),B=parseInt(h.slice(4,6),16);r.style.setProperty("--accent",p.customAccentHex);r.style.setProperty("--accent-rgb",R+" "+G+" "+B);var lum=(0.2126*R+0.7152*G+0.0722*B)/255;r.style.setProperty("--accent-fg",lum>0.58?"#09090b":"#ffffff");}}catch(e){}})();`;
