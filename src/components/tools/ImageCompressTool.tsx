"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Flame, Gauge, Loader2, RefreshCw } from "lucide-react";
import { getToolById } from "@/registry/tools";
import { ToolShell } from "@/components/tool-kit/ToolShell";
import { DropzoneArea } from "@/components/tool-kit/DropzoneArea";
import { BeforeAfterSlider } from "@/components/tool-kit/BeforeAfterSlider";
import {
  ProcessingQueue,
  type QueueDisplayItem,
  type QueueItemStatus,
} from "@/components/tool-kit/ProcessingQueue";
import { ResultActions } from "@/components/tool-kit/ResultActions";
import { useObjectUrls } from "@/hooks/useObjectUrls";
import { usePreferences } from "@/components/preferences/PreferencesProvider";
import {
  COMPRESSION_PRESETS,
  compressSingleImage,
  type CompressImageOptions,
  type CompressionPreset,
} from "@/engines/image/compressImages";
import { triggerBlobDownload } from "@/lib/format";

interface CompressEntry {
  id: string;
  file: File;
  originalUrl: string;
  status: QueueItemStatus;
  outputBlob?: Blob;
  outputUrl?: string;
  outputName?: string;
  keptOriginal?: boolean;
  error?: string;
}

const MAX_DIM_OPTIONS = [
  { label: "Manter resolução original", value: 0 },
  { label: "Máx. 2560px (2K)", value: 2560 },
  { label: "Máx. 1920px (Full HD)", value: 1920 },
  { label: "Máx. 1280px (Web leve)", value: 1280 },
];

function getPixelLevelLabel(block: number): string {
  if (block <= 5) return "Sutil";
  if (block <= 10) return "Clássico";
  if (block <= 17) return "Pesado";
  return "Batata 144p";
}

export function ImageCompressTool() {
  const tool = getToolById("image-compress")!;
  const { prefs, hydrated } = usePreferences();
  const { createUrl, revokeUrl, revokeAll } = useObjectUrls();

  const [preset, setPreset] = useState<CompressionPreset>("balanced");
  const [quality, setQuality] = useState<number>(75);
  const [maxDim, setMaxDim] = useState<number>(0);

  // Meme / Pixelated mode controls
  const [pixelBlockSize, setPixelBlockSize] = useState<number>(10);
  const [memeJpegQuality, setMemeJpegQuality] = useState<number>(8);
  const [deepFry, setDeepFry] = useState<boolean>(false);

  const [initializedFromPrefs, setInitializedFromPrefs] = useState(false);

  const [items, setItems] = useState<CompressEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const runCounterRef = useRef(0);

  useEffect(() => {
    if (hydrated && !initializedFromPrefs) {
      setQuality(prefs.toolDefaults.imageQuality);
      setInitializedFromPrefs(true);
    }
  }, [hydrated, initializedFromPrefs, prefs.toolDefaults.imageQuality]);

  const buildCurrentOptions = useCallback(
    (overrides?: {
      preset?: CompressionPreset;
      quality?: number;
      maxDim?: number;
      pixelBlockSize?: number;
      memeJpegQuality?: number;
      deepFry?: boolean;
    }): CompressImageOptions => {
      const p = overrides?.preset ?? preset;
      const q = overrides?.quality ?? quality;
      const md = overrides?.maxDim ?? maxDim;
      const pb = overrides?.pixelBlockSize ?? pixelBlockSize;
      const mq = overrides?.memeJpegQuality ?? memeJpegQuality;
      const df = overrides?.deepFry ?? deepFry;

      return {
        quality: q,
        maxWidthOrHeight: md > 0 ? md : undefined,
        memeMode: p === "meme",
        pixelBlockSize: pb,
        memeJpegQuality: mq,
        deepFry: df,
      };
    },
    [preset, quality, maxDim, pixelBlockSize, memeJpegQuality, deepFry]
  );

  const runCompressionBatch = useCallback(
    async (targetEntries: CompressEntry[], opts: CompressImageOptions) => {
      if (targetEntries.length === 0) return;
      const runId = ++runCounterRef.current;
      setIsProcessing(true);
      setProgress(5);

      for (let i = 0; i < targetEntries.length; i++) {
        if (runCounterRef.current !== runId) return;
        const entry = targetEntries[i];

        setItems((prev) =>
          prev.map((item) =>
            item.id === entry.id ? { ...item, status: "processing", error: undefined } : item
          )
        );

        try {
          const result = await compressSingleImage(entry.file, opts);

          if (runCounterRef.current !== runId) return;
          const outUrl = createUrl(result.blob);

          setItems((prev) =>
            prev.map((item) => {
              if (item.id !== entry.id) return item;
              if (item.outputUrl) revokeUrl(item.outputUrl);
              return {
                ...item,
                status: "done",
                outputBlob: result.blob,
                outputUrl: outUrl,
                outputName: result.outputName,
                keptOriginal: result.keptOriginal,
                error: undefined,
              };
            })
          );
        } catch (err) {
          if (runCounterRef.current !== runId) return;
          setItems((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    status: "error",
                    error: err instanceof Error ? err.message : "Erro ao comprimir.",
                  }
                : item
            )
          );
        }

        setProgress(Math.round(((i + 1) / targetEntries.length) * 100));
      }

      if (runCounterRef.current === runId) {
        setIsProcessing(false);
      }
    },
    [createUrl, revokeUrl]
  );

  const handleFilesAccepted = useCallback(
    (files: File[]) => {
      const added: CompressEntry[] = files.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        originalUrl: createUrl(file),
        status: "pending",
      }));

      setItems((prev) => [...prev, ...added]);
      setSelectedId((prev) => prev || added[0]?.id || null);

      void runCompressionBatch(added, buildCurrentOptions());
    },
    [createUrl, buildCurrentOptions, runCompressionBatch]
  );

  const handleApplyPreset = (nextPreset: CompressionPreset) => {
    const cfg = COMPRESSION_PRESETS[nextPreset];
    setPreset(nextPreset);
    const nextQuality = nextPreset === "meme" ? quality : cfg.quality;
    const nextMaxDim = nextPreset === "meme" ? 0 : cfg.maxDim || 0;

    if (nextPreset !== "meme") {
      setQuality(nextQuality);
      setMaxDim(nextMaxDim);
    }

    if (items.length > 0 && !isProcessing) {
      void runCompressionBatch(
        items,
        buildCurrentOptions({
          preset: nextPreset,
          quality: nextQuality,
          maxDim: nextMaxDim,
        })
      );
    }
  };

  const handleRecompressAll = () => {
    if (items.length === 0 || isProcessing) return;
    void runCompressionBatch(items, buildCurrentOptions());
  };

  const handleRemove = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        revokeUrl(target.originalUrl);
        revokeUrl(target.outputUrl);
      }
      const next = prev.filter((i) => i.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleClear = () => {
    runCounterRef.current++;
    revokeAll();
    setItems([]);
    setSelectedId(null);
    setProgress(0);
    setIsProcessing(false);
  };

  const handleDownloadOne = (id: string) => {
    const found = items.find((i) => i.id === id);
    if (found?.outputBlob && found.outputName) {
      triggerBlobDownload(found.outputBlob, found.outputName);
    }
  };

  const selectedEntry = useMemo(
    () => items.find((i) => i.id === selectedId) || items[0] || null,
    [items, selectedId]
  );

  const completedResults = useMemo(
    () =>
      items
        .filter((i) => i.status === "done" && i.outputBlob && i.outputName)
        .map((i) => ({
          name: i.outputName!,
          blob: i.outputBlob!,
          originalSize: i.file.size,
        })),
    [items]
  );

  const queueItems: QueueDisplayItem[] = useMemo(
    () =>
      items.map((item) => ({
        id: item.id,
        name: item.file.name,
        outputName: item.outputName,
        originalSize: item.file.size,
        resultSize: item.outputBlob?.size,
        status: item.status,
        error: item.error,
        thumbnailUrl: item.outputUrl || item.originalUrl,
        badge:
          preset === "meme"
            ? "PIXELADO"
            : item.keptOriginal
              ? "Original mantido"
              : undefined,
        selected: selectedEntry?.id === item.id,
      })),
    [items, selectedEntry, preset]
  );

  const isMemeMode = preset === "meme";

  return (
    <ToolShell tool={tool}>
      <DropzoneArea
        acceptAttr={tool.acceptAttr}
        acceptedExtensions={tool.acceptedExtensions}
        multiple
        allowPaste
        compact={items.length > 0}
        disabled={isProcessing}
        title={
          items.length > 0
            ? "Adicionar mais imagens para comprimir"
            : "Arraste imagens (JPG, PNG ou WebP) ou cole com Ctrl+V"
        }
        onFilesAccepted={handleFilesAccepted}
      />

      {/* Compression Settings */}
      <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(COMPRESSION_PRESETS) as CompressionPreset[]).map((key) => {
            const p = COMPRESSION_PRESETS[key];
            const active = preset === key;
            const isMemeCard = key === "meme";
            return (
              <button
                key={key}
                type="button"
                disabled={isProcessing}
                onClick={() => handleApplyPreset(key)}
                style={
                  active
                    ? {
                        borderColor: "var(--tool-accent)",
                        backgroundColor: "rgb(var(--tool-accent-rgb) / 0.1)",
                      }
                    : undefined
                }
                className={`rounded-[var(--radius-md)] border p-3 text-left transition ${
                  active ? "" : "border-[var(--border)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fg)]">
                    {isMemeCard && <Flame className="h-3.5 w-3.5 text-amber-500" />}
                    <span>{p.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--tool-accent)]">
                    {p.badge || `${p.quality}%`}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">{p.desc}</p>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-4 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-end sm:justify-between">
          {isMemeMode ? (
            <div className="flex flex-wrap items-end gap-5">
              <div className="w-56 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--fg-muted)]">Pixelização</span>
                  <span className="font-mono font-semibold text-[var(--tool-accent)]">
                    {pixelBlockSize}x • {getPixelLevelLabel(pixelBlockSize)}
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={24}
                  value={pixelBlockSize}
                  disabled={isProcessing}
                  onChange={(e) => setPixelBlockSize(Number(e.target.value))}
                  className="w-full accent-[var(--tool-accent)]"
                />
              </div>

              <div className="w-52 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--fg-muted)]">Qualidade JPEG</span>
                  <span className="font-mono font-semibold text-[var(--tool-accent)]">
                    {memeJpegQuality}%
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={35}
                  value={memeJpegQuality}
                  disabled={isProcessing}
                  onChange={(e) => setMemeJpegQuality(Number(e.target.value))}
                  className="w-full accent-[var(--tool-accent)]"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-medium text-[var(--fg)]">
                <input
                  type="checkbox"
                  checked={deepFry}
                  disabled={isProcessing}
                  onChange={(e) => setDeepFry(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--tool-accent)]"
                />
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                <span>Modo Fritura (Deep-Fry)</span>
              </label>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-5">
              <div className="w-56 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--fg-muted)]">Qualidade alvo</span>
                  <span className="font-mono font-semibold text-[var(--tool-accent)]">
                    {quality}%
                  </span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={95}
                  value={quality}
                  disabled={isProcessing}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-[var(--tool-accent)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--fg-muted)]">
                  Dimensão máxima
                </label>
                <select
                  value={maxDim}
                  disabled={isProcessing}
                  onChange={(e) => setMaxDim(Number(e.target.value))}
                  className="h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
                >
                  {MAX_DIM_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {items.length > 0 && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleRecompressAll}
              style={{ backgroundColor: "var(--tool-accent)" }}
              className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-50"
            >
              {isProcessing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              <span>
                {isProcessing
                  ? `Comprimindo... ${progress}%`
                  : isMemeMode
                    ? "Aplicar efeito Pixelado"
                    : "Reaplicar configuração"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Before / After Slider */}
      {selectedEntry &&
        selectedEntry.status === "done" &&
        selectedEntry.outputUrl &&
        selectedEntry.outputBlob && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--fg)]">
                <Gauge className="h-4 w-4 text-[var(--tool-accent)]" />
                <span>Comparador interativo — {selectedEntry.file.name}</span>
              </span>
              <span className="text-[11px]">Arraste a barra central para inspecionar</span>
            </div>

            <BeforeAfterSlider
              beforeUrl={selectedEntry.originalUrl}
              afterUrl={selectedEntry.outputUrl}
              beforeSize={selectedEntry.file.size}
              afterSize={selectedEntry.outputBlob.size}
              afterLabel={isMemeMode ? "Depois (Pixelado)" : "Depois (Comprimida)"}
              alt={selectedEntry.file.name}
            />
          </div>
        )}

      {completedResults.length > 0 && (
        <ResultActions
          results={completedResults}
          zipFilename={isMemeMode ? "semnuvem-pixeladas.zip" : "semnuvem-comprimidas.zip"}
          onClear={handleClear}
        />
      )}

      <ProcessingQueue
        items={queueItems}
        progressPercent={progress}
        isProcessing={isProcessing}
        onSelect={(id) => setSelectedId(id)}
        onDownload={handleDownloadOne}
        onRemove={handleRemove}
      />
    </ToolShell>
  );
}
