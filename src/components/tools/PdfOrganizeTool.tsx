"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckSquare,
  FileOutput,
  FolderOpen,
  Loader2,
  RotateCw,
  Scissors,
  Trash2,
  Undo2,
} from "lucide-react";
import { getToolById } from "@/registry/tools";
import { ToolShell } from "@/components/tool-kit/ToolShell";
import { DropzoneArea } from "@/components/tool-kit/DropzoneArea";
import { ResultActions } from "@/components/tool-kit/ResultActions";
import { useObjectUrls } from "@/hooks/useObjectUrls";
import {
  buildOrganizedPdf,
  parsePageRangeExpression,
  renderPdfThumbnails,
} from "@/engines/pdf/organizePdf";
import { formatBytes, sanitizeFilename, stripExtension } from "@/lib/format";

interface PageCardState {
  id: string;
  originalIndex: number;
  originalPageNumber: number;
  thumbUrl: string;
  rotation: number; // 0, 90, 180, 270
  deleted: boolean;
  selected: boolean;
}

export function PdfOrganizeTool() {
  const tool = getToolById("pdf-organize")!;
  const { createUrl, revokeAll } = useObjectUrls();
  const abortRef = useRef<AbortController | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageCardState[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [isRendering, setIsRendering] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [rangeInput, setRangeInput] = useState("");
  const [customFilename, setCustomFilename] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleReset = useCallback(() => {
    abortRef.current?.abort();
    revokeAll();
    setSourceFile(null);
    setPages([]);
    setTotalPages(0);
    setRangeInput("");
    setCustomFilename("");
    setError(null);
    setResult(null);
    setIsRendering(false);
  }, [revokeAll]);

  const handleFileAccepted = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;

      abortRef.current?.abort();
      revokeAll();
      setSourceFile(file);
      setPages([]);
      setTotalPages(0);
      setRangeInput("");
      setCustomFilename("");
      setError(null);
      setResult(null);
      setIsRendering(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await renderPdfThumbnails(
          file,
          (thumb, total) => {
            setTotalPages(total);
            const url = createUrl(thumb.blob);
            setPages((prev) => [
              ...prev,
              {
                id: `p-${thumb.pageIndex}`,
                originalIndex: thumb.pageIndex,
                originalPageNumber: thumb.pageNumber,
                thumbUrl: url,
                rotation: 0,
                deleted: false,
                selected: false,
              },
            ]);
          },
          controller.signal
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? `Não foi possível ler o PDF: ${err.message}`
              : "Falha ao abrir o PDF."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsRendering(false);
        }
      }
    },
    [createUrl, revokeAll]
  );

  const handleReplaceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void handleFileAccepted([file]);
    }
  };

  const movePage = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    setResult(null);
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const rotatePage = (id: string) => {
    setResult(null);
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const toggleDelete = (id: string) => {
    setResult(null);
    setPages((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, deleted: !p.deleted, selected: p.deleted ? p.selected : false } : p
      )
    );
  };

  const toggleSelect = (id: string) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id && !p.deleted ? { ...p, selected: !p.selected } : p))
    );
  };

  const selectAll = () => {
    setPages((prev) => prev.map((p) => ({ ...p, selected: !p.deleted })));
  };

  const clearSelection = () => {
    setPages((prev) => prev.map((p) => ({ ...p, selected: false })));
  };

  const invertSelection = () => {
    setPages((prev) =>
      prev.map((p) => (p.deleted ? p : { ...p, selected: !p.selected }))
    );
  };

  const applyRangeSelection = () => {
    if (!rangeInput.trim() || pages.length === 0) return;
    const nums = new Set(parsePageRangeExpression(rangeInput, pages.length));
    setPages((prev) =>
      prev.map((p, idx) =>
        p.deleted ? p : { ...p, selected: nums.has(idx + 1) }
      )
    );
  };

  const activePages = pages.filter((p) => !p.deleted);
  const selectedPages = activePages.filter((p) => p.selected);

  const defaultBaseName = sourceFile
    ? sanitizeFilename(stripExtension(sourceFile.name), "documento")
    : "documento";

  const handleExport = async (mode: "all-active" | "selected") => {
    if (!sourceFile) return;
    const targetPages = mode === "selected" ? selectedPages : activePages;
    if (targetPages.length === 0) {
      setError(
        mode === "selected"
          ? "Selecione ao menos uma página para extrair."
          : "Mantenha ao menos uma página ativa no documento."
      );
      return;
    }

    setError(null);
    setIsExporting(true);
    try {
      const blob = await buildOrganizedPdf(
        sourceFile,
        targetPages.map((p) => ({
          originalIndex: p.originalIndex,
          extraRotation: p.rotation,
        }))
      );
      const suffix = mode === "selected" ? "extraido" : "organizado";
      const trimmedCustom = customFilename.trim();
      const finalBase = trimmedCustom
        ? sanitizeFilename(stripExtension(trimmedCustom), `${defaultBaseName}-${suffix}`)
        : `${defaultBaseName}-${suffix}`;
      setResult({ blob, name: `${finalBase}.pdf` });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao gerar o PDF organizado."
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <ToolShell tool={tool}>
      {/* Hidden input so "Trocar PDF" immediately opens OS file explorer */}
      <input
        ref={replaceInputRef}
        type="file"
        accept={tool.acceptAttr}
        onChange={handleReplaceFileChange}
        className="hidden"
      />

      {!sourceFile ? (
        <DropzoneArea
          acceptAttr={tool.acceptAttr}
          acceptedExtensions={tool.acceptedExtensions}
          multiple={false}
          title="Arraste um PDF para visualizar e organizar as páginas"
          subtitle="Você poderá reordenar, girar, excluir ou extrair páginas específicas localmente."
          onFilesAccepted={handleFileAccepted}
        />
      ) : (
        <div className="space-y-4">
          {/* Top toolbar */}
          <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--fg)]">
                  {sourceFile.name}
                </p>
                <p className="text-xs text-[var(--fg-muted)]">
                  {formatBytes(sourceFile.size)} • {activePages.length} de{" "}
                  {totalPages || pages.length} páginas ativas • {selectedPages.length} selecionadas
                  {isRendering ? ` • renderizando (${pages.length}/${totalPages || "?"})...` : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => replaceInputRef.current?.click()}
                  disabled={isExporting}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--fg-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Trocar PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExport("selected")}
                  disabled={isExporting || selectedPages.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--tool-accent)] bg-[rgb(var(--tool-accent-rgb)/0.1)] px-3.5 py-2 text-xs font-semibold text-[var(--tool-accent)] transition hover:bg-[rgb(var(--tool-accent-rgb)/0.16)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Scissors className="h-3.5 w-3.5" />
                  <span>Extrair selecionadas ({selectedPages.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExport("all-active")}
                  disabled={isExporting || activePages.length === 0}
                  style={{ backgroundColor: "var(--tool-accent)" }}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isExporting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileOutput className="h-3.5 w-3.5" />
                  )}
                  <span>Salvar organizado ({activePages.length})</span>
                </button>
              </div>
            </div>

            {/* Optional output filename + Selection controls */}
            <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-3 text-xs lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={rangeInput}
                    onChange={(e) => setRangeInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && applyRangeSelection()}
                    placeholder="Intervalo ex.: 1-3, 5"
                    aria-label="Intervalo de páginas"
                    className="h-8 w-40 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
                  />
                  <button
                    type="button"
                    onClick={applyRangeSelection}
                    className="h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 font-medium text-[var(--fg)] transition hover:border-[var(--border-strong)]"
                  >
                    Aplicar
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={selectAll}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    <span>Todas</span>
                  </button>
                  <button
                    type="button"
                    onClick={invertSelection}
                    className="rounded-[var(--radius-sm)] px-2 py-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                  >
                    Inverter
                  </button>
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="rounded-[var(--radius-sm)] px-2 py-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                  >
                    Limpar seleção
                  </button>
                </div>
              </div>

              {/* Optional rename input */}
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="organize-filename"
                  className="shrink-0 font-medium text-[var(--fg-muted)]"
                >
                  Renomear (opcional):
                </label>
                <input
                  id="organize-filename"
                  type="text"
                  value={customFilename}
                  onChange={(e) => {
                    setCustomFilename(e.target.value);
                    setResult(null);
                  }}
                  placeholder={`${defaultBaseName}-organizado`}
                  className="h-8 w-48 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none placeholder:text-[var(--fg-subtle)] focus:border-[var(--tool-accent)] sm:w-56"
                />
                <span className="font-mono text-[11px] text-[var(--fg-subtle)]">.pdf</span>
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
              onClear={handleReset}
            />
          )}

          {/* Thumbnails Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {pages.map((page, idx) => (
              <div
                key={page.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragIndex !== null && dragIndex !== idx) {
                    movePage(dragIndex, idx);
                    setDragIndex(idx);
                  }
                }}
                onDragEnd={() => setDragIndex(null)}
                className={`group flex flex-col overflow-hidden rounded-[var(--radius-lg)] border bg-[var(--surface-elevated)] transition ${
                  page.deleted
                    ? "border-dashed border-rose-500/40 opacity-50"
                    : page.selected
                      ? "border-[var(--tool-accent)] ring-2 ring-[rgb(var(--tool-accent-rgb)/0.25)]"
                      : "border-[var(--border)] hover:border-[var(--border-strong)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleSelect(page.id)}
                  disabled={page.deleted}
                  className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-[var(--bg-subtle)] p-2 focus:outline-none"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={page.thumbUrl}
                    alt={`Página ${page.originalPageNumber}`}
                    style={{ transform: `rotate(${page.rotation}deg)` }}
                    className="max-h-full max-w-full rounded-xs object-contain shadow-xs transition-transform duration-200"
                  />

                  <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                    #{idx + 1}
                    {page.originalPageNumber !== idx + 1 ? ` (orig. ${page.originalPageNumber})` : ""}
                  </span>

                  {page.selected && !page.deleted && (
                    <span
                      style={{ backgroundColor: "var(--tool-accent)" }}
                      className="absolute right-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                    >
                      Selecionada
                    </span>
                  )}

                  {page.deleted && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-xs font-semibold text-white">
                      Excluída
                    </span>
                  )}
                </button>

                <div className="flex items-center justify-between border-t border-[var(--border)] px-2 py-1.5">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => movePage(idx, idx - 1)}
                      disabled={idx === 0}
                      title="Mover para esquerda"
                      aria-label="Mover para esquerda"
                      className="rounded-[var(--radius-sm)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePage(idx, idx + 1)}
                      disabled={idx === pages.length - 1}
                      title="Mover para direita"
                      aria-label="Mover para direita"
                      className="rounded-[var(--radius-sm)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => rotatePage(page.id)}
                      disabled={page.deleted}
                      title="Girar 90°"
                      aria-label="Girar 90°"
                      className="rounded-[var(--radius-sm)] p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleDelete(page.id)}
                      title={page.deleted ? "Restaurar página" : "Excluir página"}
                      aria-label={page.deleted ? "Restaurar página" : "Excluir página"}
                      className={`rounded-[var(--radius-sm)] p-1 transition ${
                        page.deleted
                          ? "text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                          : "text-[var(--fg-subtle)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                      }`}
                    >
                      {page.deleted ? (
                        <Undo2 className="h-3.5 w-3.5" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {isRendering && pages.length === 0 && (
            <div className="flex items-center justify-center gap-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] py-12 text-sm text-[var(--fg-muted)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--tool-accent)]" />
              <span>Carregando miniaturas do PDF localmente...</span>
            </div>
          )}
        </div>
      )}
    </ToolShell>
  );
}
