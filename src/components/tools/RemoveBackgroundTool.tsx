"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Eraser, HardDriveDownload, Loader2, Sparkles } from "lucide-react";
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
import { ColorPicker } from "@/components/ui/ColorPicker";
import { useObjectUrls } from "@/hooks/useObjectUrls";
import {
  BG_MODELS,
  exportCutoutBlob,
  removeImageBackground,
  type BgModelId,
  type BgOutputFormat,
  type BgRemovalProgress,
} from "@/engines/ai/removeBackground";
import { triggerBlobDownload } from "@/lib/format";

interface BgRemovalEntry {
  id: string;
  file: File;
  originalUrl: string;
  status: QueueItemStatus;
  cutoutPngBlob?: Blob;
  exportBlob?: Blob;
  exportUrl?: string;
  outputName?: string;
  error?: string;
}

const BG_COLOR_SWATCHES = [
  "#ffffff",
  "#f4f4f5",
  "#18181b",
  "#000000",
  "#4f46e5",
  "#0284c7",
  "#10b981",
  "#f43f5e",
  "#f59e0b",
  "#8b5cf6",
];

export function RemoveBackgroundTool() {
  const tool = getToolById("ai-remove-bg")!;
  const { createUrl, revokeUrl, revokeAll } = useObjectUrls();

  const [model, setModel] = useState<BgModelId>("isnet_quint8");
  const [bgMode, setBgMode] = useState<"transparent" | "solid">("transparent");
  const [solidColor, setSolidColor] = useState("#ffffff");
  const [outputFormat, setOutputFormat] = useState<BgOutputFormat>("png");

  const [items, setItems] = useState<BgRemovalEntry[]>([]);
  const itemsRef = useRef<BgRemovalEntry[]>(items);
  itemsRef.current = items;
  const exportConfigRef = useRef({ bgMode, solidColor, outputFormat });
  exportConfigRef.current = { bgMode, solidColor, outputFormat };
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusInfo, setStatusInfo] = useState<BgRemovalProgress | null>(null);

  const handleFilesAccepted = useCallback(
    (files: File[]) => {
      const added: BgRemovalEntry[] = files.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        originalUrl: createUrl(file),
        status: "pending",
      }));
      setItems((prev) => [...prev, ...added]);
      setSelectedId((prev) => prev || added[0]?.id || null);
    },
    [createUrl]
  );

  // Re-composite already cut-out items (debounced so dragging the color picker doesn't flood canvas work)
  useEffect(() => {
    const doneItems = itemsRef.current.filter((i) => i.status === "done" && i.cutoutPngBlob);
    if (doneItems.length === 0) return;

    let cancelled = false;
    const effectiveFormat: BgOutputFormat =
      bgMode === "transparent" && outputFormat === "jpeg" ? "png" : outputFormat;
    const effectiveBg = bgMode === "solid" ? solidColor : null;

    const timer = window.setTimeout(() => {
      const snapshot = itemsRef.current.filter((i) => i.status === "done" && i.cutoutPngBlob);
      if (snapshot.length === 0) return;

      Promise.all(
        snapshot.map(async (entry) => {
          const res = await exportCutoutBlob(entry.cutoutPngBlob!, entry.file.name, {
            backgroundColor: effectiveBg,
            format: effectiveFormat,
          });
          return { id: entry.id, ...res };
        })
      ).then((updated) => {
        if (cancelled) return;
        const staleUrls: string[] = [];
        const byId = new Map(
          updated.map((u) => {
            const prevItem = itemsRef.current.find((item) => item.id === u.id);
            if (prevItem?.exportUrl) staleUrls.push(prevItem.exportUrl);
            return [u.id, { ...u, exportUrl: createUrl(u.blob) }];
          })
        );
        setItems((prev) =>
          prev.map((item) => {
            const match = byId.get(item.id);
            if (!match) return item;
            return {
              ...item,
              exportBlob: match.blob,
              exportUrl: match.exportUrl,
              outputName: match.outputName,
            };
          })
        );
        staleUrls.forEach((url) => revokeUrl(url));
      });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bgMode, solidColor, outputFormat, createUrl, revokeUrl]);

  const handleProcessPending = async (reprocessAll = false) => {
    const targets = reprocessAll
      ? items
      : items.filter((i) => i.status === "pending" || i.status === "error");
    if (targets.length === 0 || isProcessing) return;

    setIsProcessing(true);

    for (let idx = 0; idx < targets.length; idx++) {
      const entry = targets[idx];
      setItems((prev) =>
        prev.map((item) =>
          item.id === entry.id ? { ...item, status: "processing", error: undefined } : item
        )
      );

      try {
        const cutoutPng = await removeImageBackground(entry.file, model, (info) => {
          setStatusInfo(info);
        });

        const { bgMode: curBgMode, solidColor: curColor, outputFormat: curFmt } =
          exportConfigRef.current;
        const effectiveBg = curBgMode === "solid" ? curColor : null;
        const effectiveFormat: BgOutputFormat =
          curBgMode === "transparent" && curFmt === "jpeg" ? "png" : curFmt;

        const exported = await exportCutoutBlob(cutoutPng, entry.file.name, {
          backgroundColor: effectiveBg,
          format: effectiveFormat,
        });
        const exportUrl = createUrl(exported.blob);
        const prevUrl = itemsRef.current.find((i) => i.id === entry.id)?.exportUrl;

        setItems((prev) =>
          prev.map((item) => {
            if (item.id !== entry.id) return item;
            return {
              ...item,
              status: "done",
              cutoutPngBlob: cutoutPng,
              exportBlob: exported.blob,
              exportUrl,
              outputName: exported.outputName,
              error: undefined,
            };
          })
        );
        if (prevUrl) revokeUrl(prevUrl);
        setSelectedId(entry.id);
      } catch (err) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  status: "error",
                  error:
                    err instanceof Error
                      ? err.message
                      : "Não foi possível remover o fundo desta imagem.",
                }
              : item
          )
        );
      }
    }

    setStatusInfo(null);
    setIsProcessing(false);
  };

  const handleRemove = (id: string) => {
    const target = itemsRef.current.find((i) => i.id === id);
    const next = itemsRef.current.filter((i) => i.id !== id);
    setItems(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id || null);
    }
    if (target) {
      revokeUrl(target.originalUrl);
      revokeUrl(target.exportUrl);
    }
  };

  const handleClear = () => {
    revokeAll();
    setItems([]);
    setSelectedId(null);
    setStatusInfo(null);
  };

  const handleDownloadOne = (id: string) => {
    const found = items.find((i) => i.id === id);
    if (found?.exportBlob && found.outputName) {
      triggerBlobDownload(found.exportBlob, found.outputName);
    }
  };

  const selectedEntry = useMemo(
    () => items.find((i) => i.id === selectedId) || items[0] || null,
    [items, selectedId]
  );

  const pendingCount = items.filter((i) => i.status === "pending" || i.status === "error").length;
  const completedResults = useMemo(
    () =>
      items
        .filter((i) => i.status === "done" && i.exportBlob && i.outputName)
        .map((i) => ({
          name: i.outputName!,
          blob: i.exportBlob!,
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
        resultSize: item.exportBlob?.size,
        status: item.status,
        error: item.error,
        thumbnailUrl: item.exportUrl || item.originalUrl,
        badge: bgMode === "transparent" ? "PNG" : outputFormat.toUpperCase(),
        selected: selectedEntry?.id === item.id,
      })),
    [items, selectedEntry, bgMode, outputFormat]
  );

  return (
    <ToolShell tool={tool}>
      {/* First-use model cache banner */}
      <div className="flex items-start gap-2.5 rounded-[var(--radius-lg)] border border-[rgb(var(--tool-accent-rgb)/0.3)] bg-[rgb(var(--tool-accent-rgb)/0.07)] px-4 py-3 text-xs text-[var(--fg-muted)]">
        <HardDriveDownload className="mt-0.5 h-4 w-4 shrink-0 text-[var(--tool-accent)]" />
        <span>
          <strong className="text-[var(--fg)]">IA 100% no seu navegador:</strong> no primeiro uso,
          o modelo escolhido é baixado uma única vez e salvo em cache local. Suas fotos nunca saem
          do seu dispositivo.
        </span>
      </div>

      <DropzoneArea
        acceptAttr={tool.acceptAttr}
        acceptedExtensions={tool.acceptedExtensions}
        multiple
        allowPaste
        compact={items.length > 0}
        disabled={isProcessing}
        title={
          items.length > 0
            ? "Adicionar mais imagens"
            : "Arraste fotos de pessoas ou produtos (ou cole com Ctrl+V)"
        }
        onFilesAccepted={handleFilesAccepted}
      />

      {/* Model & Output Settings */}
      <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
            Modelo de IA local
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {BG_MODELS.map((m) => {
              const active = model === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setModel(m.id)}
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
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--fg)]">{m.label}</span>
                    <span className="font-mono text-[11px] text-[var(--tool-accent)]">
                      {m.sizeHint}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">{m.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Background replacement + output format */}
        <div className="flex flex-col gap-4 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--fg-muted)]">
                Fundo da imagem final
              </span>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  aria-pressed={bgMode === "transparent"}
                  onClick={() => {
                    setBgMode("transparent");
                    if (outputFormat === "jpeg") setOutputFormat("png");
                  }}
                  style={
                    bgMode === "transparent"
                      ? {
                          borderColor: "var(--tool-accent)",
                          backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
                          color: "var(--tool-accent)",
                        }
                      : undefined
                  }
                  className={`inline-flex h-9 items-center gap-2 rounded-[var(--radius-md)] border px-3.5 font-medium transition ${
                    bgMode === "transparent"
                      ? "font-semibold shadow-xs"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                  }`}
                >
                  <span className="checkerboard-bg h-3.5 w-3.5 shrink-0 rounded-full border border-[var(--border-strong)]" />
                  <span>Transparente</span>
                </button>
                <button
                  type="button"
                  aria-pressed={bgMode === "solid"}
                  onClick={() => setBgMode("solid")}
                  style={
                    bgMode === "solid"
                      ? {
                          borderColor: "var(--tool-accent)",
                          backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
                          color: "var(--tool-accent)",
                        }
                      : undefined
                  }
                  className={`inline-flex h-9 items-center gap-2 rounded-[var(--radius-md)] border px-3.5 font-medium transition ${
                    bgMode === "solid"
                      ? "font-semibold shadow-xs"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/20"
                    style={{ backgroundColor: solidColor }}
                  />
                  <span>Cor sólida</span>
                </button>
              </div>
            </div>

            {bgMode === "solid" && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--fg-muted)]">
                  Cor do fundo
                </span>
                <ColorPicker
                  value={solidColor}
                  onChange={setSolidColor}
                  swatches={BG_COLOR_SWATCHES}
                  label="Cor de fundo do recorte"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--fg-muted)]">Formato</label>
              <select
                value={bgMode === "transparent" && outputFormat === "jpeg" ? "png" : outputFormat}
                onChange={(e) => setOutputFormat(e.target.value as BgOutputFormat)}
                className="h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
              >
                <option value="png">PNG (sem perdas)</option>
                <option value="webp">WebP (leve)</option>
                {bgMode === "solid" && <option value="jpeg">JPG</option>}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {completedResults.length > 0 && pendingCount === 0 && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void handleProcessPending(true)}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--fg-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Reprocessar com este modelo</span>
              </button>
            )}

            <button
              type="button"
              disabled={items.length === 0 || isProcessing || (pendingCount === 0 && completedResults.length > 0)}
              onClick={() => void handleProcessPending(false)}
              style={{ backgroundColor: "var(--tool-accent)" }}
              className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isProcessing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Eraser className="h-4 w-4" />
              )}
              <span>
                {isProcessing
                  ? "Processando com IA..."
                  : pendingCount > 0
                    ? `Remover fundo (${pendingCount})`
                    : items.length > 0
                      ? "Todas processadas"
                      : "Adicione imagens para começar"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Model download / inference progress bar */}
      {isProcessing && statusInfo && (
        <div className="rounded-[var(--radius-lg)] border border-[rgb(var(--tool-accent-rgb)/0.35)] bg-[var(--surface-elevated)] p-4">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-[var(--fg)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--tool-accent)]" />
              <span>{statusInfo.label}</span>
            </span>
            <span className="font-mono font-semibold text-[var(--tool-accent)]">
              {statusInfo.percent}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${Math.max(4, statusInfo.percent)}%`,
                backgroundColor: "var(--tool-accent)",
              }}
            />
          </div>
        </div>
      )}

      {/* Interactive Before / After Cutout Slider */}
      {selectedEntry &&
        selectedEntry.status === "done" &&
        selectedEntry.exportUrl &&
        selectedEntry.exportBlob && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
              <span className="font-medium text-[var(--fg)]">
                Resultado do recorte — {selectedEntry.file.name}
              </span>
              <button
                type="button"
                onClick={() => handleDownloadOne(selectedEntry.id)}
                className="inline-flex items-center gap-1 font-medium text-[var(--tool-accent)] hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Baixar esta imagem</span>
              </button>
            </div>

            <BeforeAfterSlider
              beforeUrl={selectedEntry.originalUrl}
              afterUrl={selectedEntry.exportUrl}
              beforeSize={selectedEntry.file.size}
              afterSize={selectedEntry.exportBlob.size}
              beforeLabel="Original"
              afterLabel={bgMode === "transparent" ? "Sem fundo (Transparente)" : "Novo fundo"}
              alt={selectedEntry.file.name}
            />
          </div>
        )}

      {completedResults.length > 0 && (
        <ResultActions
          results={completedResults}
          zipFilename="semnuvem-sem-fundo.zip"
          onClear={handleClear}
        />
      )}

      <ProcessingQueue
        items={queueItems}
        progressPercent={
          items.length > 0
            ? Math.round((completedResults.length / items.length) * 100)
            : 0
        }
        isProcessing={isProcessing}
        onSelect={(id) => setSelectedId(id)}
        onDownload={handleDownloadOne}
        onRemove={handleRemove}
      />
    </ToolShell>
  );
}
