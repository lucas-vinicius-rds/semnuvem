import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();

function copyAsset(candidates, destPath, label) {
  const source = candidates.find((candidate) => fs.existsSync(candidate));
  if (!source) {
    console.log(`[copy-workers] ${label} not found yet (will retry after install).`);
    return;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(source, destPath);
  console.log(`[copy-workers] Copied ${label} -> ${path.relative(rootDir, destPath)}`);
}

// 1. pdfjs-dist worker
copyAsset(
  [
    path.join(rootDir, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs"),
    path.join(rootDir, "node_modules", "pdfjs-dist", "build", "pdf.worker.mjs"),
  ],
  path.join(rootDir, "public", "workers", "pdf.worker.min.mjs"),
  "pdf.worker.min.mjs"
);

// 2. FFmpeg pre-bundled browser UMD wrapper + worker + single-threaded WASM core (zero COOP/COEP required)
copyAsset(
  [path.join(rootDir, "node_modules", "@ffmpeg", "ffmpeg", "dist", "umd", "ffmpeg.js")],
  path.join(rootDir, "public", "ffmpeg", "ffmpeg.js"),
  "ffmpeg.js"
);
copyAsset(
  [path.join(rootDir, "node_modules", "@ffmpeg", "ffmpeg", "dist", "umd", "814.ffmpeg.js")],
  path.join(rootDir, "public", "ffmpeg", "814.ffmpeg.js"),
  "814.ffmpeg.js"
);
copyAsset(
  [path.join(rootDir, "node_modules", "@ffmpeg", "core", "dist", "umd", "ffmpeg-core.js")],
  path.join(rootDir, "public", "ffmpeg", "ffmpeg-core.js"),
  "ffmpeg-core.js"
);
copyAsset(
  [path.join(rootDir, "node_modules", "@ffmpeg", "core", "dist", "umd", "ffmpeg-core.wasm")],
  path.join(rootDir, "public", "ffmpeg", "ffmpeg-core.wasm"),
  "ffmpeg-core.wasm"
);
