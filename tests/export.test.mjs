import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { TOOLS_REGISTRY } from "@/registry/tools.ts";

const rootDir = process.cwd();
const outDir = path.join(rootDir, "out");

test("static export: out/ contains all active tool pages, workers, ffmpeg, and SEO files", () => {
  assert.ok(fs.existsSync(outDir), "Pasta out/ não encontrada. Execute npm run build antes.");

  for (const tool of TOOLS_REGISTRY) {
    const outPage = path.join(outDir, tool.slug.slice(1), "index.html");
    assert.ok(fs.existsSync(outPage), `HTML estático ausente em out/: ${outPage}`);
  }

  for (const asset of [
    "public/workers/pdf.worker.min.mjs",
    "public/ffmpeg/ffmpeg.js",
    "public/ffmpeg/814.ffmpeg.js",
    "public/ffmpeg/ffmpeg-core.js",
    "public/ffmpeg/ffmpeg-core.wasm",
    "public/sw.js",
    "public/icons/icon-192.png",
    "public/icons/icon-512.png",
    "public/icons/icon-maskable-512.png",
    "public/icons/apple-touch-icon.png",
    "out/index.html",
    "out/offline/index.html",
    "out/manifest.webmanifest",
    "out/sw.js",
    "out/icons/icon-192.png",
    "out/icons/icon-512.png",
    "out/icons/icon-maskable-512.png",
    "out/icons/apple-touch-icon.png",
    "out/workers/pdf.worker.min.mjs",
    "out/ffmpeg/ffmpeg.js",
    "out/ffmpeg/814.ffmpeg.js",
    "out/ffmpeg/ffmpeg-core.js",
    "out/ffmpeg/ffmpeg-core.wasm",
    "out/sitemap.xml",
    "out/robots.txt",
  ]) {
    assert.ok(fs.existsSync(path.join(rootDir, asset)), `Asset obrigatório ausente: ${asset}`);
  }

  const manifestRaw = fs.readFileSync(path.join(outDir, "manifest.webmanifest"), "utf8");
  const manifest = JSON.parse(manifestRaw);
  assert.equal(manifest.short_name, "SemNuvem");
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 3);
});
