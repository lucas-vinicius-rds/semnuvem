"use client";

import React, { useCallback, useRef, useState } from "react";
import { MoveHorizontal } from "lucide-react";
import { computeSavingsPercent, formatBytes } from "@/lib/format";

interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  beforeSize: number;
  afterSize: number;
  beforeLabel?: string;
  afterLabel?: string;
  alt?: string;
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeSize,
  afterSize,
  beforeLabel = "Antes (Original)",
  afterLabel = "Depois (Comprimida)",
  alt = "Comparação de imagem",
}: BeforeAfterSliderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(50);
  const [dragging, setDragging] = useState(false);

  const savings = computeSavingsPercent(beforeSize, afterSize);

  const updatePositionFromClientX = useCallback((clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(100, Math.max(0, pct)));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updatePositionFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updatePositionFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface-elevated)]">
      {/* Top comparison bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="text-[var(--fg-muted)]">
            {beforeLabel}:{" "}
            <strong className="font-mono text-[var(--fg)]">{formatBytes(beforeSize)}</strong>
          </span>
          <span className="text-[var(--fg-subtle)]">→</span>
          <span className="text-[var(--fg-muted)]">
            {afterLabel}:{" "}
            <strong className="font-mono text-[var(--fg)]">{formatBytes(afterSize)}</strong>
          </span>
        </div>

        <span
          className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
            savings > 0
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : "bg-[var(--bg-subtle)] text-[var(--fg-muted)]"
          }`}
        >
          {savings > 0
            ? `Economia de ${formatBytes(beforeSize - afterSize)} (-${savings}%)`
            : "Tamanho original preservado (0%)"}
        </span>
      </div>

      {/* Interactive split viewport */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="slider"
        tabIndex={0}
        aria-label="Comparador Antes e Depois"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setPosition((p) => Math.max(0, p - 4));
          if (e.key === "ArrowRight") setPosition((p) => Math.min(100, p + 4));
        }}
        className="checkerboard-bg relative h-[320px] w-full select-none overflow-hidden touch-none cursor-ew-resize sm:h-[420px]"
      >
        {/* After image (full background) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={afterUrl}
          alt={`${alt} - Depois`}
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-contain"
        />

        {/* Before image (clipped left side) */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={beforeUrl}
            alt={`${alt} - Antes`}
            draggable={false}
            className="h-full w-full object-contain"
          />
        </div>

        {/* Corner labels */}
        <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
          Antes • {formatBytes(beforeSize)}
        </span>
        <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
          Depois • {formatBytes(afterSize)}
        </span>

        {/* Divider line & handle */}
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)]"
          style={{ left: `${position}%` }}
        >
          <div
            style={{ backgroundColor: "var(--tool-accent)" }}
            className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-white shadow-lg"
          >
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>
      </div>
    </div>
  );
}
