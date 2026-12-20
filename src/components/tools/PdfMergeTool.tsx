"use client";

import React, { useCallback, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Combine,
  Eye,
  FileText,
  GripVertical,
  Loader2,
  Trash2,
} from "lucide-react";
import { getToolById } from "@/registry/tools";
import { ToolShell } from "@/components/tool-kit/ToolShell";
import { DropzoneArea } from "@/components/tool-kit/DropzoneArea";
import { ResultActions } from "@/components/tool-kit/ResultActions";
import { useObjectUrls } from "@/hooks/useObjectUrls";
import { mergePdfFiles } from "@/engines/pdf/mergePdfs";
import { renderPdfThumbnails } from "@/engines/pdf/organizePdf";
import { formatBytes, sanitizeFilename } from "@/lib/format";

interface PdfQueueEntry {
  id: string;
  file: File;
  pageCount: number | null;
  coverUrl: string | null;
  pageThumbs: { pageNumber: number; url: string }[];
  expanded: boolean;
  loadingAllThumbs: boolean;
  error?: string;
}

export function PdfMergeTool() {
  const tool = getToolById("pdf-merge")!;
  const { createUrl, revokeUrl, revokeAll } = useObjectUrls();

  const [items, setItems] = useState<PdfQueueEntry[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [outputName, setOutputName] = useState("semnuvem-unido");
  const [isMerging, setIsMerging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string; totalPages: number } | null>(
    null
  );

  const handleFilesAccepted = useCallback(
    (files: File[]) => {
      setError(null);
      setResult(null);

      const added: PdfQueueEntry[] = files.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        pageCount: null,
        coverUrl: null,
        pageThumbs: [],
        expanded: false,
        loadingAllThumbs: false,
      }));

      setItems((prev) => [...prev, ...added]);

      // Lazily read page count + render page 1 cover thumbnail in a single PDF parse
      added.forEach(async (entry) => {
        try {
          const totalPages = await renderPdfThumbnails(
            entry.file,
            (thumb, total) => {
              const url = createUrl(thumb.blob);
              setItems((prev) =>
                prev.map((item) =>
                  item.id === entry.id
                    ? {
                        ...item,
                        pageCount: total,
                        coverUrl: url,
                        pageThumbs:
                          item.pageThumbs.length > 0
                            ? item.pageThumbs
                            : [{ pageNumber: thumb.pageNumber, url }],
                      }
                    : item
                )
              );
            },
            undefined,
            { maxPages: 1, targetWidth: 180 }
          );

          setItems((prev) =>
            prev.map((item) =>
              item.id === entry.id && item.pageCount === null
                ? { ...item, pageCount: totalPages }
                : item
            )
          );
        } catch {
          setItems((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? { ...item, error: "PDF protegido por senha ou inválido." }
                : item
            )
          );
        }
      });
    },
    [createUrl]
  );

  const toggleExpandPages = async (entryId: string) => {
    const target = items.find((i) => i.id === entryId);
    if (!target || target.error) return;

    const willExpand = !target.expanded;
    setItems((prev) =>
      prev.map((item) => (item.id === entryId ? { ...item, expanded: willExpand } : item))
    );

    const alreadyLoadedAll =
      target.pageCount !== null && target.pageThumbs.length >= target.pageCount;

    if (!willExpand || alreadyLoadedAll || target.loadingAllThumbs) return;

    setItems((prev) =>
      prev.map((item) => (item.id === entryId ? { ...item, loadingAllThumbs: true } : item))
    );

    try {
      const rendered: { pageNumber: number; url: string }[] = [];
      await renderPdfThumbnails(
        target.file,
        (thumb) => {
          const url = createUrl(thumb.blob);
          rendered.push({ pageNumber: thumb.pageNumber, url });
          setItems((prev) =>
            prev.map((item) =>
              item.id === entryId ? { ...item, pageThumbs: [...rendered] } : item
            )
          );
        },
        undefined,
        { targetWidth: 200 }
      );
    } catch {
      // Keep cover thumbnail if full preview fails
    } finally {
      setItems((prev) =>
        prev.map((item) => (item.id === entryId ? { ...item, loadingAllThumbs: false } : item))
      );
    }
  };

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

  const removeItem = (id: string) => {
    setResult(null);
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        revokeUrl(target.coverUrl);
        target.pageThumbs.forEach((p) => revokeUrl(p.url));
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleClear = () => {
    revokeAll();
    setItems([]);
    setResult(null);
    setProgress(0);
    setError(null);
  };

  const handleMerge = async () => {
    const validItems = items.filter((item) => !item.error);
    if (validItems.length < 2) {
      setError("Adicione pelo menos 2 arquivos PDF válidos para juntar.");
      return;
    }

    setError(null);
    setIsMerging(true);
    setProgress(5);

    try {
      const { blob, totalPages } = await mergePdfFiles(
        validItems.map((i) => i.file),
        (current, total) => setProgress(Math.round((current / total) * 100))
      );
      const safeName = `${sanitizeFilename(outputName, "semnuvem-unido")}.pdf`;
      setResult({ blob, name: safeName, totalPages });
    } catch (err) {
      setError(
        err instanceof Error
          ? `Não foi possível unir os PDFs: ${err.message}`
          : "Ocorreu um erro ao unir os PDFs."
      );
    } finally {
      setIsMerging(false);
    }
  };

  const totalPages = items.reduce((acc, item) => acc + (item.pageCount || 0), 0);
  const totalBytes = items.reduce((acc, item) => acc + item.file.size, 0);

  return (
    <ToolShell tool={tool}>
      <DropzoneArea
        acceptAttr={tool.acceptAttr}
        acceptedExtensions={tool.acceptedExtensions}
        multiple
        compact={items.length > 0}
        disabled={isMerging}
        title={items.length > 0 ? "Adicionar mais PDFs ao lote" : "Arraste seus arquivos PDF aqui"}
        onFilesAccepted={handleFilesAccepted}
      />

      {items.length > 0 && (
        <div className="space-y-4">
          {/* Controls bar */}
          <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor="merge-filename"
                className="text-xs font-semibold text-[var(--fg-muted)]"
              >
                Nome do arquivo final
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="merge-filename"
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  disabled={isMerging}
                  className="h-9 w-full max-w-xs rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
                />
                <span className="font-mono text-xs text-[var(--fg-subtle)]">.pdf</span>
              </div>
              <p className="text-xs text-[var(--fg-subtle)]">
                {items.length} arquivos •{" "}
                {totalPages > 0 ? `${totalPages} páginas` : "lendo páginas..."} •{" "}
                {formatBytes(totalBytes)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleClear}
                disabled={isMerging}
                className="rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--fg-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)] disabled:opacity-50"
              >
                Limpar lista
              </button>
              <button
                type="button"
                onClick={handleMerge}
                disabled={isMerging || items.length < 2}
                style={{ backgroundColor: "var(--tool-accent)" }}
                className="inline-flex items-center gap-2 rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isMerging ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Combine className="h-4 w-4" />
                )}
                <span>{isMerging ? `Unindo... ${progress}%` : `Juntar ${items.length} PDFs`}</span>
              </button>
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

          {/* Reorderable list with cover thumbnail + expandable page previews */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
              <span>Arraste para definir a ordem • clique em “Ver páginas” para conferir as miniaturas</span>
              <span className="font-mono">{items.length} PDFs</span>
            </div>

            <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)]">
              {items.map((item, idx) => (
                <li
                  key={item.id}
                  draggable={!isMerging}
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== idx) {
                      moveItem(dragIndex, idx);
                      setDragIndex(idx);
                    }
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`transition ${
                    dragIndex === idx
                      ? "bg-[rgb(var(--tool-accent-rgb)/0.1)]"
                      : "hover:bg-[var(--bg-subtle)]/50"
                  }`}
                >
                  <div className="flex items-center gap-3 px-3.5 py-3">
                    <span
                      className="cursor-grab text-[var(--fg-subtle)] active:cursor-grabbing"
                      aria-hidden="true"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>

                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] font-mono text-xs font-semibold"
                      style={{
                        backgroundColor: "rgb(var(--tool-accent-rgb) / 0.12)",
                        color: "var(--tool-accent)",
                      }}
                    >
                      {idx + 1}
                    </span>

                    {/* Cover page miniature */}
                    <div className="flex h-12 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-subtle)]">
                      {item.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.coverUrl}
                          alt={`Capa de ${item.file.name}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <FileText className="h-4 w-4 text-[var(--fg-subtle)]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--fg)]">
                        {item.file.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--fg-muted)]">
                        <span className="font-mono">{formatBytes(item.file.size)}</span>
                        <span>•</span>
                        {item.error ? (
                          <span className="text-rose-600 dark:text-rose-400">{item.error}</span>
                        ) : item.pageCount !== null ? (
                          <span>
                            {item.pageCount} {item.pageCount === 1 ? "página" : "páginas"}
                          </span>
                        ) : (
                          <span>lendo...</span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {!item.error && item.pageCount !== null && (
                        <button
                          type="button"
                          onClick={() => void toggleExpandPages(item.id)}
                          className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-1 text-[11px] font-medium transition ${
                            item.expanded
                              ? "border-[var(--tool-accent)] bg-[rgb(var(--tool-accent-rgb)/0.12)] text-[var(--tool-accent)]"
                              : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                          }`}
                        >
                          <Eye className="h-3 w-3" />
                          <span className="hidden sm:inline">Ver páginas</span>
                          <ChevronDown
                            className={`h-3 w-3 transition-transform ${
                              item.expanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => moveItem(idx, idx - 1)}
                        disabled={idx === 0 || isMerging}
                        title="Mover para cima"
                        aria-label="Mover para cima"
                        className="rounded-[var(--radius-sm)] p-1.5 text-[var(--fg-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, idx + 1)}
                        disabled={idx === items.length - 1 || isMerging}
                        title="Mover para baixo"
                        aria-label="Mover para baixo"
                        className="rounded-[var(--radius-sm)] p-1.5 text-[var(--fg-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        disabled={isMerging}
                        title="Remover"
                        aria-label="Remover"
                        className="rounded-[var(--radius-sm)] p-1.5 text-[var(--fg-subtle)] transition hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded mini-page strip */}
                  {item.expanded && (
                    <div className="border-t border-[var(--border)] bg-[var(--bg-subtle)]/55 px-4 py-3">
                      {item.loadingAllThumbs && item.pageThumbs.length <= 1 && (
                        <div className="mb-2 flex items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--tool-accent)]" />
                          <span>Renderizando miniaturas das páginas...</span>
                        </div>
                      )}
                      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
                        {item.pageThumbs.map((pg) => (
                          <div
                            key={`${item.id}-pg-${pg.pageNumber}`}
                            className="flex flex-col overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-elevated)]"
                          >
                            <div className="relative flex aspect-[3/4] items-center justify-center bg-white p-1">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={pg.url}
                                alt={`${item.file.name} - Página ${pg.pageNumber}`}
                                className="max-h-full max-w-full object-contain"
                              />
                              <span className="absolute bottom-1 right-1 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white">
                                p.{pg.pageNumber}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </ToolShell>
  );
}
