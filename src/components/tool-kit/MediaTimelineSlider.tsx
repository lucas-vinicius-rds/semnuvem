"use client";

import React, { useCallback, useRef } from "react";
import { Minus, Play, Plus, Square } from "lucide-react";
import { formatTimecode } from "@/engines/media/ffmpegStudio";

interface MediaTimelineSliderProps {
  duration: number;
  startSec: number;
  endSec: number;
  currentTime: number;
  isPreviewingSelection: boolean;
  disabled?: boolean;
  onChangeRange: (start: number, end: number) => void;
  onSeek: (timeSec: number) => void;
  onTogglePreviewSelection: () => void;
  onMarkCurrent: (which: "start" | "end") => void;
}

const MIN_GAP = 0.5;

function parseFriendlyTime(raw: string, fallback: number): number {
  const cleaned = raw.trim();
  if (!cleaned) return fallback;
  if (cleaned.includes(":")) {
    const parts = cleaned.split(":").map(Number);
    if (parts.length === 2 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
      return parts[0] * 60 + parts[1];
    }
  }
  const num = Number(cleaned.replace(",", "."));
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

export function MediaTimelineSlider({
  duration,
  startSec,
  endSec,
  currentTime,
  isPreviewingSelection,
  disabled = false,
  onChangeRange,
  onSeek,
  onTogglePreviewSelection,
  onMarkCurrent,
}: MediaTimelineSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<"start" | "end" | "playhead" | null>(null);

  const safeDuration = Math.max(duration, 0.5);
  const startPct = Math.min(100, Math.max(0, (startSec / safeDuration) * 100));
  const endPct = Math.min(100, Math.max(startPct, (endSec / safeDuration) * 100));
  const playheadPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  const clientXToSeconds = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return 0;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      return Number((ratio * safeDuration).toFixed(1));
    },
    [safeDuration]
  );

  const updateFromPointer = useCallback(
    (clientX: number) => {
      const sec = clientXToSeconds(clientX);
      if (draggingRef.current === "start") {
        const nextStart = Math.min(sec, Math.max(0, Number((endSec - MIN_GAP).toFixed(1))));
        onChangeRange(nextStart, endSec);
        onSeek(nextStart);
      } else if (draggingRef.current === "end") {
        const nextEnd = Math.max(
          sec,
          Math.min(safeDuration, Number((startSec + MIN_GAP).toFixed(1)))
        );
        onChangeRange(startSec, nextEnd);
        onSeek(nextEnd);
      } else if (draggingRef.current === "playhead") {
        onSeek(sec);
      }
    },
    [clientXToSeconds, endSec, startSec, safeDuration, onChangeRange, onSeek]
  );

  const nudge = (which: "start" | "end", delta: number) => {
    if (which === "start") {
      const next = Number(
        Math.min(Math.max(0, startSec + delta), Math.max(0, endSec - MIN_GAP)).toFixed(1)
      );
      onChangeRange(next, endSec);
      onSeek(next);
    } else {
      const next = Number(
        Math.max(Math.min(safeDuration, endSec + delta), Math.min(safeDuration, startSec + MIN_GAP)).toFixed(1)
      );
      onChangeRange(startSec, next);
      onSeek(next);
    }
  };

  const selectedDuration = Math.max(0, endSec - startSec);

  return (
    <div className={`space-y-3 ${disabled ? "pointer-events-none opacity-60" : ""}`}>
      {/* Header summary + preview selection button */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[var(--fg)]">Selecione o trecho na linha do tempo</span>
          <span className="rounded-full bg-[rgb(var(--tool-accent-rgb)/0.14)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--tool-accent)]">
            Duração: {selectedDuration.toFixed(1)}s
          </span>
        </div>

        <button
          type="button"
          onClick={onTogglePreviewSelection}
          style={
            isPreviewingSelection
              ? {
                  borderColor: "var(--tool-accent)",
                  backgroundColor: "rgb(var(--tool-accent-rgb) / 0.18)",
                  color: "var(--tool-accent)",
                }
              : undefined
          }
          className={`inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1 text-[11px] font-semibold transition ${
            isPreviewingSelection
              ? "shadow-xs"
              : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--tool-accent)] hover:text-[var(--tool-accent)]"
          }`}
        >
          {isPreviewingSelection ? (
            <>
              <Square className="h-3 w-3 fill-current" />
              <span>Parar prévia</span>
            </>
          ) : (
            <>
              <Play className="h-3 w-3 fill-current" />
              <span>Reproduzir trecho</span>
            </>
          )}
        </button>
      </div>

      {/* Visual dual-handle timeline */}
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
        <div
          ref={trackRef}
          onPointerDown={(e) => {
            const target = e.target as HTMLElement;
            const role = target.dataset.handle as "start" | "end" | undefined;
            if (role) {
              draggingRef.current = role;
            } else {
              draggingRef.current = "playhead";
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateFromPointer(e.clientX);
          }}
          onPointerUp={(e) => {
            if (draggingRef.current) {
              e.currentTarget.releasePointerCapture(e.pointerId);
              draggingRef.current = null;
            }
          }}
          className="relative flex h-10 w-full cursor-pointer items-center select-none touch-none"
        >
          {/* Base full bar */}
          <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)] ring-1 ring-[var(--border)]">
            {/* Dimmed outside regions + active selected range */}
            <div
              style={{
                left: `${startPct}%`,
                width: `${Math.max(1, endPct - startPct)}%`,
                backgroundColor: "rgb(var(--tool-accent-rgb) / 0.35)",
                borderColor: "var(--tool-accent)",
              }}
              className="absolute inset-y-0 border-x-2"
            />
          </div>

          {/* Live playhead marker */}
          <div
            style={{ left: `${playheadPct}%` }}
            className="pointer-events-none absolute top-1 bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-[var(--fg)] opacity-80"
          />

          {/* Start handle */}
          <div
            data-handle="start"
            role="slider"
            tabIndex={0}
            aria-label="Início do corte"
            aria-valuemin={0}
            aria-valuemax={endSec}
            aria-valuenow={startSec}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") nudge("start", -0.5);
              if (e.key === "ArrowRight") nudge("start", 0.5);
            }}
            style={{
              left: `${startPct}%`,
              backgroundColor: "var(--tool-accent)",
            }}
            className="absolute top-1/2 z-10 flex h-7 w-4 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-[var(--radius-sm)] border-2 border-white shadow-md transition-transform hover:scale-110"
          >
            <span className="pointer-events-none h-3 w-0.5 rounded-full bg-white/90" />
          </div>

          {/* End handle */}
          <div
            data-handle="end"
            role="slider"
            tabIndex={0}
            aria-label="Fim do corte"
            aria-valuemin={startSec}
            aria-valuemax={safeDuration}
            aria-valuenow={endSec}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") nudge("end", -0.5);
              if (e.key === "ArrowRight") nudge("end", 0.5);
            }}
            style={{
              left: `${endPct}%`,
              backgroundColor: "var(--tool-accent)",
            }}
            className="absolute top-1/2 z-10 flex h-7 w-4 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-[var(--radius-sm)] border-2 border-white shadow-md transition-transform hover:scale-110"
          >
            <span className="pointer-events-none h-3 w-0.5 rounded-full bg-white/90" />
          </div>
        </div>

        {/* Scale labels */}
        <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[var(--fg-subtle)]">
          <span>00:00.0</span>
          <span>Atual: {formatTimecode(currentTime)}</span>
          <span>{formatTimecode(safeDuration)}</span>
        </div>
      </div>

      {/* Compact fine-tune controls */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Start fine-tune */}
        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs">
          <div className="space-y-0.5">
            <div className="font-semibold text-[var(--fg-muted)]">Início</div>
            <button
              type="button"
              onClick={() => onMarkCurrent("start")}
              className="text-[11px] font-medium text-[var(--tool-accent)] hover:underline"
            >
              Marcar tempo atual
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => nudge("start", -0.5)}
              title="-0.5s"
              aria-label="Recuar início em meio segundo"
              className="rounded-[var(--radius-sm)] border border-[var(--border)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
            >
              <Minus className="h-3 w-3" />
            </button>
            <input
              type="text"
              key={`start-${startSec}`}
              defaultValue={formatTimecode(startSec)}
              onBlur={(e) => {
                const parsed = parseFriendlyTime(e.target.value, startSec);
                const clamped = Number(
                  Math.min(Math.max(0, parsed), Math.max(0, endSec - MIN_GAP)).toFixed(1)
                );
                onChangeRange(clamped, endSec);
                onSeek(clamped);
              }}
              aria-label="Tempo inicial (MM:SS.d)"
              className="h-7 w-20 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 text-center font-mono text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
            />
            <button
              type="button"
              onClick={() => nudge("start", 0.5)}
              title="+0.5s"
              aria-label="Avançar início em meio segundo"
              className="rounded-[var(--radius-sm)] border border-[var(--border)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* End fine-tune */}
        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs">
          <div className="space-y-0.5">
            <div className="font-semibold text-[var(--fg-muted)]">Fim</div>
            <button
              type="button"
              onClick={() => onMarkCurrent("end")}
              className="text-[11px] font-medium text-[var(--tool-accent)] hover:underline"
            >
              Marcar tempo atual
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => nudge("end", -0.5)}
              title="-0.5s"
              aria-label="Recuar fim em meio segundo"
              className="rounded-[var(--radius-sm)] border border-[var(--border)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
            >
              <Minus className="h-3 w-3" />
            </button>
            <input
              type="text"
              key={`end-${endSec}`}
              defaultValue={formatTimecode(endSec)}
              onBlur={(e) => {
                const parsed = parseFriendlyTime(e.target.value, endSec);
                const clamped = Number(
                  Math.max(
                    Math.min(safeDuration, parsed),
                    Math.min(safeDuration, startSec + MIN_GAP)
                  ).toFixed(1)
                );
                onChangeRange(startSec, clamped);
                onSeek(clamped);
              }}
              aria-label="Tempo final (MM:SS.d)"
              className="h-7 w-20 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 text-center font-mono text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
            />
            <button
              type="button"
              onClick={() => nudge("end", 0.5)}
              title="+0.5s"
              aria-label="Avançar fim em meio segundo"
              className="rounded-[var(--radius-sm)] border border-[var(--border)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
