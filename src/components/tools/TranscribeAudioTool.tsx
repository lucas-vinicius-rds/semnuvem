"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AudioLines,
  Check,
  Copy,
  Download,
  FolderOpen,
  HardDriveDownload,
  Loader2,
  Mic,
  RotateCcw,
  Square,
} from "lucide-react";
import { getToolById } from "@/registry/tools";
import { ToolShell } from "@/components/tool-kit/ToolShell";
import { DropzoneArea } from "@/components/tool-kit/DropzoneArea";
import { useObjectUrls } from "@/hooks/useObjectUrls";
import {
  WHISPER_MODELS,
  buildSrtFromChunks,
  formatShortTimestamp,
  transcribeAudioLocally,
  type TranscriptionProgress,
  type TranscriptionResult,
  type WhisperModelId,
} from "@/engines/ai/transcribeAudio";
import { formatBytes, sanitizeFilename, stripExtension, triggerBlobDownload } from "@/lib/format";

const LANGUAGES = [
  { value: "portuguese", label: "Português (BR)" },
  { value: "auto", label: "Detectar automaticamente" },
  { value: "english", label: "Inglês" },
  { value: "spanish", label: "Espanhol" },
];

export function TranscribeAudioTool() {
  const tool = getToolById("ai-transcribe")!;
  const { createUrl, revokeAll } = useObjectUrls();
  const audioRef = useRef<HTMLAudioElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [modelId, setModelId] = useState<WhisperModelId>("onnx-community/whisper-base");
  const [language, setLanguage] = useState<string>("portuguese");

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [progressInfo, setProgressInfo] = useState<TranscriptionProgress | null>(null);
  const [result, setResult] = useState<TranscriptionResult | null>(null);
  const [viewTab, setViewTab] = useState<"text" | "timestamps">("text");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleReset = useCallback(() => {
    revokeAll();
    setAudioFile(null);
    setAudioUrl(null);
    setResult(null);
    setProgressInfo(null);
    setError(null);
  }, [revokeAll]);

  const handleFilesAccepted = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (!file) return;
      revokeAll();
      setAudioFile(file);
      setAudioUrl(createUrl(file));
      setResult(null);
      setError(null);
      setProgressInfo(null);
    },
    [createUrl, revokeAll]
  );

  const handleStartRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Gravação de microfone não suportada neste navegador.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const ext = blob.type.includes("ogg") ? "ogg" : "webm";
        const recordedFile = new File([blob], `gravacao-${Date.now()}.${ext}`, {
          type: blob.type,
        });
        handleFilesAccepted([recordedFile]);
        setIsRecording(false);
        setRecordingSeconds(0);
      };

      recorder.start();
      setRecordingSeconds(0);
      setIsRecording(true);
    } catch {
      setError("Permissão de microfone negada ou dispositivo não encontrado.");
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const handleTranscribe = async () => {
    if (!audioFile || isTranscribing) return;
    setError(null);
    setResult(null);
    setIsTranscribing(true);

    try {
      const res = await transcribeAudioLocally(
        audioFile,
        {
          modelId,
          language: language === "auto" ? null : language,
        },
        setProgressInfo
      );
      setResult(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível transcrever este áudio."
      );
    } finally {
      setIsTranscribing(false);
      setProgressInfo(null);
    }
  };

  const handleCopy = async () => {
    if (!result?.text) return;
    await navigator.clipboard.writeText(result.text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadTxt = () => {
    if (!result?.text) return;
    const base = sanitizeFilename(stripExtension(audioFile?.name || "transcricao"), "transcricao");
    const blob = new Blob([result.text], { type: "text/plain;charset=utf-8" });
    triggerBlobDownload(blob, `${base}.txt`);
  };

  const handleDownloadSrt = () => {
    if (!result || result.chunks.length === 0) return;
    const base = sanitizeFilename(stripExtension(audioFile?.name || "legenda"), "legenda");
    const srt = buildSrtFromChunks(result.chunks, result.durationSec);
    const blob = new Blob([srt], { type: "application/x-subrip;charset=utf-8" });
    triggerBlobDownload(blob, `${base}.srt`);
  };

  const seekAudio = (seconds: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = seconds;
    void audioRef.current.play();
  };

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
          <strong className="text-[var(--fg)]">Whisper 100% local (Web Worker):</strong> ideal para
          áudios do WhatsApp (.ogg/.opus), entrevistas e notas de voz. O modelo é baixado uma vez e
          fica em cache no navegador — seus áudios nunca saem do dispositivo.
        </span>
      </div>

      {/* Model & Language selectors */}
      <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {WHISPER_MODELS.map((m) => {
            const active = modelId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={isTranscribing}
                onClick={() => setModelId(m.id)}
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
          <div className="flex items-center gap-2">
            <label htmlFor="whisper-lang" className="text-xs font-semibold text-[var(--fg-muted)]">
              Idioma do áudio:
            </label>
            <select
              id="whisper-lang"
              value={language}
              disabled={isTranscribing}
              onChange={(e) => setLanguage(e.target.value)}
              className="h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
            >
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={isTranscribing}
            onClick={isRecording ? handleStopRecording : () => void handleStartRecording()}
            className={`inline-flex items-center gap-2 rounded-[var(--radius-md)] border px-3.5 py-2 text-xs font-semibold transition ${
              isRecording
                ? "border-rose-500 bg-rose-500 text-white"
                : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--tool-accent)] hover:text-[var(--tool-accent)]"
            }`}
          >
            {isRecording ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Parar gravação ({formatShortTimestamp(recordingSeconds)})</span>
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" />
                <span>Gravar pelo microfone</span>
              </>
            )}
          </button>
        </div>
      </div>

      {!audioFile ? (
        <DropzoneArea
          acceptAttr={tool.acceptAttr}
          acceptedExtensions={tool.acceptedExtensions}
          multiple={false}
          disabled={isRecording}
          title="Arraste um áudio (MP3, WAV, OGG/WhatsApp, M4A, WebM) ou grave acima"
          subtitle="A transcrição roda em Web Worker sem travar o navegador."
          onFilesAccepted={handleFilesAccepted}
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--fg)]">{audioFile.name}</p>
                <p className="font-mono text-xs text-[var(--fg-muted)]">
                  {formatBytes(audioFile.size)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isTranscribing}
                  onClick={() => replaceInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Trocar áudio</span>
                </button>

                <button
                  type="button"
                  disabled={isTranscribing}
                  onClick={() => void handleTranscribe()}
                  style={{ backgroundColor: "var(--tool-accent)" }}
                  className="inline-flex items-center gap-2 rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-50"
                >
                  {isTranscribing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <AudioLines className="h-4 w-4" />
                  )}
                  <span>{isTranscribing ? "Transcrevendo..." : "Transcrever áudio"}</span>
                </button>
              </div>
            </div>

            {audioUrl && <audio ref={audioRef} src={audioUrl} controls className="mt-3 w-full" />}
          </div>

          {isTranscribing && progressInfo && (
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
                    width: `${Math.max(6, progressInfo.percent)}%`,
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

          {result && (
            <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    aria-pressed={viewTab === "text"}
                    onClick={() => setViewTab("text")}
                    style={
                      viewTab === "text"
                        ? {
                            borderColor: "var(--tool-accent)",
                            backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
                            color: "var(--tool-accent)",
                          }
                        : undefined
                    }
                    className={`rounded-[var(--radius-md)] border px-3 py-1.5 transition ${
                      viewTab === "text"
                        ? "font-semibold shadow-xs"
                        : "border-[var(--border)] bg-[var(--bg)] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                    }`}
                  >
                    Texto completo
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewTab === "timestamps"}
                    onClick={() => setViewTab("timestamps")}
                    style={
                      viewTab === "timestamps"
                        ? {
                            borderColor: "var(--tool-accent)",
                            backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
                            color: "var(--tool-accent)",
                          }
                        : undefined
                    }
                    className={`rounded-[var(--radius-md)] border px-3 py-1.5 transition ${
                      viewTab === "timestamps"
                        ? "font-semibold shadow-xs"
                        : "border-[var(--border)] bg-[var(--bg)] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                    }`}
                  >
                    Com tempos ({result.chunks.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] hover:border-[var(--tool-accent)]"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied ? "Copiado!" : "Copiar"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTxt}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] hover:border-[var(--tool-accent)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>.TXT</span>
                  </button>
                  {result.chunks.length > 0 && (
                    <button
                      type="button"
                      onClick={handleDownloadSrt}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] hover:border-[var(--tool-accent)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>.SRT</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-xs text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Limpar</span>
                  </button>
                </div>
              </div>

              <div className="p-4">
                {viewTab === "text" ? (
                  <textarea
                    readOnly
                    value={result.text || "(Nenhuma fala detectada neste áudio.)"}
                    rows={8}
                    className="w-full resize-y rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] p-3 text-sm leading-relaxed text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
                  />
                ) : (
                  <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {result.chunks.map((chunk, idx) => (
                      <li
                        key={`${chunk.start}-${idx}`}
                        className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                      >
                        <button
                          type="button"
                          onClick={() => seekAudio(chunk.start)}
                          title="Ir para este trecho no áudio"
                          className="shrink-0 rounded bg-[rgb(var(--tool-accent-rgb)/0.14)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--tool-accent)] hover:underline"
                        >
                          {formatShortTimestamp(chunk.start)}
                          {chunk.end !== null ? ` → ${formatShortTimestamp(chunk.end)}` : ""}
                        </button>
                        <span className="text-[var(--fg)]">{chunk.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </ToolShell>
  );
}
