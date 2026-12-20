"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { AlertCircle, ClipboardPaste, Plus, UploadCloud } from "lucide-react";
import { ptBR } from "@/i18n/pt-BR";
import { getFileExtension } from "@/lib/format";

const MIME_TO_EXTENSIONS: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "text/markdown": [".md", ".markdown"],
  "text/x-markdown": [".md", ".markdown"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/avif": [".avif"],
  "image/heic": [".heic", ".heif"],
  "image/heif": [".heic", ".heif"],
  "image/heic-sequence": [".heic", ".heif"],
  "image/heif-sequence": [".heic", ".heif"],
  "video/mp4": [".mp4"],
  "video/webm": [".webm"],
  "video/quicktime": [".mov"],
  "video/x-matroska": [".mkv"],
  "audio/mpeg": [".mp3"],
  "audio/mp3": [".mp3"],
  "audio/wav": [".wav"],
  "audio/x-wav": [".wav"],
  "audio/wave": [".wav"],
  "audio/ogg": [".ogg", ".opus"],
  "application/ogg": [".ogg", ".opus"],
  "audio/opus": [".opus"],
  "audio/mp4": [".m4a"],
  "audio/x-m4a": [".m4a"],
  "audio/aac": [".m4a"],
  "audio/webm": [".webm"],
};

const PASTED_EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "application/pdf": ".pdf",
};

interface DropzoneAreaProps {
  acceptAttr: string;
  acceptedExtensions: string[];
  multiple?: boolean;
  allowPaste?: boolean;
  compact?: boolean;
  disabled?: boolean;
  title?: string;
  subtitle?: string;
  onFilesAccepted: (files: File[]) => void;
}

export function DropzoneArea({
  acceptAttr,
  acceptedExtensions,
  multiple = true,
  allowPaste = false,
  compact = false,
  disabled = false,
  title,
  subtitle,
  onFilesAccepted,
}: DropzoneAreaProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const normalizedExts = acceptedExtensions.map((e) => e.toLowerCase());

  const validateAndEmit = useCallback(
    (fileList: File[]) => {
      if (disabled || fileList.length === 0) return;

      const accepted: File[] = [];
      const rejected: string[] = [];

      for (const file of fileList) {
        const ext = getFileExtension(file.name);
        const extMatch = ext !== "" && normalizedExts.includes(ext);
        const normalizedMime = file.type.split(";")[0].trim().toLowerCase();
        const mappedExts = MIME_TO_EXTENSIONS[normalizedMime] ?? [];
        const mimeMatch = mappedExts.some((candidate) => normalizedExts.includes(candidate));

        if (extMatch || mimeMatch) {
          accepted.push(file);
        } else {
          rejected.push(file.name || "arquivo desconhecido");
        }
      }

      if (rejected.length > 0) {
        setErrorMessage(
          `Formato não suportado (${rejected.slice(0, 3).join(", ")}${
            rejected.length > 3 ? ` e +${rejected.length - 3}` : ""
          }). Aceitos: ${acceptedExtensions.join(", ")}.`
        );
      } else {
        setErrorMessage(null);
      }

      if (accepted.length > 0) {
        onFilesAccepted(multiple ? accepted : [accepted[0]]);
      }
    },
    [disabled, normalizedExts, acceptedExtensions, multiple, onFilesAccepted]
  );

  // Global Ctrl+V clipboard paste support when allowPaste is active
  useEffect(() => {
    if (!allowPaste || disabled) return;
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const items = event.clipboardData?.items;
      if (!items) return;

      const pastedFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === "file") {
          const blob = item.getAsFile();
          if (blob) {
            const normalizedMime = blob.type.split(";")[0].trim().toLowerCase();
            const ext = PASTED_EXT_BY_MIME[normalizedMime] ?? "";
            const named =
              blob.name && blob.name !== "image.png"
                ? blob
                : new File([blob], `colado-${Date.now()}${ext}`, {
                    type: blob.type || "application/octet-stream",
                  });
            pastedFiles.push(named);
          }
        }
      }

      if (pastedFiles.length > 0) {
        event.preventDefault();
        validateAndEmit(pastedFiles);
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [allowPaste, disabled, validateAndEmit]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    validateAndEmit(files);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    validateAndEmit(files);
    e.target.value = "";
  };

  return (
    <div className="space-y-2.5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        role="button"
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        aria-label={title || "Selecionar ou arrastar arquivos"}
        style={
          isDragging
            ? {
                borderColor: "var(--tool-accent)",
                backgroundColor: "rgb(var(--tool-accent-rgb) / 0.08)",
              }
            : undefined
        }
        className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-[var(--radius-xl)] border-2 border-dashed text-center transition ${
          disabled ? "pointer-events-none opacity-55" : ""
        } ${
          isDragging
            ? "scale-[1.005]"
            : "border-[var(--border-strong)] bg-[var(--surface-elevated)] hover:border-[rgb(var(--tool-accent-rgb)/0.7)] hover:bg-[var(--bg-subtle)]/60"
        } ${compact ? "px-4 py-4 sm:flex-row sm:justify-between sm:text-left" : "px-6 py-12"}`}
      >
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept={acceptAttr}
          multiple={multiple}
          disabled={disabled}
          onChange={handleInputChange}
          className="hidden"
        />

        {compact ? (
          <>
            <div className="flex items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)]"
                style={{
                  backgroundColor: "rgb(var(--tool-accent-rgb) / 0.12)",
                  color: "var(--tool-accent)",
                }}
              >
                <Plus className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-semibold text-[var(--fg)]">
                  {title || ptBR.common.addMoreFiles}
                </div>
                <div className="text-xs text-[var(--fg-muted)]">
                  Arraste aqui, clique para escolher
                  {allowPaste ? " ou pressione Ctrl+V" : ""}
                </div>
              </div>
            </div>
            <span className="mt-2 rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-[11px] text-[var(--fg-muted)] sm:mt-0">
              {acceptedExtensions.join(" ")}
            </span>
          </>
        ) : (
          <>
            <span
              className="mb-4 flex h-14 w-14 items-center justify-center rounded-[var(--radius-lg)] transition-transform group-hover:scale-105"
              style={{
                backgroundColor: "rgb(var(--tool-accent-rgb) / 0.12)",
                color: "var(--tool-accent)",
              }}
            >
              <UploadCloud className="h-7 w-7" />
            </span>

            <p className="text-base font-semibold text-[var(--fg)]">
              {title ||
                (multiple
                  ? "Arraste seus arquivos aqui ou clique para selecionar"
                  : "Arraste seu arquivo aqui ou clique para selecionar")}
            </p>
            <p className="mt-1 max-w-md text-xs text-[var(--fg-muted)]">
              {subtitle ||
                `Formatos aceitos: ${acceptedExtensions.join(", ")}. Processamento imediato e 100% local.`}
            </p>

            {allowPaste && (
              <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1 text-[11px] font-medium text-[var(--fg-muted)]">
                <ClipboardPaste className="h-3.5 w-3.5" />
                <span>{ptBR.common.pasteHint}</span>
              </div>
            )}
          </>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[var(--radius-md)] border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
