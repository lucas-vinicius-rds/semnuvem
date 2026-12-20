/// <reference lib="webworker" />

import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

env.allowLocalModels = false;
env.useBrowserCache = true;

interface TranscribeRequest {
  type: "transcribe";
  requestId: string;
  audio: Float32Array;
  modelId: string;
  language: string | null;
}

let cachedModelId: string | null = null;
let cachedPipeline: AutomaticSpeechRecognitionPipeline | null = null;

async function getTranscriber(
  modelId: string,
  requestId: string
): Promise<AutomaticSpeechRecognitionPipeline> {
  if (cachedPipeline && cachedModelId === modelId) {
    return cachedPipeline;
  }

  cachedPipeline = null;
  cachedModelId = null;

  const instance = await pipeline("automatic-speech-recognition", modelId, {
    device: "wasm",
    // Keep audio encoder in fp32 for crisp speech features in Portuguese, quantize decoder for speed
    dtype: {
      encoder_model: "fp32",
      decoder_model_merged: "q4",
    },
    progress_callback: (info: {
      status?: string;
      file?: string;
      progress?: number;
    }) => {
      if (info.status === "progress" && typeof info.progress === "number") {
        self.postMessage({
          type: "progress",
          requestId,
          stage: "loading-model",
          label: `Baixando modelo Whisper para cache local (${info.file || "ONNX"})...`,
          percent: Math.min(99, Math.max(1, Math.round(info.progress))),
        });
      } else if (info.status === "initiate") {
        self.postMessage({
          type: "progress",
          requestId,
          stage: "loading-model",
          label: "Preparando arquivos do modelo Whisper no navegador...",
          percent: 5,
        });
      }
    },
  });

  cachedPipeline = instance as unknown as AutomaticSpeechRecognitionPipeline;
  cachedModelId = modelId;
  return cachedPipeline;
}

self.addEventListener("message", async (event: MessageEvent<TranscribeRequest>) => {
  // Dedicated workers receive an empty string origin for same-origin parent messages.
  if (event.origin !== "" && event.origin !== self.location.origin) return;
  const data = event.data;
  if (!data || data.type !== "transcribe") return;

  const { requestId, audio, modelId, language } = data;

  try {
    const transcriber = await getTranscriber(modelId, requestId);

    self.postMessage({
      type: "progress",
      requestId,
      stage: "transcribing",
      label: "Transcrevendo áudio localmente com Whisper...",
      percent: 60,
    });

    const output = await transcriber(audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
      task: "transcribe",
      no_repeat_ngram_size: 3,
      repetition_penalty: 1.1,
      ...(language ? { language } : {}),
    });

    const single = Array.isArray(output) ? output[0] : output;
    const text = typeof single?.text === "string" ? single.text.trim() : "";
    const rawChunks = Array.isArray(single?.chunks) ? single.chunks : [];
    const chunks = rawChunks.map(
      (chunk: { text?: string; timestamp?: [number | null, number | null] }) => ({
        text: (chunk.text || "").trim(),
        start: typeof chunk.timestamp?.[0] === "number" ? chunk.timestamp[0] : 0,
        end: typeof chunk.timestamp?.[1] === "number" ? chunk.timestamp[1] : null,
      })
    );

    self.postMessage({
      type: "result",
      requestId,
      text,
      chunks,
    });
  } catch (err) {
    self.postMessage({
      type: "error",
      requestId,
      error:
        err instanceof Error
          ? err.message
          : "Falha ao executar a transcrição local com Whisper.",
    });
  }
});
