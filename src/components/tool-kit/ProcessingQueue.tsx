"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Clock, Download, Eye, Loader2, Trash2 } from "lucide-react";
import { computeSavingsPercent, formatBytes } from "@/lib/format";
import { ptBR } from "@/i18n/pt-BR";

export type QueueItemStatus = "pending" | "processing" | "done" | "error";

export interface QueueDisplayItem {
  id: string;
  name: string;
  outputName?: string;
  originalSize: number;
  resultSize?: number;
  status: QueueItemStatus;
  error?: string;
  thumbnailUrl?: string;
  badge?: string;
  selected?: boolean;
}

interface ProcessingQueueProps {
  items: QueueDisplayItem[];
  progressPercent?: number;
  isProcessing?: boolean;
  onSelect?: (id: string) => void;
  onDownload?: (id: string) => void;
  onRemove?: (id: string) => void;
}

export function ProcessingQueue({
  items,
  progressPercent = 0,
  isProcessing = false,
  onSelect,
  onDownload,
  onRemove,
}: ProcessingQueueProps) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-3">
      {/* Global progress bar when processing or partially done */}
      {(isProcessing || progressPercent > 0) && (
        <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--fg)]">
              {isProcessing ? ptBR.common.processing : ptBR.common.ready}
            </span>
            <span className="font-mono font-semibold text-[var(--tool-accent)]">
              {Math.min(100, Math.max(0, Math.round(progressPercent)))}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, progressPercent))}%`,
                backgroundColor: "var(--tool-accent)",
              }}
            />
          </div>
        </div>
      )}

      {/* Items list */}
      <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)]">
        {items.map((item) => {
          const savings =
            typeof item.resultSize === "number"
              ? computeSavingsPercent(item.originalSize, item.resultSize)
              : null;

          return (
            <li
              key={item.id}
              onClick={() => onSelect?.(item.id)}
              className={`flex items-center gap-3 px-3.5 py-2.5 transition ${
                onSelect ? "cursor-pointer hover:bg-[var(--bg-subtle)]/70" : ""
              } ${
                item.selected ? "bg-[rgb(var(--tool-accent-rgb)/0.08)]" : ""
              }`}
            >
              {/* Thumbnail */}
              {item.thumbnailUrl ? (
                <div className="checkerboard-bg h-11 w-11 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.thumbnailUrl}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}

              {/* Name & size delta */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-[var(--fg)]">
                    {item.outputName || item.name}
                  </p>
                  {item.badge && (
                    <span className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--fg-muted)]">
                      {item.badge}
                    </span>
                  )}
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--fg-muted)]">
                  <span className="font-mono">{formatBytes(item.originalSize)}</span>
                  {typeof item.resultSize === "number" && (
                    <>
                      <span>→</span>
                      <span className="font-mono font-semibold text-[var(--fg)]">
                        {formatBytes(item.resultSize)}
                      </span>
                      {savings !== null && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            savings > 0
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : savings === 0
                                ? "bg-[var(--bg-subtle)] text-[var(--fg-muted)]"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {savings > 0 ? `-${savings}%` : savings === 0 ? "0%" : `+${Math.abs(savings)}%`}
                        </span>
                      )}
                    </>
                  )}
                  {item.error && (
                    <span className="text-rose-600 dark:text-rose-400">{item.error}</span>
                  )}
                </div>
              </div>

              {/* Status & Actions */}
              <div
                className="flex shrink-0 items-center gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                {item.status === "pending" && (
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--fg-subtle)]">
                    <Clock className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{ptBR.common.pending}</span>
                  </span>
                )}
                {item.status === "processing" && (
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--tool-accent)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </span>
                )}
                {item.status === "error" && (
                  <AlertCircle className="h-4 w-4 text-rose-500" />
                )}
                {item.status === "done" && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                )}

                {onSelect && item.status === "done" && (
                  <button
                    type="button"
                    onClick={() => onSelect(item.id)}
                    title={ptBR.common.preview}
                    className="rounded-[var(--radius-sm)] p-1.5 text-[var(--fg-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                )}

                {onDownload && item.status === "done" && (
                  <button
                    type="button"
                    onClick={() => onDownload(item.id)}
                    title={ptBR.common.download}
                    className="rounded-[var(--radius-sm)] p-1.5 text-[var(--tool-accent)] transition hover:bg-[rgb(var(--tool-accent-rgb)/0.12)]"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                )}

                {onRemove && !isProcessing && (
                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    title={ptBR.common.remove}
                    className="rounded-[var(--radius-sm)] p-1.5 text-[var(--fg-subtle)] transition hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
