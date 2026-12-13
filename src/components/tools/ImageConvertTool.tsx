"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftRight, Info, Loader2, X } from "lucide-react";
import { getToolById } from "@/registry/tools";
import { ToolShell } from "@/components/tool-kit/ToolShell";
import { DropzoneArea } from "@/components/tool-kit/DropzoneArea";
import {
  ProcessingQueue,
  type QueueDisplayItem,
  type QueueItemStatus,
} from "@/components/tool-kit/ProcessingQueue";
import { ResultActions } from "@/components/tool-kit/ResultActions";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { useObjectUrls } from "@/hooks/useObjectUrls";
import { usePreferences } from "@/components/preferences/PreferencesProvider";
import {
  detectImageCapabilities,
  type ImageEncodingCapabilities,
} from "@/engines/image/capabilities";
import {
  convertSingleImage,
  isHeicFile,
  type TargetImageFormat,
} from "@/engines/image/convertImages";
import { formatBytes, triggerBlobDownload } from "@/lib/format";

interface ConvertEntry {
  id: string;
  file: File;
  inputPreviewUrl: string | null;
  status: QueueItemStatus;
  outputBlob?: Blob;
  outputName?: string;
  outputPreviewUrl?: string;
  error?: string;
}

const FORMAT_OPTIONS: { id: TargetImageFormat; label: string; desc: string }[] = [
  { id: "webp", label: "WebP", desc: "Leve e moderno" },
  { id: "jpeg", label: "JPG", desc: "Compatibilidade universal" },
  { id: "png", label: "PNG", desc: "Sem perdas + transparência" },
  { id: "avif", label: "AVIF", desc: "Compressão de nova geração" },
];

const JPG_BG_SWATCHES = [
  "#ffffff",
  "#f4f4f5",
  "#e4e4e7",
  "#18181b",
  "#000000",
  "#fef3c7",
  "#dbeafe",
  "#dcfce7",
  "#fce7f3",
  "#ede9fe",
];

export function ImageConvertTool() {
  const tool = getToolById("image-convert")!;
  const { prefs, hydrated } = usePreferences();
  const { createUrl, revokeUrl, revokeAll } = useObjectUrls();

  const [capabilities, setCapabilities] = useState<ImageEncodingCapabilities>({
    webp: true,
    avif: true,
  });
  const [targetFormat, setTargetFormat] = useState<TargetImageFormat>("webp");
  const [quality, setQuality] = useState<number>(82);
  const [jpegBg, setJpegBg] = useState<string>("#ffffff");
  const [initializedFromPrefs, setInitializedFromPrefs] = useState(false);

  const [items, setItems] = useState<ConvertEntry[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [avifTooltipPos, setAvifTooltipPos] = useState<{ top: number; left: number } | null>(null);
  const avifAnchorRef = useRef<HTMLDivElement>(null);

  const showAvifTooltip = useCallback(() => {
    const el = avifAnchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tipWidth = 288; // w-72
    const margin = 12;
    const rawLeft = rect.right - tipWidth;
    const left = Math.min(window.innerWidth - tipWidth - margin, Math.max(margin, rawLeft));
    const top = rect.bottom + 8;
    setAvifTooltipPos({ top, left });
  }, []);

  const hideAvifTooltip = useCallback(() => {
    setAvifTooltipPos(null);
  }, []);

  useEffect(() => {
    detectImageCapabilities().then(setCapabilities);
  }, []);

  useEffect(() => {
    if (hydrated && !initializedFromPrefs) {
      setTargetFormat(prefs.toolDefaults.defaultImageFormat);
      setQuality(prefs.toolDefaults.imageQuality);
      setInitializedFromPrefs(true);
    }
  }, [hydrated, initializedFromPrefs, prefs.toolDefaults]);

  const handleFilesAccepted = useCallback(
    (files: File[]) => {
      const added: ConvertEntry[] = files.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        inputPreviewUrl: isHeicFile(file) ? null : createUrl(file),
        status: "pending",
      }));
      setItems((prev) => [...prev, ...added]);
    },
    [createUrl]
  );

  const handleRemove = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        revokeUrl(target.inputPreviewUrl);
        revokeUrl(target.outputPreviewUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
    if (previewItemId === id) setPreviewItemId(null);
  };

  const handleClear = () => {
    revokeAll();
    setItems([]);
    setProgress(0);
    setPreviewItemId(null);
  };

  const handleConvertAll = async () => {
    if (items.length === 0 || isProcessing) return;
    setIsProcessing(true);
    setProgress(2);

    const snapshot = [...items];
    for (let i = 0; i < snapshot.length; i++) {
      const entry = snapshot[i];
      setItems((prev) =>
        prev.map((item) =>
          item.id === entry.id ? { ...item, status: "processing", error: undefined } : item
        )
      );

      try {
        const res = await convertSingleImage(entry.file, {
          format: targetFormat,
          quality,
          jpegBackground: jpegBg,
        });
        const outUrl = createUrl(res.blob);

        setItems((prev) =>
          prev.map((item) => {
            if (item.id !== entry.id) return item;
            if (item.outputPreviewUrl) revokeUrl(item.outputPreviewUrl);
            return {
              ...item,
              status: "done",
              outputBlob: res.blob,
              outputName: res.outputName,
              outputPreviewUrl: outUrl,
              error: undefined,
            };
          })
        );
      } catch (err) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  status: "error",
                  error: err instanceof Error ? err.message : "Erro ao converter.",
                }
              : item
          )
        );
      }

      setProgress(Math.round(((i + 1) / snapshot.length) * 100));
      await new Promise((r) => setTimeout(r, 0));
    }

    setIsProcessing(false);
  };

  const handleDownloadOne = (id: string) => {
    const found = items.find((i) => i.id === id);
    if (found?.outputBlob && found.outputName) {
      triggerBlobDownload(found.outputBlob, found.outputName);
    }
  };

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
        thumbnailUrl: item.outputPreviewUrl || item.inputPreviewUrl || undefined,
        badge: isHeicFile(item.file) ? "HEIC" : targetFormat.toUpperCase(),
      })),
    [items, targetFormat]
  );

  const previewItem = items.find((i) => i.id === previewItemId) || null;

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
            ? "Adicionar mais imagens ao lote"
            : "Arraste imagens (PNG, JPG, WebP, AVIF ou HEIC) ou cole com Ctrl+V"
        }
        onFilesAccepted={handleFilesAccepted}
      />

      {/* Conversion Controls */}
      <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              Formato de saída
            </label>
            {!capabilities.avif && (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                <Info className="h-3.5 w-3.5" />
                <span>AVIF indisponível neste navegador</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FORMAT_OPTIONS.map((fmt) => {
              const unsupported =
                (fmt.id === "avif" && !capabilities.avif) ||
                (fmt.id === "webp" && !capabilities.webp);
              const active = targetFormat === fmt.id;
              const isAvif = fmt.id === "avif";

              return (
                <div
                  key={fmt.id}
                  ref={isAvif ? avifAnchorRef : undefined}
                  onMouseEnter={isAvif ? showAvifTooltip : undefined}
                  onMouseLeave={isAvif ? hideAvifTooltip : undefined}
                  onFocus={isAvif ? showAvifTooltip : undefined}
                  onBlur={isAvif ? hideAvifTooltip : undefined}
                  className="relative"
                >
                  <button
                    type="button"
                    disabled={unsupported || isProcessing}
                    onClick={() => setTargetFormat(fmt.id)}
                    style={
                      active
                        ? {
                            borderColor: "var(--tool-accent)",
                            backgroundColor: "rgb(var(--tool-accent-rgb) / 0.1)",
                          }
                        : undefined
                    }
                    className={`w-full rounded-[var(--radius-md)] border p-2.5 text-left transition ${
                      unsupported
                        ? "cursor-help border-dashed border-[var(--border)] opacity-60"
                        : active
                          ? ""
                          : "border-[var(--border)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-semibold text-[var(--fg)]">{fmt.label}</span>
                      {isAvif ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--fg-subtle)]">
                          {unsupported && <span>Indisp.</span>}
                          <Info className="h-3 w-3" />
                        </span>
                      ) : unsupported ? (
                        <span className="text-[10px] text-[var(--fg-subtle)]">Indisp.</span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">{fmt.desc}</p>
                  </button>

                  {/* Rich hover tooltip for AVIF browser compatibility (portaled above backdrop-filter cards) */}
                  {isAvif &&
                    avifTooltipPos &&
                    typeof document !== "undefined" &&
                    createPortal(
                      <div
                        role="tooltip"
                        style={{ top: avifTooltipPos.top, left: avifTooltipPos.left }}
                        className="pointer-events-none fixed z-[9999] w-72 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-solid)] p-3.5 text-xs leading-relaxed text-[var(--fg)] shadow-2xl"
                      >
                        <div className="font-semibold text-[var(--fg)]">
                          {unsupported
                            ? "Por que AVIF não está disponível neste navegador?"
                            : "Sobre a exportação nativa em AVIF"}
                        </div>
                        <p className="mt-1.5 text-[11px] text-[var(--fg-muted)]">
                          O <strong>Firefox</strong> já consegue <em>abrir e visualizar</em> arquivos
                          AVIF, mas ainda não oferece codificação nativa via{" "}
                          <code className="rounded bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[10px]">
                            canvas.toBlob(&quot;image/avif&quot;)
                          </code>{" "}
                          para salvar imagens 100% localmente sem servidor.
                        </p>
                        <div className="mt-2 rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] p-2 text-[11px]">
                          <span className="font-semibold text-[var(--fg)]">
                            Navegadores com exportação AVIF:
                          </span>
                          <p className="mt-0.5 text-[var(--fg-muted)]">
                            Google Chrome, Microsoft Edge, Brave, Opera (Chromium modernos) e Safari
                            recente (macOS/iOS).
                          </p>
                        </div>
                        <p className="mt-1.5 text-[10px] text-[var(--fg-subtle)]">
                          Dica: use <strong>WebP</strong> para excelente compressão em 100% dos
                          navegadores.
                        </p>
                      </div>,
                      document.body
                    )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-end gap-5">
            {targetFormat !== "png" && (
              <div className="w-56 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--fg-muted)]">Qualidade</span>
                  <span className="font-mono font-semibold text-[var(--tool-accent)]">
                    {quality}%
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={quality}
                  disabled={isProcessing}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-[var(--tool-accent)]"
                />
              </div>
            )}

            {targetFormat === "jpeg" && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--fg-muted)]">
                  Fundo (transparência)
                </span>
                <ColorPicker
                  value={jpegBg}
                  onChange={setJpegBg}
                  swatches={JPG_BG_SWATCHES}
                  disabled={isProcessing}
                  label="Cor de fundo para JPG"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={items.length === 0 || isProcessing}
            onClick={handleConvertAll}
            style={{ backgroundColor: "var(--tool-accent)" }}
            className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isProcessing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowLeftRight className="h-4 w-4" />
            )}
            <span>
              {isProcessing
                ? `Convertendo... ${progress}%`
                : items.length > 0
                  ? `Converter ${items.length} ${items.length === 1 ? "imagem" : "imagens"} para ${targetFormat.toUpperCase()}`
                  : "Adicione imagens para converter"}
            </span>
          </button>
        </div>
      </div>

      {completedResults.length > 0 && (
        <ResultActions
          results={completedResults}
          zipFilename={`semnuvem-convertidas-${targetFormat}.zip`}
          onClear={handleClear}
        />
      )}

      <ProcessingQueue
        items={queueItems}
        progressPercent={progress}
        isProcessing={isProcessing}
        onSelect={(id) => setPreviewItemId(id)}
        onDownload={handleDownloadOne}
        onRemove={handleRemove}
      />

      {/* Quick Preview Modal */}
      {previewItem && (previewItem.outputPreviewUrl || previewItem.inputPreviewUrl) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewItemId(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface-solid)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--fg)]">
                  {previewItem.outputName || previewItem.file.name}
                </p>
                <p className="font-mono text-xs text-[var(--fg-muted)]">
                  {formatBytes(previewItem.file.size)}
                  {previewItem.outputBlob ? ` → ${formatBytes(previewItem.outputBlob.size)}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItemId(null)}
                className="rounded-[var(--radius-sm)] p-1.5 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="checkerboard-bg flex max-h-[75vh] items-center justify-center overflow-auto p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewItem.outputPreviewUrl || previewItem.inputPreviewUrl || ""}
                alt={previewItem.file.name}
                className="max-h-[68vh] max-w-full rounded-xs object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </ToolShell>
  );
}
