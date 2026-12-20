"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Pipette } from "lucide-react";
import { hexToRgb, hsvToRgb, normalizeHex, rgbToHex, rgbToHsv, type HSV } from "@/lib/color";

interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  swatches?: string[];
  disabled?: boolean;
  label?: string;
  align?: "left" | "right";
  inline?: boolean;
}

const DEFAULT_SWATCHES = [
  "#ffffff",
  "#f4f4f5",
  "#18181b",
  "#000000",
  "#4f46e5",
  "#0284c7",
  "#059669",
  "#e11d48",
  "#d97706",
  "#7c3aed",
];

interface EyeDropperResult {
  sRGBHex: string;
}
interface EyeDropperConstructor {
  new (): { open: () => Promise<EyeDropperResult> };
}

const subscribeNoop = () => () => {};
const getEyeDropperSupport = () => typeof window !== "undefined" && "EyeDropper" in window;
const getServerEyeDropperSupport = () => false;

function ColorPickerPanel({
  value,
  onChange,
  swatches,
  disabled,
}: {
  value: string;
  onChange: (hex: string) => void;
  swatches: string[];
  disabled?: boolean;
}) {
  const normalized = normalizeHex(value);
  const [prevNormalized, setPrevNormalized] = useState(normalized);
  const [hsv, setHsv] = useState<HSV>(() => rgbToHsv(hexToRgb(normalized)));
  const [editingHex, setEditingHex] = useState<string | null>(null);
  const hasEyeDropper = useSyncExternalStore(
    subscribeNoop,
    getEyeDropperSupport,
    getServerEyeDropperSupport
  );

  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<"sv" | "hue" | null>(null);

  if (normalized !== prevNormalized) {
    setPrevNormalized(normalized);
    setEditingHex(null);
    const nextHsv = rgbToHsv(hexToRgb(normalized));
    setHsv((prev) => ({
      h: nextHsv.s === 0 ? prev.h : nextHsv.h,
      s: nextHsv.s,
      v: nextHsv.v,
    }));
  }

  const emitHsv = useCallback(
    (next: HSV) => {
      setHsv(next);
      const hex = rgbToHex(hsvToRgb(next));
      setPrevNormalized(hex);
      setEditingHex(null);
      onChange(hex);
    },
    [onChange]
  );

  const updateSvFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const rect = svRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const s = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
      const v = Math.min(100, Math.max(0, (1 - (clientY - rect.top) / rect.height) * 100));
      emitHsv({ h: hsv.h, s, v });
    },
    [hsv.h, emitHsv]
  );

  const updateHueFromPointer = useCallback(
    (clientX: number) => {
      const rect = hueRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return;
      const h = Math.min(360, Math.max(0, ((clientX - rect.left) / rect.width) * 360));
      emitHsv({ h, s: hsv.s, v: hsv.v });
    },
    [hsv.s, hsv.v, emitHsv]
  );

  const handleEyeDropper = async () => {
    const ctor = (window as unknown as { EyeDropper?: EyeDropperConstructor }).EyeDropper;
    if (!ctor) return;
    try {
      const eyeDropper = new ctor();
      const res = await eyeDropper.open();
      if (res?.sRGBHex) {
        const picked = normalizeHex(res.sRGBHex);
        setPrevNormalized(picked);
        setEditingHex(null);
        setHsv(rgbToHsv(hexToRgb(picked)));
        onChange(picked);
      }
    } catch {
      // User cancelled eyedropper
    }
  };

  const pureHueHex = rgbToHex(hsvToRgb({ h: hsv.h, s: 100, v: 100 }));

  return (
    <div className={`space-y-3 ${disabled ? "pointer-events-none opacity-60" : ""}`}>
      {/* 2D Saturation / Brightness canvas */}
      <div
        ref={svRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = "sv";
          updateSvFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current === "sv") {
            updateSvFromPointer(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (draggingRef.current === "sv") {
            e.currentTarget.releasePointerCapture(e.pointerId);
            draggingRef.current = null;
          }
        }}
        style={{ backgroundColor: pureHueHex }}
        className="relative h-36 w-full cursor-crosshair select-none overflow-hidden rounded-[var(--radius-md)] ring-1 ring-black/15 touch-none"
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black to-transparent" />
        <span
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            backgroundColor: normalized,
          }}
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
        />
      </div>

      {/* Hue Slider */}
      <div
        ref={hueRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = "hue";
          updateHueFromPointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current === "hue") {
            updateHueFromPointer(e.clientX);
          }
        }}
        onPointerUp={(e) => {
          if (draggingRef.current === "hue") {
            e.currentTarget.releasePointerCapture(e.pointerId);
            draggingRef.current = null;
          }
        }}
        style={{
          background:
            "linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)",
        }}
        className="relative h-3.5 w-full cursor-ew-resize select-none rounded-full ring-1 ring-black/15 touch-none"
      >
        <span
          style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: pureHueHex }}
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
        />
      </div>

      {/* HEX input + Eyedropper */}
      <div className="flex items-center gap-2">
        <span
          className="h-8 w-8 shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-strong)] shadow-inner"
          style={{ backgroundColor: normalized }}
        />
        <div className="relative flex-1">
          <input
            type="text"
            value={editingHex ?? normalized}
            onChange={(e) => {
              const raw = e.target.value;
              setEditingHex(raw);
              if (/^#?[0-9a-fA-F]{6}$/.test(raw.trim())) {
                const valid = normalizeHex(raw);
                setPrevNormalized(valid);
                setHsv(rgbToHsv(hexToRgb(valid)));
                onChange(valid);
              }
            }}
            onBlur={() => setEditingHex(null)}
            spellCheck={false}
            maxLength={7}
            aria-label="Código hexadecimal da cor"
            className="h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 font-mono text-xs uppercase text-[var(--fg)] outline-none focus:border-[var(--accent)]"
          />
        </div>
        {hasEyeDropper && (
          <button
            type="button"
            onClick={handleEyeDropper}
            title="Capturar cor da tela (conta-gotas)"
            aria-label="Capturar cor da tela"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--fg-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
          >
            <Pipette className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Quick Swatches */}
      <div className="grid grid-cols-10 gap-1.5 pt-0.5">
        {swatches.map((swatch) => {
          const normSwatch = normalizeHex(swatch);
          const selected = normSwatch === normalized;
          return (
            <button
              key={swatch}
              type="button"
              onClick={() => {
                setPrevNormalized(normSwatch);
                setEditingHex(null);
                setHsv(rgbToHsv(hexToRgb(normSwatch)));
                onChange(normSwatch);
              }}
              style={{ backgroundColor: normSwatch }}
              title={normSwatch.toUpperCase()}
              aria-label={`Escolher cor ${normSwatch}`}
              className={`flex h-5 w-5 items-center justify-center rounded-full ring-1 ring-black/20 transition hover:scale-110 ${
                selected ? "ring-2 ring-[var(--fg)] ring-offset-1 ring-offset-[var(--surface)]" : ""
              }`}
            >
              {selected && (
                <Check
                  className="h-3 w-3"
                  style={{
                    color: normSwatch === "#ffffff" || normSwatch === "#f4f4f5" ? "#18181b" : "#ffffff",
                  }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ColorPicker({
  value,
  onChange,
  swatches = DEFAULT_SWATCHES,
  disabled = false,
  label,
  align = "left",
  inline = false,
}: ColorPickerProps) {
  const [open, setOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const normalized = normalizeHex(value);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const popoverWidth = 256; // w-64
    const popoverHeight = popoverRef.current?.offsetHeight || 312;
    const gap = 8;
    const margin = 12;

    const fitsBelow = rect.bottom + gap + popoverHeight <= window.innerHeight - margin;
    const fitsAbove = rect.top - gap - popoverHeight >= margin;

    let top: number;
    if (fitsBelow || !fitsAbove) {
      top = Math.min(
        window.innerHeight - popoverHeight - margin,
        Math.max(margin, rect.bottom + gap)
      );
    } else {
      top = Math.max(margin, rect.top - gap - popoverHeight);
    }

    const rawLeft = align === "right" ? rect.right - popoverWidth : rect.left;
    const left = Math.min(
      window.innerWidth - popoverWidth - margin,
      Math.max(margin, rawLeft)
    );

    setPopoverPos({ top, left });
  }, [align]);

  useLayoutEffect(() => {
    if (!open || inline) return;
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, inline, updatePosition]);

  useEffect(() => {
    if (!open || inline) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      const insideTrigger = rootRef.current?.contains(target);
      const insidePopover = popoverRef.current?.contains(target);
      if (!insideTrigger && !insidePopover) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, inline]);

  if (inline) {
    return (
      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
        <ColorPickerPanel
          value={normalized}
          onChange={onChange}
          swatches={swatches}
          disabled={disabled}
        />
      </div>
    );
  }

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={label || "Selecionar cor"}
        className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--border-strong)] disabled:opacity-50"
      >
        <span
          className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/20"
          style={{ backgroundColor: normalized }}
        />
        <span className="font-mono uppercase">{normalized}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[var(--fg-subtle)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            style={
              popoverPos
                ? { top: popoverPos.top, left: popoverPos.left, visibility: "visible" }
                : { top: -9999, left: -9999, visibility: "hidden" }
            }
            className="fixed z-[9999] w-64 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-solid)] p-3.5 shadow-2xl"
          >
            <ColorPickerPanel
              value={normalized}
              onChange={onChange}
              swatches={swatches}
              disabled={disabled}
            />
          </div>,
          document.body
        )}
    </div>
  );
}
