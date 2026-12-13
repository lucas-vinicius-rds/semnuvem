export type WhisperModelId =
  | "onnx-community/whisper-tiny"
  | "onnx-community/whisper-base"
  | "onnx-community/whisper-small";

export interface WhisperModelMeta {
  id: WhisperModelId;
  label: string;
  sizeHint: string;
  desc: string;
  recommended?: boolean;
}

export const WHISPER_MODELS: WhisperModelMeta[] = [
  {
    id: "onnx-community/whisper-tiny",
    label: "Whisper Tiny",
    sizeHint: "~45 MB",
    desc: "Mais leve e rápido (bom para áudios limpos em inglês/simples)",
  },
  {
    id: "onnx-community/whisper-base",
    label: "Whisper Base",
    sizeHint: "~90 MB",
    desc: "Equilibrado — ótimo custo-benefício para Português do Brasil",
    recommended: true,
  },
  {
    id: "onnx-community/whisper-small",
    label: "Whisper Small",
    sizeHint: "~250 MB",
    desc: "Alta precisão em PT-BR, sotaques, fala rápida e ruído de fundo",
  },
];

export interface TranscriptChunk {
  text: string;
  start: number;
  end: number | null;
}

export interface TranscriptionProgress {
  stage: "decoding" | "loading-model" | "transcribing";
  label: string;
  percent: number;
}

export interface TranscriptionResult {
  text: string;
  chunks: TranscriptChunk[];
  durationSec: number;
}

let whisperWorker: Worker | null = null;

function getWhisperWorker(): Worker {
  if (!whisperWorker) {
    whisperWorker = new Worker(new URL("../../workers/whisper.worker.ts", import.meta.url), {
      type: "module",
    });
  }
  return whisperWorker;
}

/**
 * Decodes any browser-supported audio file (MP3, WAV, OGG/Opus from WhatsApp, M4A, WebM)
 * into a 16 kHz mono Float32Array PCM buffer required by Whisper.
 */
async function decodeAudioTo16kMono(file: Blob): Promise<{
  pcm: Float32Array;
  durationSec: number;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();

  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const targetSampleRate = 16000;
    const durationSec = decoded.duration;
    const frameCount = Math.max(1, Math.ceil(durationSec * targetSampleRate));

    const offline = new OfflineAudioContext(1, frameCount, targetSampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    const channelData = rendered.getChannelData(0);
    // Copy into transferable buffer
    const pcm = new Float32Array(channelData.length);
    pcm.set(channelData);
    return { pcm, durationSec };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function transcribeAudioLocally(
  file: Blob,
  options: { modelId: WhisperModelId; language: string | null },
  onProgress?: (info: TranscriptionProgress) => void
): Promise<TranscriptionResult> {
  onProgress?.({
    stage: "decoding",
    label: "Decodificando áudio para 16 kHz mono...",
    percent: 12,
  });

  const { pcm, durationSec } = await decodeAudioTo16kMono(file);
  const worker = getWhisperWorker();
  const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return new Promise<TranscriptionResult>((resolve, reject) => {
    const onMessage = (
      event: MessageEvent<{
        type: "progress" | "result" | "error";
        requestId: string;
        stage?: "loading-model" | "transcribing";
        label?: string;
        percent?: number;
        text?: string;
        chunks?: TranscriptChunk[];
        error?: string;
      }>
    ) => {
      const msg = event.data;
      if (!msg || msg.requestId !== requestId) return;

      if (msg.type === "progress") {
        onProgress?.({
          stage: msg.stage || "transcribing",
          label: msg.label || "Processando...",
          percent: msg.percent ?? 50,
        });
      } else if (msg.type === "result") {
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
        resolve({
          text: msg.text || "",
          chunks: msg.chunks || [],
          durationSec,
        });
      } else if (msg.type === "error") {
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
        reject(new Error(msg.error || "Erro na transcrição local."));
      }
    };

    const onError = (err: ErrorEvent) => {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      reject(new Error(err.message || "Falha no Web Worker do Whisper."));
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage(
      {
        type: "transcribe",
        requestId,
        audio: pcm,
        modelId: options.modelId,
        language: options.language,
      },
      [pcm.buffer]
    );
  });
}

export function formatShortTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatSrtTime(seconds: number): string {
  const msTotal = Math.max(0, Math.round(seconds * 1000));
  const hrs = Math.floor(msTotal / 3_600_000);
  const mins = Math.floor((msTotal % 3_600_000) / 60_000);
  const secs = Math.floor((msTotal % 60_000) / 1000);
  const ms = msTotal % 1000;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function buildSrtFromChunks(chunks: TranscriptChunk[], fallbackDuration: number): string {
  return chunks
    .filter((c) => c.text.length > 0)
    .map((chunk, idx) => {
      const start = formatSrtTime(chunk.start);
      const endSec =
        chunk.end !== null && chunk.end > chunk.start
          ? chunk.end
          : Math.max(chunk.start + 1.5, fallbackDuration);
      const end = formatSrtTime(endSec);
      return `${idx + 1}\n${start} --> ${end}\n${chunk.text}\n`;
    })
    .join("\n");
}
