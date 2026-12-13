"use client";

import React, { useState } from "react";
import { Archive, Download, Loader2, RotateCcw } from "lucide-react";
import { computeSavingsPercent, formatBytes, triggerBlobDownload } from "@/lib/format";
import { createZipArchive, type ZipEntry } from "@/engines/zip/createZip";
import { ptBR } from "@/i18n/pt-BR";

interface ResultActionsProps {
  results: { name: string; blob: Blob; originalSize?: number }[];
  zipFilename?: string;
  onClear: () => void;
}

export function ResultActions({
  results,
  zipFilename = "lokalkit-lote.zip",
  onClear,
}: ResultActionsProps) {
  const [zipping, setZipping] = useState(false);

  if (results.length === 0) return null;

  const totalResultSize = results.reduce((acc, item) => acc + item.blob.size, 0);
  const hasOriginalSizes = results.every((item) => typeof item.originalSize === "number");
  const totalOriginalSize = hasOriginalSizes
    ? results.reduce((acc, item) => acc + (item.originalSize || 0), 0)
    : 0;
  const totalSavings = hasOriginalSizes
    ? computeSavingsPercent(totalOriginalSize, totalResultSize)
    : null;

  const handleDownloadSingle = () => {
    const first = results[0];
    if (first) triggerBlobDownload(first.blob, first.name);
  };

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const entries: ZipEntry[] = results.map((r) => ({ name: r.name, blob: r.blob }));
      const zipBlob = await createZipArchive(entries);
      triggerBlobDownload(zipBlob, zipFilename);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[rgb(var(--tool-accent-rgb)/0.3)] bg-[rgb(var(--tool-accent-rgb)/0.06)] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <div className="text-sm font-semibold text-[var(--fg)]">
          {results.length === 1
            ? "Arquivo pronto para download"
            : `${results.length} arquivos prontos para download`}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--fg-muted)]">
          <span>
            Total: <strong className="font-mono text-[var(--fg)]">{formatBytes(totalResultSize)}</strong>
          </span>
          {totalSavings !== null && totalOriginalSize > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                totalSavings > 0
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--bg-subtle)] text-[var(--fg-muted)]"
              }`}
            >
              {totalSavings > 0
                ? `Economia de ${formatBytes(totalOriginalSize - totalResultSize)} (-${totalSavings}%)`
                : `Original: ${formatBytes(totalOriginalSize)}`}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {results.length === 1 ? (
          <button
            type="button"
            onClick={handleDownloadSingle}
            style={{ backgroundColor: "var(--tool-accent)" }}
            className="inline-flex items-center gap-2 rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-90"
          >
            <Download className="h-4 w-4" />
            <span>{ptBR.common.download}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={zipping}
            onClick={handleDownloadZip}
            style={{ backgroundColor: "var(--tool-accent)" }}
            className="inline-flex items-center gap-2 rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-60"
          >
            {zipping ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
            <span>{zipping ? ptBR.common.generatingZip : ptBR.common.downloadAllZip}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs font-medium text-[var(--fg-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{ptBR.common.clearAll}</span>
        </button>
      </div>
    </div>
  );
}
