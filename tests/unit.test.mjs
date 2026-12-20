import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import JSZip from "jszip";

import {
  formatBytes,
  computeSavingsPercent,
  stripExtension,
  sanitizeFilename,
  getFileExtension,
} from "@/lib/format.ts";
import {
  normalizeHex,
  hexToRgb,
  rgbToHex,
  hexToRgbTriplet,
  rgbToHsv,
  hsvToRgb,
  getContrastForeground,
} from "@/lib/color.ts";
import { sanitizePreferences, DEFAULT_PREFERENCES } from "@/lib/preferences.ts";
import { classifyCacheName, summarizeCaches, buildWarmToolRoutes } from "@/lib/pwa.ts";
import { TOOLS_REGISTRY, getToolById, getToolBySlug, getActiveTools } from "@/registry/tools.ts";
import { CATEGORIES, CATEGORY_ORDER } from "@/registry/categories.ts";
import { parsePageRangeExpression, buildOrganizedPdf } from "@/engines/pdf/organizePdf.ts";
import { getPdfPageCount, mergePdfFiles } from "@/engines/pdf/mergePdfs.ts";
import {
  parseInlineMarkdown,
  parseMarkdownDocument,
  renderMarkdownToPdf,
} from "@/engines/pdf/markdownToPdf.ts";
import { createZipArchive } from "@/engines/zip/createZip.ts";
import { formatShortTimestamp, buildSrtFromChunks } from "@/engines/ai/transcribeAudio.ts";

async function makeSamplePdfFile(name, linesPerPage) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of linesPerPage) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(text, { x: 50, y: 760, size: 16, font, color: rgb(0.1, 0.1, 0.1) });
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: "application/pdf" });
}

test("lib/format: formatBytes, computeSavingsPercent, stripExtension, sanitizeFilename, getFileExtension", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(-5), "0 B");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1024), "1.00 KB");
  assert.equal(formatBytes(15 * 1024), "15.0 KB");
  assert.equal(formatBytes(150 * 1024), "150 KB");
  assert.equal(computeSavingsPercent(1000, 250), 75);
  assert.equal(computeSavingsPercent(0, 100), 0);
  assert.equal(stripExtension("foto.final.png"), "foto.final");
  assert.equal(stripExtension(".gitignore"), ".gitignore");
  assert.equal(sanitizeFilename(" Meu Relatório: 2026/01? "), "Meu-Relatório-2026-01");
  assert.equal(sanitizeFilename("   ", "padrao"), "padrao");
  assert.equal(getFileExtension("VIDEO.MKV"), ".mkv");
  assert.equal(getFileExtension("semextensao"), "");
});

test("lib/color: hex/rgb/hsv conversions and contrast", () => {
  assert.equal(normalizeHex("#abc"), "#aabbcc");
  assert.equal(normalizeHex("invalid", "#112233"), "#112233");
  assert.deepEqual(hexToRgb("#ff8000"), { r: 255, g: 128, b: 0 });
  assert.equal(rgbToHex({ r: 255, g: 0, b: 15 }), "#ff000f");
  assert.equal(hexToRgbTriplet("#4f46e5"), "79 70 229");
  const hsv = rgbToHsv({ r: 255, g: 102, b: 0 });
  const roundtrip = hsvToRgb(hsv);
  assert.ok(Math.abs(roundtrip.r - 255) <= 1);
  assert.ok(Math.abs(roundtrip.g - 102) <= 1);
  assert.ok(Math.abs(roundtrip.b - 0) <= 1);
  assert.equal(getContrastForeground("#ffffff"), "#09090b");
  assert.equal(getContrastForeground("#000000"), "#ffffff");
});

test("lib/preferences: sanitizePreferences handles corrupt inputs and clamps bounds", () => {
  const defaults = sanitizePreferences(null);
  assert.deepEqual(defaults, DEFAULT_PREFERENCES);

  const sanitized = sanitizePreferences({
    theme: "invalid-theme",
    accentMode: "custom",
    customAccent: "free",
    customAccentHex: "#0f0",
    surface: "tinted",
    density: "compact",
    radius: "rounded",
    reducedMotion: "yes",
    wallpaper: { enabled: true, opacity: 999, blur: -10, name: "bg.jpg", updatedAt: 123 },
    pinnedTools: ["pdf-merge", "not-a-tool", "pdf-merge", "media-studio"],
    recentTools: ["ai-transcribe", "ai-transcribe", "fake"],
    toolDefaults: { imageQuality: 5, defaultImageFormat: "avif" },
  });

  assert.equal(sanitized.theme, "system");
  assert.equal(sanitized.customAccentHex, "#00ff00");
  assert.equal(sanitized.reducedMotion, false);
  assert.equal(sanitized.wallpaper.opacity, 100);
  assert.equal(sanitized.wallpaper.blur, 0);
  assert.deepEqual(sanitized.pinnedTools, ["pdf-merge", "media-studio"]);
  assert.deepEqual(sanitized.recentTools, ["ai-transcribe"]);
  assert.equal(sanitized.toolDefaults.imageQuality, 20);
  assert.equal(sanitized.toolDefaults.defaultImageFormat, "webp");
});

test("registry: all tools have valid metadata and matching Next.js route pages on disk", () => {
  const active = getActiveTools();
  assert.ok(active.length >= 9);

  const ids = new Set();
  const slugs = new Set();

  for (const tool of TOOLS_REGISTRY) {
    assert.ok(!ids.has(tool.id), `Duplicate tool id: ${tool.id}`);
    assert.ok(!slugs.has(tool.slug), `Duplicate tool slug: ${tool.slug}`);
    ids.add(tool.id);
    slugs.add(tool.slug);

    assert.ok(CATEGORIES[tool.category], `Missing category ${tool.category}`);
    assert.ok(CATEGORY_ORDER.includes(tool.category));
    assert.ok(tool.acceptedExtensions.length > 0);
    assert.ok(tool.acceptAttr.length > 0);
    assert.ok(tool.seo.metaTitle.length > 10);
    assert.ok(tool.seo.metaDescription.length > 20);
    assert.ok(tool.seo.faq.length >= 2);

    assert.equal(getToolById(tool.id)?.id, tool.id);
    assert.equal(getToolBySlug(`${tool.slug}/`)?.id, tool.id);

    const appPage = path.join(process.cwd(), "src", "app", tool.slug.slice(1), "page.tsx");
    assert.ok(fs.existsSync(appPage), `Missing app page: ${appPage}`);
  }
});

test("engines/pdf: parsePageRangeExpression, mergePdfFiles, getPdfPageCount, buildOrganizedPdf", async () => {
  assert.deepEqual(parsePageRangeExpression("1-3, 5; 8-6 99", 10), [1, 2, 3, 5, 6, 7, 8]);
  assert.deepEqual(parsePageRangeExpression("abc", 5), []);

  const pdfA = await makeSamplePdfFile("a.pdf", ["A Page 1", "A Page 2"]);
  const pdfB = await makeSamplePdfFile("b.pdf", ["B Page 1", "B Page 2", "B Page 3"]);

  assert.equal(await getPdfPageCount(pdfA), 2);
  assert.equal(await getPdfPageCount(pdfB), 3);

  const merged = await mergePdfFiles([pdfA, pdfB]);
  assert.equal(merged.totalPages, 5);
  assert.equal(merged.blob.type, "application/pdf");

  const reloadedMerged = await PDFDocument.load(await merged.blob.arrayBuffer());
  assert.equal(reloadedMerged.getPageCount(), 5);

  const organizedBlob = await buildOrganizedPdf(pdfB, [
    { originalIndex: 2, extraRotation: 90 },
    { originalIndex: 0, extraRotation: 180 },
  ]);
  const reloadedOrg = await PDFDocument.load(await organizedBlob.arrayBuffer());
  assert.equal(reloadedOrg.getPageCount(), 2);
  assert.equal(reloadedOrg.getPage(0).getRotation().angle, 90);
  assert.equal(reloadedOrg.getPage(1).getRotation().angle, 180);
});

test("engines/pdf/markdownToPdf: parses markdown and generates valid multi-page PDF", async () => {
  const inline = parseInlineMarkdown("Texto **negrito**, *itálico*, `codigo` e [link](https://example.com)");
  assert.ok(inline.some((s) => s.type === "bold" && s.text === "negrito"));
  assert.ok(inline.some((s) => s.type === "italic" && s.text === "itálico"));
  assert.ok(inline.some((s) => s.type === "code" && s.text === "codigo"));
  assert.ok(inline.some((s) => s.type === "link" && s.url === "https://example.com"));

  const md = [
    "# Título Principal",
    "",
    "Parágrafo com **destaque** e acentuação: çãõé.",
    "",
    "- Item 1",
    "- Item 2",
    "",
    "> Citação importante",
    "",
    "```ts",
    "const x = 42;",
    "```",
    "",
    "| Col A | Col B |",
    "| --- | --- |",
    "| 1 | 2 |",
    "",
    "---",
  ].join("\n");

  const blocks = parseMarkdownDocument(md);
  assert.ok(blocks.some((b) => b.type === "heading" && b.level === 1));
  assert.ok(blocks.some((b) => b.type === "list"));
  assert.ok(blocks.some((b) => b.type === "blockquote"));
  assert.ok(blocks.some((b) => b.type === "code"));
  assert.ok(blocks.some((b) => b.type === "table"));
  assert.ok(blocks.some((b) => b.type === "hr"));

  const pdfBlob = await renderMarkdownToPdf(md, {
    pageSize: "a4",
    font: "editorial",
    spacing: "normal",
    baseFontSize: 11,
    showPageNumbers: true,
  });
  const doc = await PDFDocument.load(await pdfBlob.arrayBuffer());
  assert.ok(doc.getPageCount() >= 1);
});

test("engines/zip/createZip: deduplicates filenames cleanly and produces readable zip", async () => {
  const zipBlob = await createZipArchive([
    { name: "foto.png", blob: new Blob(["one"], { type: "image/png" }) },
    { name: "foto.png", blob: new Blob(["two"], { type: "image/png" }) },
    { name: "foto.png", blob: new Blob(["three"], { type: "image/png" }) },
    { name: "readme", blob: new Blob(["hello"], { type: "text/plain" }) },
    { name: "readme", blob: new Blob(["world"], { type: "text/plain" }) },
  ]);
  const loaded = await JSZip.loadAsync(await zipBlob.arrayBuffer());
  const names = Object.keys(loaded.files).sort();
  assert.deepEqual(names, ["foto-2.png", "foto-3.png", "foto.png", "readme", "readme-2"]);
  assert.equal(await loaded.file("foto-2.png").async("string"), "two");
});

test("engines/ai/transcribeAudio: timestamp and SRT formatting", () => {
  assert.equal(formatShortTimestamp(0), "00:00");
  assert.equal(formatShortTimestamp(125.9), "02:05");
  const srt = buildSrtFromChunks(
    [
      { text: "Olá mundo", start: 0, end: 1.5 },
      { text: "Segunda frase", start: 2.25, end: null },
    ],
    5
  );
  assert.match(srt, /1\n00:00:00,000 --> 00:00:01,500\nOlá mundo/);
  assert.match(srt, /2\n00:00:02,250 --> 00:00:05,000\nSegunda frase/);
});

test("lib/pwa: classifies caches, summarizes buckets, and normalizes warm routes", () => {
  assert.equal(classifyCacheName("semnuvem-app-v1"), "app");
  assert.equal(classifyCacheName("semnuvem-static-v1"), "app");
  assert.equal(classifyCacheName("semnuvem-media-v1"), "media");
  assert.equal(classifyCacheName("transformers-cache"), "ai");
  assert.equal(classifyCacheName("imgly-models"), "ai");
  assert.equal(classifyCacheName("custom-misc"), "other");

  const summary = summarizeCaches([
    { name: "semnuvem-app-v1", entryCount: 12 },
    { name: "semnuvem-media-v1", entryCount: 4 },
    { name: "transformers-cache", entryCount: 6 },
    { name: "other-store", entryCount: 1 },
  ]);
  assert.equal(summary.totalEntries, 23);
  assert.equal(summary.appEntries, 12);
  assert.equal(summary.mediaEntries, 4);
  assert.equal(summary.aiEntries, 6);
  assert.equal(summary.otherEntries, 1);

  assert.deepEqual(buildWarmToolRoutes(["/pdf/juntar", "imagem/comprimir/", "/pdf/juntar/"]), [
    "/",
    "/offline/",
    "/pdf/juntar/",
    "/imagem/comprimir/",
  ]);
});
