import { getFileExtension, sanitizeFilename, stripExtension } from "@/lib/format";

export type Mp3Bitrate = "128k" | "192k" | "320k";

export interface FfmpegProgressInfo {
  stage: "loading-core" | "processing";
  label: string;
  percent: number;
}

interface FfmpegClient {
  loaded: boolean;
  load(config?: { coreURL?: string; wasmURL?: string }): Promise<boolean>;
  exec(args: string[]): Promise<number>;
  writeFile(path: string, data: Uint8Array | string): Promise<boolean>;
  readFile(path: string): Promise<Uint8Array | string>;
  deleteFile(path: string): Promise<boolean>;
  on(event: "progress", cb: (e: { progress: number; time: number }) => void): void;
  off(event: "progress", cb: (e: { progress: number; time: number }) => void): void;
}

interface FfmpegWasmGlobal {
  FFmpeg: new () => FfmpegClient;
}

let ffmpegSingleton: FfmpegClient | null = null;
let ffmpegLoadingPromise: Promise<FfmpegClient> | null = null;

async function loadFfmpegScript(): Promise<FfmpegWasmGlobal> {
  const win = window as unknown as { FFmpegWASM?: FfmpegWasmGlobal };
  if (win.FFmpegWASM?.FFmpeg) return win.FFmpegWASM;

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-semnuvem-ffmpeg="true"]'
    );
    if (existing) {
      if (win.FFmpegWASM?.FFmpeg) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Falha ao carregar FFmpeg.")), {
        once: true,
      });
      return;
    }

    const script = document.createElement("script");
    script.src = "/ffmpeg/ffmpeg.js";
    script.async = true;
    script.dataset.semnuvemFfmpeg = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Falha ao carregar o script local do FFmpeg."));
    document.head.appendChild(script);
  });

  if (!win.FFmpegWASM?.FFmpeg) {
    throw new Error("Motor FFmpeg indisponível após carregamento.");
  }
  return win.FFmpegWASM;
}

async function fetchAsBlobUrl(url: string, mimeType: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Não foi possível carregar ${url} (HTTP ${res.status}).`);
  }
  const buf = await res.arrayBuffer();
  return URL.createObjectURL(new Blob([buf], { type: mimeType }));
}

async function getFfmpeg(
  onProgress?: (info: FfmpegProgressInfo) => void
): Promise<FfmpegClient> {
  if (ffmpegSingleton) return ffmpegSingleton;
  if (ffmpegLoadingPromise) return ffmpegLoadingPromise;

  ffmpegLoadingPromise = (async () => {
    onProgress?.({
      stage: "loading-core",
      label: "Carregando núcleo FFmpeg (WASM local, ~30 MB no 1º uso)...",
      percent: 15,
    });

    const { FFmpeg } = await loadFfmpegScript();
    const ffmpeg = new FFmpeg();

    const [coreURL, wasmURL] = await Promise.all([
      fetchAsBlobUrl("/ffmpeg/ffmpeg-core.js", "text/javascript"),
      fetchAsBlobUrl("/ffmpeg/ffmpeg-core.wasm", "application/wasm"),
    ]);

    onProgress?.({
      stage: "loading-core",
      label: "Inicializando motor de mídia no navegador...",
      percent: 70,
    });

    await ffmpeg.load({ coreURL, wasmURL });
    ffmpegSingleton = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadingPromise;
  } catch (err) {
    ffmpegLoadingPromise = null;
    throw err;
  }
}

async function runWithProgress<T>(
  ffmpeg: FfmpegClient,
  label: string,
  onProgress: ((info: FfmpegProgressInfo) => void) | undefined,
  task: () => Promise<T>
): Promise<T> {
  const handler = ({ progress }: { progress: number }) => {
    const pct = Math.min(99, Math.max(1, Math.round(progress * 100)));
    onProgress?.({ stage: "processing", label, percent: pct });
  };

  ffmpeg.on("progress", handler);
  onProgress?.({ stage: "processing", label, percent: 5 });

  try {
    const res = await task();
    onProgress?.({ stage: "processing", label: "Concluído!", percent: 100 });
    return res;
  } finally {
    ffmpeg.off("progress", handler);
  }
}

function toUint8Array(data: unknown): Uint8Array<ArrayBuffer> {
  if (data instanceof Uint8Array) {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    return copy;
  }
  const encoded = new TextEncoder().encode(String(data));
  const copy = new Uint8Array(encoded.byteLength);
  copy.set(encoded);
  return copy;
}

async function fileToUint8Array(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export async function extractAudioToMp3(
  file: File,
  options: { bitrate: Mp3Bitrate },
  onProgress?: (info: FfmpegProgressInfo) => void
): Promise<{ blob: Blob; outputName: string }> {
  const ffmpeg = await getFfmpeg(onProgress);

  const ext = getFileExtension(file.name) || ".mp4";
  const inName = `input-${Date.now()}${ext}`;
  const outName = `output-${Date.now()}.mp3`;

  await ffmpeg.writeFile(inName, await fileToUint8Array(file));

  try {
    await runWithProgress(
      ffmpeg,
      "Extraindo faixa de áudio em MP3...",
      onProgress,
      async () => {
        const exitCode = await ffmpeg.exec([
          "-i",
          inName,
          "-vn",
          "-acodec",
          "libmp3lame",
          "-b:a",
          options.bitrate,
          outName,
        ]);
        if (exitCode !== 0) {
          throw new Error("Não foi possível extrair o áudio deste arquivo.");
        }
      }
    );

    const data = await ffmpeg.readFile(outName);
    const blob = new Blob([toUint8Array(data)], { type: "audio/mpeg" });
    const base = sanitizeFilename(stripExtension(file.name), "audio");
    return { blob, outputName: `${base}.mp3` };
  } finally {
    await ffmpeg.deleteFile(inName).catch(() => {});
    await ffmpeg.deleteFile(outName).catch(() => {});
  }
}

const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".ogg", ".opus", ".m4a", ".aac", ".flac"]);

const MIME_BY_EXTENSION: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
};

export async function trimMediaFile(
  file: File,
  options: { startSec: number; endSec: number; preciseReencode: boolean },
  onProgress?: (info: FfmpegProgressInfo) => void
): Promise<{ blob: Blob; outputName: string; mimeType: string }> {
  const duration = Math.max(0.2, options.endSec - options.startSec);
  const ffmpeg = await getFfmpeg(onProgress);

  const ext = getFileExtension(file.name) || (file.type.startsWith("audio/") ? ".mp3" : ".mp4");
  const isAudio = file.type.startsWith("audio/") || AUDIO_EXTENSIONS.has(ext);

  const inName = `trim-in-${Date.now()}${ext}`;
  // Stream copy (-c copy) must keep the source container so codecs (e.g. AAC in .m4a, VP9 in .webm) remain valid.
  const outExt = options.preciseReencode
    ? isAudio
      ? ext === ".wav"
        ? ".wav"
        : ".mp3"
      : ".mp4"
    : ext;
  const outName = `trim-out-${Date.now()}${outExt}`;

  await ffmpeg.writeFile(inName, await fileToUint8Array(file));

  try {
    await runWithProgress(
      ffmpeg,
      options.preciseReencode
        ? "Cortando e recodificando trecho com precisão..."
        : "Cortando trecho rapidamente...",
      onProgress,
      async () => {
        const args = options.preciseReencode
          ? isAudio
            ? [
                "-ss",
                options.startSec.toFixed(2),
                "-i",
                inName,
                "-t",
                duration.toFixed(2),
                ...(outExt === ".mp3" ? ["-acodec", "libmp3lame", "-b:a", "192k"] : []),
                outName,
              ]
            : [
                "-ss",
                options.startSec.toFixed(2),
                "-i",
                inName,
                "-t",
                duration.toFixed(2),
                "-c:v",
                "libx264",
                "-preset",
                "ultrafast",
                "-crf",
                "23",
                "-c:a",
                "aac",
                "-movflags",
                "+faststart",
                outName,
              ]
          : [
              "-ss",
              options.startSec.toFixed(2),
              "-i",
              inName,
              "-t",
              duration.toFixed(2),
              "-c",
              "copy",
              outName,
            ];

        const exitCode = await ffmpeg.exec(args);
        if (exitCode !== 0) {
          throw new Error(
            "Falha no corte rápido. Tente ativar a opção 'Corte preciso (recodificar)'."
          );
        }
      }
    );

    const data = await ffmpeg.readFile(outName);
    const mimeType =
      MIME_BY_EXTENSION[outExt] || (isAudio ? "audio/mpeg" : "video/mp4");
    const blob = new Blob([toUint8Array(data)], { type: mimeType });
    const base = sanitizeFilename(stripExtension(file.name), "recorte");
    return { blob, outputName: `${base}-cortado${outExt}`, mimeType };
  } finally {
    await ffmpeg.deleteFile(inName).catch(() => {});
    await ffmpeg.deleteFile(outName).catch(() => {});
  }
}

export async function convertVideoToGif(
  file: File,
  options: { startSec: number; endSec: number; fps: number; width: number },
  onProgress?: (info: FfmpegProgressInfo) => void
): Promise<{ blob: Blob; outputName: string }> {
  const duration = Math.min(30, Math.max(0.2, options.endSec - options.startSec));
  const ffmpeg = await getFfmpeg(onProgress);

  const ext = getFileExtension(file.name) || ".mp4";
  const inName = `gif-in-${Date.now()}${ext}`;
  const outName = `gif-out-${Date.now()}.gif`;

  await ffmpeg.writeFile(inName, await fileToUint8Array(file));

  try {
    await runWithProgress(
      ffmpeg,
      "Gerando GIF otimizado com paleta adaptativa...",
      onProgress,
      async () => {
        const filter = `fps=${options.fps},scale=${options.width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3`;
        const exitCode = await ffmpeg.exec([
          "-ss",
          options.startSec.toFixed(2),
          "-t",
          duration.toFixed(2),
          "-i",
          inName,
          "-vf",
          filter,
          "-loop",
          "0",
          outName,
        ]);
        if (exitCode !== 0) {
          throw new Error("Não foi possível converter este vídeo em GIF.");
        }
      }
    );

    const data = await ffmpeg.readFile(outName);
    const blob = new Blob([toUint8Array(data)], { type: "image/gif" });
    const base = sanitizeFilename(stripExtension(file.name), "animacao");
    return { blob, outputName: `${base}.gif` };
  } finally {
    await ffmpeg.deleteFile(inName).catch(() => {});
    await ffmpeg.deleteFile(outName).catch(() => {});
  }
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00.0";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${secs.toFixed(1).padStart(4, "0")}`;
}
