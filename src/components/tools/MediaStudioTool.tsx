"use client";

import React, { useCallback, useRef, useState } from "react";
import {
  AlertCircle,
  Film,
  FolderOpen,
  HardDriveDownload,
  Loader2,
  Music,
  Scissors,
  Sparkles,
} from "lucide-react";
import { getToolById } from "@/registry/tools";
import { ToolShell } from "@/components/tool-kit/ToolShell";
import { DropzoneArea } from "@/components/tool-kit/DropzoneArea";
import { ResultActions } from "@/components/tool-kit/ResultActions";
import { MediaTimelineSlider } from "@/components/tool-kit/MediaTimelineSlider";
import { useObjectUrls } from "@/hooks/useObjectUrls";
import {
  convertVideoToGif,
  extractAudioToMp3,
  formatTimecode,
  trimMediaFile,
  type FfmpegProgressInfo,
  type Mp3Bitrate,
} from "@/engines/media/ffmpegStudio";
import { formatBytes, getFileExtension } from "@/lib/format";

type StudioMode = "mp3" | "trim" | "gif";

export function MediaStudioTool() {
  const tool = getToolById("media-studio")!;
  const { createUrl, revokeAll } = useObjectUrls();
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<StudioMode>("mp3");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [isAudioOnly, setIsAudioOnly] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPreviewingSelection, setIsPreviewingSelection] = useState(false);

  // Mode options
  const [bitrate, setBitrate] = useState<Mp3Bitrate>("192k");
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(10);
  const [preciseReencode, setPreciseReencode] = useState(false);
  const [gifFps, setGifFps] = useState(12);
  const [gifWidth, setGifWidth] = useState(480);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressInfo, setProgressInfo] = useState<FfmpegProgressInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    blob: Blob;
    name: string;
    url: string;
    kind: "audio" | "video" | "gif";
  } | null>(null);

  const handleReset = useCallback(() => {
    revokeAll();
    setSourceFile(null);
    setSourceUrl(null);
    setDuration(0);
    setCurrentTime(0);
    setStartSec(0);
    setEndSec(10);
    setIsPreviewingSelection(false);
    setResult(null);
    setError(null);
    setProgressInfo(null);
  }, [revokeAll]);

  const handleFilesAccepted = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (!file) return;
      revokeAll();

      const ext = getFileExtension(file.name);
      const audio =
        file.type.startsWith("audio/") || [".mp3", ".wav", ".ogg", ".m4a"].includes(ext);

      setSourceFile(file);
      setSourceUrl(createUrl(file));
      setIsAudioOnly(audio);
      setDuration(0);
      setCurrentTime(0);
      setStartSec(0);
      setEndSec(10);
      setIsPreviewingSelection(false);
      setResult(null);
      setError(null);
      setProgressInfo(null);

      if (audio && mode !== "trim") {
        setMode("trim");
      }
    },
    [createUrl, revokeAll, mode]
  );

  const handleLoadedMetadata = () => {
    const el = mediaRef.current;
    if (!el || !Number.isFinite(el.duration)) return;
    const total = Number(el.duration.toFixed(1));
    setDuration(total);
    setStartSec(0);
    setEndSec(mode === "gif" ? Math.min(total, 8) : total);
  };

  const handleTimeUpdate = () => {
    const el = mediaRef.current;
    if (!el) return;
    setCurrentTime(el.currentTime);
    if (isPreviewingSelection && el.currentTime >= endSec) {
      el.pause();
      setIsPreviewingSelection(false);
    }
  };

  const seekMedia = (sec: number) => {
    const el = mediaRef.current;
    if (!el) return;
    el.currentTime = sec;
    setCurrentTime(sec);
  };

  const togglePreviewSelection = () => {
    const el = mediaRef.current;
    if (!el) return;
    if (isPreviewingSelection) {
      el.pause();
      setIsPreviewingSelection(false);
      return;
    }
    el.currentTime = startSec;
    setCurrentTime(startSec);
    setIsPreviewingSelection(true);
    void el.play().catch(() => setIsPreviewingSelection(false));
  };

  const markCurrentTime = (which: "start" | "end") => {
    const el = mediaRef.current;
    if (!el) return;
    const now = Number(el.currentTime.toFixed(1));
    if (which === "start") {
      setStartSec(Math.min(now, Math.max(0, Number((endSec - 0.5).toFixed(1)))));
    } else {
      setEndSec(Math.max(now, Math.min(duration || now, Number((startSec + 0.5).toFixed(1)))));
    }
  };

  const handleRun = async () => {
    if (!sourceFile || isProcessing) return;
    setError(null);
    setResult(null);
    setIsProcessing(true);

    try {
      if (mode === "mp3") {
        const res = await extractAudioToMp3(sourceFile, { bitrate }, setProgressInfo);
        setResult({
          blob: res.blob,
          name: res.outputName,
          url: createUrl(res.blob),
          kind: "audio",
        });
      } else if (mode === "trim") {
        if (endSec <= startSec) {
          throw new Error("O tempo final deve ser maior que o tempo inicial.");
        }
        const res = await trimMediaFile(
          sourceFile,
          { startSec, endSec, preciseReencode },
          setProgressInfo
        );
        setResult({
          blob: res.blob,
          name: res.outputName,
          url: createUrl(res.blob),
          kind: res.mimeType.startsWith("audio/") ? "audio" : "video",
        });
      } else {
        if (endSec <= startSec) {
          throw new Error("O tempo final deve ser maior que o tempo inicial.");
        }
        const res = await convertVideoToGif(
          sourceFile,
          { startSec, endSec, fps: gifFps, width: gifWidth },
          setProgressInfo
        );
        setResult({
          blob: res.blob,
          name: res.outputName,
          url: createUrl(res.blob),
          kind: "gif",
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao processar a mídia com FFmpeg."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const tabs: { id: StudioMode; label: string; desc: string; icon: React.ReactNode; videoOnly?: boolean }[] = [
    {
      id: "mp3",
      label: "Extrair MP3",
      desc: "Converte o áudio do vídeo para MP3",
      icon: <Music className="h-4 w-4" />,
      videoOnly: true,
    },
    {
      id: "trim",
      label: "Cortar trecho",
      desc: "Recorta início e fim de vídeo ou áudio",
      icon: <Scissors className="h-4 w-4" />,
    },
    {
      id: "gif",
      label: "Vídeo → GIF",
      desc: "Cria GIF nítido de clipes curtos",
      icon: <Sparkles className="h-4 w-4" />,
      videoOnly: true,
    },
  ];

  return (
    <ToolShell tool={tool}>
      <input
        ref={replaceInputRef}
        type="file"
        accept={tool.acceptAttr}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) handleFilesAccepted([f]);
        }}
        className="hidden"
      />

      <div className="flex items-start gap-2.5 rounded-[var(--radius-lg)] border border-[rgb(var(--tool-accent-rgb)/0.3)] bg-[rgb(var(--tool-accent-rgb)/0.07)] px-4 py-3 text-xs text-[var(--fg-muted)]">
        <HardDriveDownload className="mt-0.5 h-4 w-4 shrink-0 text-[var(--tool-accent)]" />
        <span>
          <strong className="text-[var(--fg)]">FFmpeg em WebAssembly (100% local):</strong> ideal
          para vídeos curtos e áudios. O núcleo (~30 MB) é carregado sob demanda e fica em cache no
          navegador — sem enviar nada para servidores.
        </span>
      </div>

      {/* Mode tabs */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {tabs.map((tab) => {
          const disabledTab = Boolean(tab.videoOnly && isAudioOnly);
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              disabled={disabledTab || isProcessing}
              onClick={() => {
                setMode(tab.id);
                setResult(null);
                setError(null);
                if (tab.id === "gif" && duration > 0 && endSec - startSec > 12) {
                  setEndSec(Math.min(duration, Number((startSec + 8).toFixed(1))));
                }
              }}
              style={
                active
                  ? {
                      borderColor: "var(--tool-accent)",
                      backgroundColor: "rgb(var(--tool-accent-rgb) / 0.1)",
                    }
                  : undefined
              }
              className={`flex items-start gap-2.5 rounded-[var(--radius-lg)] border p-3 text-left transition ${
                disabledTab
                  ? "cursor-not-allowed border-dashed border-[var(--border)] opacity-45"
                  : active
                    ? ""
                    : "border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]"
              }`}
            >
              <span
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)]"
                style={{
                  backgroundColor: "rgb(var(--tool-accent-rgb) / 0.14)",
                  color: "var(--tool-accent)",
                }}
              >
                {tab.icon}
              </span>
              <div>
                <div className="text-xs font-semibold text-[var(--fg)]">{tab.label}</div>
                <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">{tab.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {!sourceFile ? (
        <DropzoneArea
          acceptAttr={tool.acceptAttr}
          acceptedExtensions={tool.acceptedExtensions}
          multiple={false}
          title="Arraste um vídeo (MP4, WebM, MOV) ou áudio (MP3, WAV, M4A, OGG)"
          subtitle="Recomendado para arquivos de até ~150 MB para melhor velocidade no navegador."
          onFilesAccepted={handleFilesAccepted}
        />
      ) : (
        <div className="space-y-4">
          {/* Compact Source Player */}
          <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <Film className="h-4 w-4 shrink-0 text-[var(--tool-accent)]" />
                <span className="truncate font-semibold text-[var(--fg)]">{sourceFile.name}</span>
                <span className="font-mono text-[var(--fg-subtle)]">
                  ({formatBytes(sourceFile.size)}
                  {duration > 0 ? ` • ${formatTimecode(duration)}` : ""})
                </span>
              </div>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => replaceInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Trocar arquivo</span>
              </button>
            </div>

            <div className="flex items-center justify-center bg-black/90 p-2.5">
              {isAudioOnly ? (
                <audio
                  ref={mediaRef as React.RefObject<HTMLAudioElement>}
                  src={sourceUrl || undefined}
                  controls
                  onLoadedMetadata={handleLoadedMetadata}
                  onTimeUpdate={handleTimeUpdate}
                  onPause={() => setIsPreviewingSelection(false)}
                  className="w-full max-w-lg py-2"
                />
              ) : (
                <video
                  ref={mediaRef as React.RefObject<HTMLVideoElement>}
                  src={sourceUrl || undefined}
                  controls
                  onLoadedMetadata={handleLoadedMetadata}
                  onTimeUpdate={handleTimeUpdate}
                  onPause={() => setIsPreviewingSelection(false)}
                  className="max-h-[220px] w-auto max-w-full rounded-xs object-contain"
                />
              )}
            </div>
          </div>

          {/* Mode-specific Controls */}
          <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
            {mode === "mp3" && (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--fg-muted)]">
                    Qualidade do MP3 (Bitrate)
                  </label>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {(["128k", "192k", "320k"] as Mp3Bitrate[]).map((b) => {
                      const active = bitrate === b;
                      return (
                        <button
                          key={b}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setBitrate(b)}
                          style={
                            active
                              ? {
                                  borderColor: "var(--tool-accent)",
                                  backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
                                  color: "var(--tool-accent)",
                                }
                              : undefined
                          }
                          className={`h-9 rounded-[var(--radius-md)] border px-3.5 font-mono transition ${
                            active
                              ? "font-semibold shadow-xs"
                              : "border-[var(--border)] bg-[var(--bg)] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                          }`}
                        >
                          {b}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {(mode === "trim" || mode === "gif") && (
              <div className="space-y-4">
                <MediaTimelineSlider
                  duration={duration || Math.max(endSec, 10)}
                  startSec={startSec}
                  endSec={endSec}
                  currentTime={currentTime}
                  isPreviewingSelection={isPreviewingSelection}
                  disabled={isProcessing}
                  onChangeRange={(nextStart, nextEnd) => {
                    setStartSec(nextStart);
                    setEndSec(nextEnd);
                  }}
                  onSeek={seekMedia}
                  onTogglePreviewSelection={togglePreviewSelection}
                  onMarkCurrent={markCurrentTime}
                />

                {mode === "trim" && (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--fg-muted)]">
                    <input
                      type="checkbox"
                      checked={preciseReencode}
                      onChange={(e) => setPreciseReencode(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--tool-accent)]"
                    />
                    <span>
                      <strong className="text-[var(--fg)]">Corte preciso (recodificar)</strong> —
                      mais lento, mas exato no segundo escolhido (desmarcado = corte instantâneo).
                    </span>
                  </label>
                )}

                {mode === "gif" && (
                  <div className="flex flex-wrap items-center gap-5 border-t border-[var(--border)] pt-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[var(--fg-muted)]">
                        FPS (Fluidez)
                      </label>
                      <select
                        value={gifFps}
                        onChange={(e) => setGifFps(Number(e.target.value))}
                        className="h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)]"
                      >
                        <option value={8}>8 fps (super leve)</option>
                        <option value={12}>12 fps (equilibrado)</option>
                        <option value={15}>15 fps (fluido)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[var(--fg-muted)]">
                        Largura do GIF
                      </label>
                      <select
                        value={gifWidth}
                        onChange={(e) => setGifWidth(Number(e.target.value))}
                        className="h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)]"
                      >
                        <option value={320}>320px (leve)</option>
                        <option value={480}>480px (padrão)</option>
                        <option value={640}>640px (alta nitidez)</option>
                      </select>
                    </div>

                    <p className="text-[11px] text-[var(--fg-subtle)]">
                      Máx. recomendado de 30s por GIF para manter o arquivo leve.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end border-t border-[var(--border)] pt-3">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void handleRun()}
                style={{ backgroundColor: "var(--tool-accent)" }}
                className="inline-flex items-center gap-2 rounded-[var(--radius-md)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-50"
              >
                {isProcessing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mode === "mp3" ? (
                  <Music className="h-4 w-4" />
                ) : mode === "trim" ? (
                  <Scissors className="h-4 w-4" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  {isProcessing
                    ? "Processando..."
                    : mode === "mp3"
                      ? "Extrair MP3 agora"
                      : mode === "trim"
                        ? "Cortar trecho"
                        : "Converter para GIF"}
                </span>
              </button>
            </div>
          </div>

          {/* Progress */}
          {isProcessing && progressInfo && (
            <div className="rounded-[var(--radius-lg)] border border-[rgb(var(--tool-accent-rgb)/0.35)] bg-[var(--surface-elevated)] p-4">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-[var(--fg)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--tool-accent)]" />
                  <span>{progressInfo.label}</span>
                </span>
                <span className="font-mono font-semibold text-[var(--tool-accent)]">
                  {progressInfo.percent}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${Math.max(5, progressInfo.percent)}%`,
                    backgroundColor: "var(--tool-accent)",
                  }}
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Compact Output Preview & Download */}
          {result && (
            <div className="space-y-3">
              <ResultActions
                results={[{ name: result.name, blob: result.blob }]}
                onClear={handleReset}
              />

              <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5">
                <div className="mb-2 text-xs font-semibold text-[var(--fg-muted)]">
                  Prévia do resultado — {result.name}
                </div>
                {result.kind === "audio" && (
                  <audio src={result.url} controls className="w-full max-w-lg" />
                )}
                {result.kind === "video" && (
                  <video
                    src={result.url}
                    controls
                    className="mx-auto max-h-[220px] rounded-xs"
                  />
                )}
                {result.kind === "gif" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={result.url}
                    alt={result.name}
                    className="mx-auto max-h-[220px] rounded-xs border border-[var(--border)]"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </ToolShell>
  );
}
