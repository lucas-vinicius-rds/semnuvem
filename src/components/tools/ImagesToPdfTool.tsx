"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  FilePlus2,
  Image as ImageIcon,
  Loader2,
  RotateCw,
  Trash2,
} from "lucide-react";
import { getToolById } from "@/registry/tools";
import { ToolShell } from "@/components/tool-kit/ToolShell";
import { DropzoneArea } from "@/components/tool-kit/DropzoneArea";
import { ResultActions } from "@/components/tool-kit/ResultActions";
import { useObjectUrls } from "@/hooks/useObjectUrls";
import {
  convertImagesToPdf,
  type PdfMarginOption,
  type PdfOrientationOption,
  type PdfPageSizeOption,
} from "@/engines/pdf/imagesToPdf";
import { formatBytes, getFileExtension, sanitizeFilename } from "@/lib/format";

interface ImageEntry {
  id: string;
  file: File;
  previewUrl: string | null;
  isHeic: boolean;
  naturalWidth: number;
  naturalHeight: number;
  rotation: number; // 0, 90, 180, 270 clockwise
}

const PAGE_POINTS: Record<Exclude<PdfPageSizeOption, "fit">, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

const MARGIN_POINTS: Record<PdfMarginOption, number> = {
  none: 0,
  small: 24,
  medium: 48,
};

/**
 * Renders an image rotated cleanly onto a canvas so 90°/270° rotations
 * preserve exact aspect-ratio fitting inside the simulated PDF sheet.
 */
function RotatedSheetImage({
  src,
  rotation,
  alt,
}: {
  src: string;
  rotation: number;
  alt: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (cancelled || !canvasRef.current) return;
      const normRot = ((rotation % 360) + 360) % 360;
      const swap = normRot === 90 || normRot === 270;

      // Limit preview canvas resolution to keep rendering instantaneous
      const maxEdge = 900;
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const drawW = Math.max(1, Math.round(img.naturalWidth * scale));
      const drawH = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = canvasRef.current;
      canvas.width = swap ? drawH : drawW;
      canvas.height = swap ? drawW : drawH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((normRot * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src, rotation]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={alt}
      className="max-h-full max-w-full object-contain"
    />
  );
}

export function ImagesToPdfTool() {
  const tool = getToolById("images-to-pdf")!;
  const { createUrl, revokeUrl, revokeAll } = useObjectUrls();

  const [items, setItems] = useState<ImageEntry[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [pageSize, setPageSize] = useState<PdfPageSizeOption>("a4");
  const [orientation, setOrientation] = useState<PdfOrientationOption>("auto");
  const [margin, setMargin] = useState<PdfMarginOption>("small");
  const [outputName, setOutputName] = useState("semnuvem-imagens");
  const [isBuilding, setIsBuilding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);

  const handleFilesAccepted = useCallback(
    (files: File[]) => {
      setError(null);
      setResult(null);

      const added: ImageEntry[] = files.map((file) => {
        const ext = getFileExtension(file.name);
        const isHeic =
          ext === ".heic" ||
          ext === ".heif" ||
          file.type === "image/heic" ||
          file.type === "image/heif";

        return {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: isHeic ? null : createUrl(file),
          isHeic,
          naturalWidth: 1200,
          naturalHeight: 900,
          rotation: 0,
        };
      });

      setItems((prev) => [...prev, ...added]);
      setPreviewId((prev) => prev || added[0]?.id || null);

      added.forEach((entry) => {
        if (!entry.previewUrl) return;
        const img = new window.Image();
        img.onload = () => {
          setItems((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    naturalWidth: img.naturalWidth || item.naturalWidth,
                    naturalHeight: img.naturalHeight || item.naturalHeight,
                  }
                : item
            )
          );
        };
        img.src = entry.previewUrl;
      });
    },
    [createUrl]
  );

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    setResult(null);
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const rotateItem = (id: string) => {
    setResult(null);
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, rotation: (item.rotation + 90) % 360 } : item
      )
    );
  };

  const removeItem = (id: string) => {
    setResult(null);
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) revokeUrl(target.previewUrl);
      const next = prev.filter((i) => i.id !== id);
      if (previewId === id) {
        setPreviewId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleClear = () => {
    revokeAll();
    setItems([]);
    setPreviewId(null);
    setResult(null);
    setProgress(0);
    setError(null);
  };

  const handleGenerate = async () => {
    if (items.length === 0) return;
    setError(null);
    setIsBuilding(true);
    setProgress(5);

    try {
      const blob = await convertImagesToPdf(
        items.map((i) => ({ file: i.file, rotation: i.rotation })),
        { pageSize, orientation, margin },
        (current, total) => setProgress(Math.round((current / total) * 100))
      );
      const safeName = `${sanitizeFilename(outputName, "semnuvem-imagens")}.pdf`;
      setResult({ blob, name: safeName });
    } catch (err) {
      setError(
        err instanceof Error
          ? `Falha ao gerar PDF: ${err.message}`
          : "Não foi possível converter as imagens em PDF."
      );
    } finally {
      setIsBuilding(false);
    }
  };

  const previewIndex = useMemo(() => {
    if (items.length === 0) return -1;
    const found = items.findIndex((i) => i.id === previewId);
    return found >= 0 ? found : 0;
  }, [items, previewId]);

  const activePreviewItem = previewIndex >= 0 ? items[previewIndex] : null;

  const sheetGeometry = useMemo(() => {
    if (!activePreviewItem) return null;
    const swapDims = activePreviewItem.rotation % 180 !== 0;
    const imgW = Math.max(
      1,
      swapDims ? activePreviewItem.naturalHeight : activePreviewItem.naturalWidth
    );
    const imgH = Math.max(
      1,
      swapDims ? activePreviewItem.naturalWidth : activePreviewItem.naturalHeight
    );
    const marginPts = MARGIN_POINTS[margin];

    let pageW: number;
    let pageH: number;
    let resolvedOrientation: "Retrato" | "Paisagem";

    if (pageSize === "fit") {
      const basisScale = 600 / Math.max(imgW, imgH);
      pageW = imgW * basisScale + marginPts * 2;
      pageH = imgH * basisScale + marginPts * 2;
      resolvedOrientation = pageW > pageH ? "Paisagem" : "Retrato";
    } else {
      const [baseW, baseH] = PAGE_POINTS[pageSize];
      const useLandscape =
        orientation === "landscape" || (orientation === "auto" && imgW > imgH);
      pageW = useLandscape ? baseH : baseW;
      pageH = useLandscape ? baseW : baseH;
      resolvedOrientation = useLandscape ? "Paisagem" : "Retrato";
    }

    const padXPercent = (marginPts / pageW) * 100;
    const padYPercent = (marginPts / pageH) * 100;

    return {
      pageW,
      pageH,
      aspectRatio: pageW / pageH,
      padXPercent,
      padYPercent,
      resolvedOrientation,
      sizeLabel:
        pageSize === "a4"
          ? "A4 (210 × 297 mm)"
          : pageSize === "letter"
            ? "Carta (216 × 279 mm)"
            : `Ajustado (${imgW} × ${imgH} px)`,
    };
  }, [activePreviewItem, pageSize, orientation, margin]);

  return (
    <ToolShell tool={tool}>
      <DropzoneArea
        acceptAttr={tool.acceptAttr}
        acceptedExtensions={tool.acceptedExtensions}
        multiple
        allowPaste
        compact={items.length > 0}
        disabled={isBuilding}
        title={
          items.length > 0
            ? "Adicionar mais imagens"
            : "Arraste imagens (JPG, PNG, WebP ou HEIC) ou cole com Ctrl+V"
        }
        onFilesAccepted={handleFilesAccepted}
      />

      {items.length > 0 && (
        <div className="space-y-4">
          {/* Options card */}
          <div className="grid grid-cols-1 gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4 md:grid-cols-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--fg-muted)]">
                Tamanho da página
              </label>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(e.target.value as PdfPageSizeOption);
                  setResult(null);
                }}
                disabled={isBuilding}
                className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
              >
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">Carta (Letter)</option>
                <option value="fit">Ajustar ao tamanho da imagem</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--fg-muted)]">Orientação</label>
              <select
                value={orientation}
                onChange={(e) => {
                  setOrientation(e.target.value as PdfOrientationOption);
                  setResult(null);
                }}
                disabled={isBuilding || pageSize === "fit"}
                className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)] disabled:opacity-50"
              >
                <option value="auto">Automática (por imagem)</option>
                <option value="portrait">Retrato (Vertical)</option>
                <option value="landscape">Paisagem (Horizontal)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--fg-muted)]">Margens</label>
              <select
                value={margin}
                onChange={(e) => {
                  setMargin(e.target.value as PdfMarginOption);
                  setResult(null);
                }}
                disabled={isBuilding}
                className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
              >
                <option value="none">Sem margem</option>
                <option value="small">Pequena</option>
                <option value="medium">Média</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="imgpdf-name" className="text-xs font-semibold text-[var(--fg-muted)]">
                Nome do PDF
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="imgpdf-name"
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  disabled={isBuilding}
                  className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
                />
                <span className="font-mono text-xs text-[var(--fg-subtle)]">.pdf</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 md:col-span-4">
              <span className="text-xs text-[var(--fg-muted)]">
                {items.length} {items.length === 1 ? "imagem" : "imagens"} • clique em um card para
                pré-visualizar, gire em 90° ou arraste para reordenar
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={isBuilding}
                  className="rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--fg-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isBuilding}
                  style={{ backgroundColor: "var(--tool-accent)" }}
                  className="inline-flex items-center gap-2 rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-50"
                >
                  {isBuilding ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FilePlus2 className="h-4 w-4" />
                  )}
                  <span>{isBuilding ? `Gerando PDF... ${progress}%` : "Criar PDF"}</span>
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <ResultActions
              results={[{ name: result.name, blob: result.blob }]}
              onClear={handleClear}
            />
          )}

          {/* Live Sheet Preview (Page size, orientation, rotation & margins) */}
          {activePreviewItem && sheetGeometry && (
            <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-[var(--tool-accent)]" />
                  <span className="font-semibold text-[var(--fg)]">
                    Prévia da folha — Página {previewIndex + 1} de {items.length}
                  </span>
                  <span className="hidden text-[var(--fg-muted)] sm:inline">
                    ({activePreviewItem.file.name})
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--fg-muted)]">
                    {sheetGeometry.sizeLabel} • {sheetGeometry.resolvedOrientation} •{" "}
                    {margin === "none"
                      ? "Sem margem"
                      : margin === "small"
                        ? "Margem pequena"
                        : "Margem média"}
                    {activePreviewItem.rotation > 0 ? ` • ${activePreviewItem.rotation}°` : ""}
                  </span>

                  <button
                    type="button"
                    onClick={() => rotateItem(activePreviewItem.id)}
                    disabled={isBuilding}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] font-medium text-[var(--fg)] transition hover:border-[var(--tool-accent)] hover:text-[var(--tool-accent)] disabled:opacity-50"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Girar 90°</span>
                  </button>

                  {items.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewId(items[(previewIndex - 1 + items.length) % items.length].id)
                        }
                        aria-label="Imagem anterior"
                        className="rounded-[var(--radius-sm)] border border-[var(--border)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewId(items[(previewIndex + 1) % items.length].id)
                        }
                        aria-label="Próxima imagem"
                        className="rounded-[var(--radius-sm)] border border-[var(--border)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center bg-[var(--bg-subtle)]/70 p-6 sm:p-8">
                <div
                  style={{
                    aspectRatio: `${sheetGeometry.pageW} / ${sheetGeometry.pageH}`,
                    height: sheetGeometry.aspectRatio >= 1 ? "auto" : "300px",
                    width: sheetGeometry.aspectRatio >= 1 ? "min(100%, 420px)" : "auto",
                    maxHeight: "320px",
                    maxWidth: "100%",
                    paddingLeft: `${sheetGeometry.padXPercent}%`,
                    paddingRight: `${sheetGeometry.padXPercent}%`,
                    paddingTop: `${sheetGeometry.padYPercent}%`,
                    paddingBottom: `${sheetGeometry.padYPercent}%`,
                  }}
                  className="relative flex items-center justify-center rounded-xs bg-white shadow-lg ring-1 ring-black/15 transition-all duration-200"
                >
                  <div
                    className={`flex h-full w-full items-center justify-center overflow-hidden ${
                      margin !== "none"
                        ? "outline-1 outline-dashed outline-sky-500/45"
                        : ""
                    }`}
                  >
                    {activePreviewItem.previewUrl ? (
                      <RotatedSheetImage
                        src={activePreviewItem.previewUrl}
                        rotation={activePreviewItem.rotation}
                        alt={activePreviewItem.file.name}
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-xs text-zinc-500">
                        <ImageIcon className="h-7 w-7" />
                        <span className="font-mono">HEIC (convertido ao gerar)</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Reorderable thumbnail grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {items.map((item, idx) => {
              const isSelectedForPreview = activePreviewItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  draggable={!isBuilding}
                  onClick={() => setPreviewId(item.id)}
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== idx) {
                      moveItem(dragIndex, idx);
                      setDragIndex(idx);
                    }
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`flex cursor-pointer flex-col overflow-hidden rounded-[var(--radius-lg)] border bg-[var(--surface-elevated)] transition ${
                    isSelectedForPreview
                      ? "border-[var(--tool-accent)] ring-2 ring-[rgb(var(--tool-accent-rgb)/0.25)]"
                      : "border-[var(--border)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="checkerboard-bg relative flex aspect-[4/3] items-center justify-center overflow-hidden p-2">
                    {item.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        style={{ transform: `rotate(${item.rotation}deg)` }}
                        className="max-h-full max-w-full rounded-xs object-contain transition-transform duration-200"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-xs text-[var(--fg-muted)]">
                        <ImageIcon className="h-6 w-6" />
                        <span className="font-mono uppercase">HEIC</span>
                      </div>
                    )}

                    <span
                      style={{ backgroundColor: "var(--tool-accent)" }}
                      className="absolute left-2 top-2 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold text-white"
                    >
                      Pág. {idx + 1}
                    </span>

                    {item.rotation > 0 && (
                      <span className="absolute right-2 top-2 rounded-full bg-black/65 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {item.rotation}°
                      </span>
                    )}
                  </div>

                  <div
                    className="flex items-center justify-between gap-1 border-t border-[var(--border)] px-2.5 py-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--fg)]">
                        {item.file.name}
                      </p>
                      <p className="font-mono text-[10px] text-[var(--fg-subtle)]">
                        {formatBytes(item.file.size)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveItem(idx, idx - 1)}
                        disabled={idx === 0 || isBuilding}
                        title="Mover para esquerda"
                        aria-label="Mover para esquerda"
                        className="rounded-[var(--radius-sm)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, idx + 1)}
                        disabled={idx === items.length - 1 || isBuilding}
                        title="Mover para direita"
                        aria-label="Mover para direita"
                        className="rounded-[var(--radius-sm)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateItem(item.id)}
                        disabled={isBuilding}
                        title="Girar 90°"
                        aria-label="Girar 90°"
                        className="rounded-[var(--radius-sm)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        disabled={isBuilding}
                        title="Remover"
                        aria-label="Remover"
                        className="rounded-[var(--radius-sm)] p-1 text-[var(--fg-subtle)] hover:bg-rose-500/10 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </ToolShell>
  );
}
