"use client";

import React from "react";
import { usePreferences } from "./PreferencesProvider";

export function BackgroundLayer() {
  const { prefs, wallpaperUrl } = usePreferences();

  if (!wallpaperUrl || !prefs.wallpaper.enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={wallpaperUrl}
        alt=""
        style={{
          opacity: prefs.wallpaper.opacity / 100,
          filter: prefs.wallpaper.blur > 0 ? `blur(${prefs.wallpaper.blur}px)` : undefined,
          transform: prefs.wallpaper.blur > 0 ? "scale(1.06)" : undefined,
        }}
        className="h-full w-full object-cover transition-[opacity,filter] duration-200"
      />
      {/* Subtle contrast scrim so typography remains effortlessly legible */}
      <div className="absolute inset-0 bg-gradient-to-b from-[var(--bg)]/45 via-transparent to-[var(--bg)]/60" />
    </div>
  );
}
