"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  FileCode2,
  FileOutput,
  FileText,
  FolderOpen,
  Loader2,
  Upload,
} from "lucide-react";
import { getToolById } from "@/registry/tools";
import { ToolShell } from "@/components/tool-kit/ToolShell";
import { DropzoneArea } from "@/components/tool-kit/DropzoneArea";
import { ResultActions } from "@/components/tool-kit/ResultActions";
import { useObjectUrls } from "@/hooks/useObjectUrls";
import {
  convertPdfToDocx,
  convertPdfToImages,
  convertPdfToTextFormat,
  type DocxConvertMode,
  type PdfConvertProgress,
  type PdfConvertTarget,
} from "@/engines/pdf/convertPdf";
import {
  MARKDOWN_FONT_OPTIONS,
  MARKDOWN_FONT_SIZES,
  parseMarkdownDocument,
  renderMarkdownToPdf,
  type InlineSpan,
  type MarkdownPdfFont,
  type MarkdownPdfPageSize,
  type MarkdownPdfSpacing,
} from "@/engines/pdf/markdownToPdf";
import { formatBytes, sanitizeFilename, stripExtension } from "@/lib/format";

type ConverterTab = "pdf-to-any" | "md-to-pdf";
type MdViewLayout = "split" | "editor" | "preview";

const PDF_TARGETS: { id: PdfConvertTarget; label: string; desc: string; badge?: string }[] = [
  { id: "docx", label: "DOCX (Word)", desc: "Editável ou imagem fiel", badge: "WIP" },
  { id: "png", label: "PNG", desc: "Imagens sem perdas" },
  { id: "jpeg", label: "JPG", desc: "Imagens leves" },
  { id: "webp", label: "WebP", desc: "Moderno e compacto" },
  { id: "txt", label: "TXT", desc: "Texto puro limpo" },
  { id: "md", label: "Markdown", desc: "Texto estruturado (.md)" },
  { id: "html", label: "HTML", desc: "Página web limpa" },
];

const SAMPLE_MARKDOWN = `# Relatório do Projeto — SemNuvem

Documento gerado **100% no navegador** a partir de *Markdown*, com tipografia vetorial selecionável e privacidade total.

## Principais Diferenciais

- **Privacidade absoluta:** nenhum arquivo é enviado para servidores externos.
- **Recursos suportados:** títulos, *itálico*, **negrito**, \`código inline\` e [links clicáveis](https://semnuvem.com.br).
- **Alta produtividade:** exportação rápida em A4 ou Carta com numeração de páginas.

> "Seus contratos, documentos e fotos nunca saem do seu dispositivo."

### Exemplo de Tabela

| Módulo | Recursos | Execução |
| --- | --- | --- |
| PDF | Juntar, Organizar, Converter | 100% Local |
| Imagens | Lote HEIC/WebP, Compressor | Web Worker |
| IA Local | Fundo & Transcrição Whisper | Cache local |

### Bloco de Código

\`\`\`ts
export function localFirst(): string {
  return "Zero upload, custo zero de servidor";
}
\`\`\`

---

Pronto para editar ou carregar seu próprio arquivo \`.md\`.`;

function RenderInlineSpans({ spans }: { spans: InlineSpan[] }) {
  return (
    <>
      {spans.map((span, idx) => {
        if (span.type === "bold") return <strong key={idx}>{span.text}</strong>;
        if (span.type === "italic") return <em key={idx}>{span.text}</em>;
        if (span.type === "bold-italic") {
          return (
            <strong key={idx}>
              <em>{span.text}</em>
            </strong>
          );
        }
        if (span.type === "code") {
          return (
            <code
              key={idx}
              style={{
                backgroundColor: "#f4f4f5",
                color: "#be123c",
                padding: "1px 5px",
                borderRadius: "4px",
                fontSize: "0.88em",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
              }}
            >
              {span.text}
            </code>
          );
        }
        if (span.type === "link") {
          return (
            <span key={idx} style={{ color: "#3730a3", textDecoration: "underline" }}>
              {span.text}
            </span>
          );
        }
        return <React.Fragment key={idx}>{span.text}</React.Fragment>;
      })}
    </>
  );
}

export function PdfConverterTool() {
  const tool = getToolById("pdf-convert")!;
  const { createUrl, revokeAll } = useObjectUrls();
  const replacePdfRef = useRef<HTMLInputElement>(null);
  const uploadMdRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<ConverterTab>("pdf-to-any");

  // --- Tab 1: PDF -> Any ---
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [target, setTarget] = useState<PdfConvertTarget>("docx");
  const [docxMode, setDocxMode] = useState<DocxConvertMode>("editable");
  const [imageScale, setImageScale] = useState<1 | 2 | 3>(2);
  const [imageQuality, setImageQuality] = useState<number>(88);
  const [pageRange, setPageRange] = useState<string>("");

  const [isConvertingPdf, setIsConvertingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<PdfConvertProgress | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [scannedWarning, setScannedWarning] = useState(false);
  const [pdfResults, setPdfResults] = useState<{ name: string; blob: Blob; previewUrl?: string }[]>(
    []
  );
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  // --- Tab 2: Markdown -> PDF ---
  const [markdown, setMarkdown] = useState<string>(SAMPLE_MARKDOWN);
  const [mdFilename, setMdFilename] = useState<string>("documento");
  const [mdFont, setMdFont] = useState<MarkdownPdfFont>("helvetica");
  const [mdSpacing, setMdSpacing] = useState<MarkdownPdfSpacing>("normal");
  const [mdPageSize, setMdPageSize] = useState<MarkdownPdfPageSize>("a4");
  const [mdFontSize, setMdFontSize] = useState<number>(11);
  const [mdShowPages, setMdShowPages] = useState<boolean>(true);
  const [mdLayout, setMdLayout] = useState<MdViewLayout>("split");
  const [isRenderingMd, setIsRenderingMd] = useState(false);
  const [mdError, setMdError] = useState<string | null>(null);
  const [mdResult, setMdResult] = useState<{ name: string; blob: Blob } | null>(null);

  const resetPdfState = useCallback(() => {
    revokeAll();
    setPdfFile(null);
    setPdfResults([]);
    setTextPreview(null);
    setScannedWarning(false);
    setPdfError(null);
    setPdfProgress(null);
  }, [revokeAll]);

  const handlePdfAccepted = useCallback(
    (files: File[]) => {
      const f = files[0];
      if (!f) return;
      revokeAll();
      setPdfFile(f);
      setPdfResults([]);
      setTextPreview(null);
      setScannedWarning(false);
      setPdfError(null);
      setPdfProgress(null);
    },
    [revokeAll]
  );

  const handleConvertPdf = async () => {
    if (!pdfFile || isConvertingPdf) return;
    revokeAll();
    setPdfError(null);
    setScannedWarning(false);
    setPdfResults([]);
    setTextPreview(null);
    setIsConvertingPdf(true);

    try {
      if (target === "docx") {
        const res = await convertPdfToDocx(
          pdfFile,
          { mode: docxMode, pageRangeExpr: pageRange },
          setPdfProgress
        );
        setScannedWarning(res.isLikelyScanned);
        setPdfResults([{ name: res.outputName, blob: res.blob }]);
      } else if (target === "png" || target === "jpeg" || target === "webp") {
        const imgs = await convertPdfToImages(
          pdfFile,
          { format: target, scale: imageScale, quality: imageQuality, pageRangeExpr: pageRange },
          setPdfProgress
        );
        setPdfResults(
          imgs.map((img) => ({
            name: img.name,
            blob: img.blob,
            previewUrl: createUrl(img.blob),
          }))
        );
      } else {
        const res = await convertPdfToTextFormat(
          pdfFile,
          { format: target, pageRangeExpr: pageRange },
          setPdfProgress
        );
        setScannedWarning(res.isLikelyScanned);
        setTextPreview(res.previewText);
        setPdfResults([{ name: res.outputName, blob: res.blob }]);
      }
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Não foi possível converter este PDF."
      );
    } finally {
      setIsConvertingPdf(false);
    }
  };

  const handleCopyText = async () => {
    if (!textPreview) return;
    await navigator.clipboard.writeText(textPreview);
    setCopiedText(true);
    window.setTimeout(() => setCopiedText(false), 1800);
  };

  const handleUploadMarkdownFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    setMarkdown(text);
    setMdFilename(sanitizeFilename(stripExtension(file.name), "documento"));
    setMdResult(null);
    setMdError(null);
  };

  const handleGenerateMdPdf = async () => {
    if (!markdown.trim() || isRenderingMd) return;
    setMdError(null);
    setIsRenderingMd(true);
    try {
      const blob = await renderMarkdownToPdf(markdown, {
        pageSize: mdPageSize,
        font: mdFont,
        spacing: mdSpacing,
        baseFontSize: mdFontSize,
        showPageNumbers: mdShowPages,
      });
      const safeName = `${sanitizeFilename(mdFilename, "documento")}.pdf`;
      setMdResult({ name: safeName, blob });
    } catch (err) {
      setMdError(
        err instanceof Error ? err.message : "Erro ao gerar PDF a partir do Markdown."
      );
    } finally {
      setIsRenderingMd(false);
    }
  };

  const parsedMdBlocks = useMemo(() => parseMarkdownDocument(markdown), [markdown]);
  const selectedFontMeta = useMemo(
    () => MARKDOWN_FONT_OPTIONS.find((f) => f.id === mdFont) || MARKDOWN_FONT_OPTIONS[0],
    [mdFont]
  );

  const previewLineHeight =
    mdSpacing === "compact" ? 1.38 : mdSpacing === "relaxed" ? 1.7 : 1.55;
  const previewBlockGap =
    mdSpacing === "compact" ? "0.55rem" : mdSpacing === "relaxed" ? "1.1rem" : "0.8rem";

  return (
    <ToolShell tool={tool}>
      <input
        ref={replacePdfRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) handlePdfAccepted([f]);
        }}
        className="hidden"
      />
      <input
        ref={uploadMdRef}
        type="file"
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        onChange={(e) => void handleUploadMarkdownFile(e)}
        className="hidden"
      />

      {/* Separated top mode selector */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          aria-pressed={activeTab === "pdf-to-any"}
          onClick={() => setActiveTab("pdf-to-any")}
          style={
            activeTab === "pdf-to-any"
              ? {
                  borderColor: "var(--tool-accent)",
                  backgroundColor: "rgb(var(--tool-accent-rgb) / 0.12)",
                }
              : undefined
          }
          className={`flex items-start gap-3 rounded-[var(--radius-lg)] border p-3.5 text-left transition ${
            activeTab === "pdf-to-any"
              ? "shadow-xs"
              : "border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]"
          }`}
        >
          <span
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)]"
            style={{
              backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
              color: "var(--tool-accent)",
            }}
          >
            <FileText className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-semibold text-[var(--fg)]">PDF → Outros formatos</div>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              Exporte para Word (DOCX), PNG, JPG, WebP, TXT, Markdown ou HTML.
            </p>
          </div>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === "md-to-pdf"}
          onClick={() => setActiveTab("md-to-pdf")}
          style={
            activeTab === "md-to-pdf"
              ? {
                  borderColor: "var(--tool-accent)",
                  backgroundColor: "rgb(var(--tool-accent-rgb) / 0.12)",
                }
              : undefined
          }
          className={`flex items-start gap-3 rounded-[var(--radius-lg)] border p-3.5 text-left transition ${
            activeTab === "md-to-pdf"
              ? "shadow-xs"
              : "border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]"
          }`}
        >
          <span
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)]"
            style={{
              backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
              color: "var(--tool-accent)",
            }}
          >
            <FileCode2 className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-semibold text-[var(--fg)]">Markdown (.md) → PDF</div>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              Envie um arquivo .md ou edite ao vivo com prévia e gere PDF vetorial.
            </p>
          </div>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: PDF -> DOCX / IMAGES / TXT / MD / HTML                         */}
      {/* ===================================================================== */}
      {activeTab === "pdf-to-any" ? (
        <div className="space-y-4">
          {!pdfFile ? (
            <DropzoneArea
              acceptAttr="application/pdf,.pdf"
              acceptedExtensions={[".pdf"]}
              multiple={false}
              title="Arraste um arquivo PDF para converter"
              subtitle="Converta para DOCX (Word), imagens em alta resolução, TXT, Markdown ou HTML 100% no navegador."
              onFilesAccepted={handlePdfAccepted}
            />
          ) : (
            <div className="space-y-4">
              <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--fg)]">
                      {pdfFile.name}
                    </p>
                    <p className="font-mono text-xs text-[var(--fg-muted)]">
                      {formatBytes(pdfFile.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isConvertingPdf}
                    onClick={() => replacePdfRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Trocar PDF</span>
                  </button>
                </div>

                {/* Output format grid */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                    Formato de saída
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                    {PDF_TARGETS.map((t) => {
                      const active = target === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          disabled={isConvertingPdf}
                          onClick={() => {
                            setTarget(t.id);
                            setPdfResults([]);
                            setTextPreview(null);
                            setScannedWarning(false);
                          }}
                          style={
                            active
                              ? {
                                  borderColor: "var(--tool-accent)",
                                  backgroundColor: "rgb(var(--tool-accent-rgb) / 0.14)",
                                }
                              : undefined
                          }
                          className={`rounded-[var(--radius-md)] border p-2.5 text-left transition ${
                            active
                              ? "shadow-xs"
                              : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-[var(--fg)]">{t.label}</span>
                            {t.badge && (
                              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-amber-700 dark:text-amber-300">
                                {t.badge}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[10px] text-[var(--fg-muted)]">{t.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Format-specific controls */}
                <div className="flex flex-col gap-4 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex flex-wrap items-end gap-4">
                    {target === "docx" && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-[var(--fg-muted)]">
                            Modo de conversão DOCX
                          </span>
                          <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-amber-700 dark:text-amber-300">
                            WIP • Em evolução
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <button
                            type="button"
                            aria-pressed={docxMode === "editable"}
                            onClick={() => setDocxMode("editable")}
                            style={
                              docxMode === "editable"
                                ? {
                                    borderColor: "var(--tool-accent)",
                                    backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
                                    color: "var(--tool-accent)",
                                  }
                                : undefined
                            }
                            className={`h-9 rounded-[var(--radius-md)] border px-3 transition ${
                              docxMode === "editable"
                                ? "font-semibold shadow-xs"
                                : "border-[var(--border)] bg-[var(--bg)] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                            }`}
                          >
                            Texto editável
                          </button>
                          <button
                            type="button"
                            aria-pressed={docxMode === "pages-as-images"}
                            onClick={() => setDocxMode("pages-as-images")}
                            style={
                              docxMode === "pages-as-images"
                                ? {
                                    borderColor: "var(--tool-accent)",
                                    backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
                                    color: "var(--tool-accent)",
                                  }
                                : undefined
                            }
                            className={`h-9 rounded-[var(--radius-md)] border px-3 transition ${
                              docxMode === "pages-as-images"
                                ? "font-semibold shadow-xs"
                                : "border-[var(--border)] bg-[var(--bg)] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                            }`}
                          >
                            Páginas como imagem (layout fiel)
                          </button>
                        </div>
                        <p className="max-w-lg text-[11px] text-[var(--fg-subtle)]">
                          A reconstrução de layouts complexos 100% no navegador ainda está em evolução
                          (WIP). Para preservar o visual idêntico ao PDF, use “Páginas como imagem”.
                        </p>
                      </div>
                    )}

                    {(target === "png" || target === "jpeg" || target === "webp") && (
                      <>
                        <div className="space-y-1.5">
                          <span className="block text-xs font-medium text-[var(--fg-muted)]">
                            Resolução
                          </span>
                          <div className="flex items-center gap-2 text-xs">
                            {([1, 2, 3] as (1 | 2 | 3)[]).map((sc) => {
                              const active = imageScale === sc;
                              return (
                                <button
                                  key={sc}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setImageScale(sc)}
                                  style={
                                    active
                                      ? {
                                          borderColor: "var(--tool-accent)",
                                          backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
                                          color: "var(--tool-accent)",
                                        }
                                      : undefined
                                  }
                                  className={`h-9 rounded-[var(--radius-md)] border px-3 font-mono transition ${
                                    active
                                      ? "font-semibold shadow-xs"
                                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                                  }`}
                                >
                                  {sc}x
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {target !== "png" && (
                          <div className="w-40 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-[var(--fg-muted)]">Qualidade</span>
                              <span className="font-mono font-semibold text-[var(--tool-accent)]">
                                {imageQuality}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={40}
                              max={100}
                              value={imageQuality}
                              onChange={(e) => setImageQuality(Number(e.target.value))}
                              className="w-full accent-[var(--tool-accent)]"
                            />
                          </div>
                        )}
                      </>
                    )}

                    <div className="space-y-1.5">
                      <label
                        htmlFor="pdf-convert-range"
                        className="block text-xs font-medium text-[var(--fg-muted)]"
                      >
                        Páginas (opcional)
                      </label>
                      <input
                        id="pdf-convert-range"
                        type="text"
                        value={pageRange}
                        onChange={(e) => setPageRange(e.target.value)}
                        placeholder="Todas (ex.: 1-3, 5)"
                        className="h-9 w-44 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none placeholder:text-[var(--fg-subtle)] focus:border-[var(--tool-accent)]"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isConvertingPdf}
                    onClick={() => void handleConvertPdf()}
                    style={{ backgroundColor: "var(--tool-accent)" }}
                    className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-50"
                  >
                    {isConvertingPdf ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <FileOutput className="h-4 w-4" />
                    )}
                    <span>
                      {isConvertingPdf
                        ? "Convertendo..."
                        : `Converter para ${target.toUpperCase()}`}
                    </span>
                  </button>
                </div>
              </div>

              {isConvertingPdf && pdfProgress && (
                <div className="rounded-[var(--radius-lg)] border border-[rgb(var(--tool-accent-rgb)/0.35)] bg-[var(--surface-elevated)] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--fg)]">{pdfProgress.label}</span>
                    <span className="font-mono font-semibold text-[var(--tool-accent)]">
                      {pdfProgress.percent}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.max(5, pdfProgress.percent)}%`,
                        backgroundColor: "var(--tool-accent)",
                      }}
                    />
                  </div>
                </div>
              )}

              {scannedWarning && (
                <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Este PDF parece ser <strong>escaneado (apenas imagem)</strong> e contém pouco ou
                    nenhum texto selecionável. Para manter o conteúdo visual no Word, experimente o
                    modo <strong>“Páginas como imagem (layout fiel)”</strong> ou exporte em PNG/JPG.
                  </span>
                </div>
              )}

              {pdfError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[var(--radius-md)] border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{pdfError}</span>
                </div>
              )}

              {pdfResults.length > 0 && (
                <ResultActions
                  results={pdfResults.map((r) => ({ name: r.name, blob: r.blob }))}
                  zipFilename={`${sanitizeFilename(stripExtension(pdfFile.name), "pdf")}-${target}.zip`}
                  onClear={resetPdfState}
                />
              )}

              {textPreview !== null && (
                <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)]">
                  <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5 text-xs">
                    <span className="font-semibold text-[var(--fg)]">
                      Prévia do conteúdo ({target.toUpperCase()})
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText()}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--fg)] hover:border-[var(--tool-accent)]"
                    >
                      {copiedText ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedText ? "Copiado!" : "Copiar texto"}</span>
                    </button>
                  </div>
                  <div className="p-3">
                    <textarea
                      readOnly
                      value={textPreview}
                      rows={12}
                      className="w-full resize-y rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs leading-relaxed text-[var(--fg)] outline-none"
                    />
                  </div>
                </div>
              )}

              {pdfResults.some((r) => r.previewUrl) && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {pdfResults.map((item) => (
                    <div
                      key={item.name}
                      className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-elevated)]"
                    >
                      {item.previewUrl && (
                        <div className="flex aspect-[3/4] items-center justify-center bg-[var(--bg-subtle)] p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.previewUrl}
                            alt={item.name}
                            className="max-h-full max-w-full rounded-xs object-contain shadow-xs"
                          />
                        </div>
                      )}
                      <div className="border-t border-[var(--border)] px-2.5 py-1.5">
                        <p className="truncate text-[11px] font-medium text-[var(--fg)]">
                          {item.name}
                        </p>
                        <p className="font-mono text-[10px] text-[var(--fg-subtle)]">
                          {formatBytes(item.blob.size)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ===================================================================== */
        /* TAB 2: MARKDOWN (.md) -> PDF                                          */
        /* ===================================================================== */
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5 lg:col-span-2">
                <label className="text-xs font-semibold text-[var(--fg-muted)]">Fonte</label>
                <select
                  value={mdFont}
                  onChange={(e) => {
                    setMdFont(e.target.value as MarkdownPdfFont);
                    setMdResult(null);
                  }}
                  className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)]"
                >
                  {MARKDOWN_FONT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--fg-muted)]">
                  Tamanho da fonte
                </label>
                <select
                  value={mdFontSize}
                  onChange={(e) => {
                    setMdFontSize(Number(e.target.value));
                    setMdResult(null);
                  }}
                  className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)]"
                >
                  {MARKDOWN_FONT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz} pt{sz === 11 ? " (Padrão)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--fg-muted)]">Espaçamento</label>
                <select
                  value={mdSpacing}
                  onChange={(e) => {
                    setMdSpacing(e.target.value as MarkdownPdfSpacing);
                    setMdResult(null);
                  }}
                  className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)]"
                >
                  <option value="compact">Compacto</option>
                  <option value="normal">Padrão</option>
                  <option value="relaxed">Amplo</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--fg-muted)]">Página</label>
                <select
                  value={mdPageSize}
                  onChange={(e) => {
                    setMdPageSize(e.target.value as MarkdownPdfPageSize);
                    setMdResult(null);
                  }}
                  className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)]"
                >
                  <option value="a4">A4 (210 × 297 mm)</option>
                  <option value="letter">Carta (Letter)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => uploadMdRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--fg)] hover:border-[var(--tool-accent)] hover:text-[var(--tool-accent)]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Carregar arquivo .md</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <label htmlFor="md-pdf-name" className="text-xs font-medium text-[var(--fg-muted)]">
                    Nome:
                  </label>
                  <input
                    id="md-pdf-name"
                    type="text"
                    value={mdFilename}
                    onChange={(e) => setMdFilename(e.target.value)}
                    className="h-9 w-40 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--tool-accent)]"
                  />
                  <span className="font-mono text-xs text-[var(--fg-subtle)]">.pdf</span>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--fg-muted)]">
                  <input
                    type="checkbox"
                    checked={mdShowPages}
                    onChange={(e) => {
                      setMdShowPages(e.target.checked);
                      setMdResult(null);
                    }}
                    className="h-3.5 w-3.5 accent-[var(--tool-accent)]"
                  />
                  <span>Numeração no rodapé</span>
                </label>
              </div>

              <button
                type="button"
                disabled={!markdown.trim() || isRenderingMd}
                onClick={() => void handleGenerateMdPdf()}
                style={{ backgroundColor: "var(--tool-accent)" }}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 text-xs font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-50"
              >
                {isRenderingMd ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileOutput className="h-4 w-4" />
                )}
                <span>{isRenderingMd ? "Gerando PDF..." : "Gerar PDF"}</span>
              </button>
            </div>
          </div>

          {mdError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{mdError}</span>
            </div>
          )}

          {mdResult && (
            <ResultActions
              results={[{ name: mdResult.name, blob: mdResult.blob }]}
              onClear={() => setMdResult(null)}
            />
          )}

          {/* View mode switcher for comfortable editing/reading */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--fg-muted)]">Visualização da área de trabalho</span>
            <div className="flex items-center gap-2">
              {(
                [
                  { id: "split", label: "Lado a lado" },
                  { id: "editor", label: "Só Editor" },
                  { id: "preview", label: "Só Prévia" },
                ] as { id: MdViewLayout; label: string }[]
              ).map((opt) => {
                const active = mdLayout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMdLayout(opt.id)}
                    style={
                      active
                        ? {
                            borderColor: "var(--tool-accent)",
                            backgroundColor: "rgb(var(--tool-accent-rgb) / 0.16)",
                            color: "var(--tool-accent)",
                          }
                        : undefined
                    }
                    className={`rounded-[var(--radius-md)] border px-3 py-1.5 transition ${
                      active
                        ? "font-semibold shadow-xs"
                        : "border-[var(--border)] bg-[var(--surface-elevated)] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Spacious Markdown Editor + Bulletproof Paper Preview */}
          <div
            className={`grid grid-cols-1 gap-4 ${
              mdLayout === "split" ? "lg:grid-cols-2" : ""
            }`}
          >
            {mdLayout !== "preview" && (
              <div className="flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)]">
                <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-[var(--fg)]">Markdown (.md)</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setMarkdown(SAMPLE_MARKDOWN);
                        setMdResult(null);
                      }}
                      className="text-[11px] text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                    >
                      Restaurar exemplo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMarkdown("");
                        setMdResult(null);
                      }}
                      className="text-[11px] text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                    >
                      Limpar texto
                    </button>
                  </div>
                </div>
                <textarea
                  value={markdown}
                  onChange={(e) => {
                    setMarkdown(e.target.value);
                    setMdResult(null);
                  }}
                  rows={22}
                  style={{ minHeight: "480px" }}
                  placeholder="Cole ou digite seu Markdown aqui, ou clique em 'Carregar arquivo .md'..."
                  className="w-full flex-1 resize-y bg-[var(--bg)] p-4 font-mono text-xs leading-relaxed text-[var(--fg)] outline-none"
                />
              </div>
            )}

            {mdLayout !== "editor" && (
              <div className="flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-elevated)]">
                <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-[var(--fg)]">Prévia do documento</span>
                  <span className="font-mono text-[10px] text-[var(--fg-subtle)]">
                    {mdPageSize.toUpperCase()} • {mdFontSize} pt • {selectedFontMeta.label.split(" ")[0]}
                  </span>
                </div>

                <div
                  style={{ minHeight: "480px", maxHeight: "620px" }}
                  className="flex-1 overflow-y-auto bg-[var(--bg-subtle)]/70 p-4 sm:p-5"
                >
                  {/* Explicit light paper styles so preview is ALWAYS crisp regardless of dark mode/wallpaper */}
                  <article
                    style={{
                      backgroundColor: "#ffffff",
                      color: "#18181b",
                      fontFamily: selectedFontMeta.bodyCss,
                      fontSize: `${Math.max(10, mdFontSize + 1)}px`,
                      lineHeight: previewLineHeight,
                      padding: mdSpacing === "compact" ? "24px 26px" : "32px 36px",
                      minHeight: "420px",
                      maxWidth: mdLayout === "preview" ? "760px" : "100%",
                      margin: "0 auto",
                      borderRadius: "4px",
                      boxShadow: "0 4px 18px rgba(0, 0, 0, 0.16)",
                      border: "1px solid rgba(0, 0, 0, 0.1)",
                      display: "flex",
                      flexDirection: "column",
                      gap: previewBlockGap,
                    }}
                  >
                    {parsedMdBlocks.length === 0 ? (
                      <p style={{ color: "#71717a", fontStyle: "italic" }}>
                        Comece a digitar Markdown ou carregue um arquivo .md para visualizar o PDF
                        aqui.
                      </p>
                    ) : (
                      parsedMdBlocks.map((block, idx) => {
                        if (block.type === "heading") {
                          const scale =
                            block.level === 1
                              ? 1.65
                              : block.level === 2
                                ? 1.35
                                : block.level === 3
                                  ? 1.15
                                  : 1.05;
                          const color =
                            block.level === 1
                              ? mdFont === "times" || mdFont === "executive"
                                ? "#1e3a5f"
                                : "#3730a3"
                              : "#18181b";
                          return (
                            <div
                              key={idx}
                              style={{
                                fontFamily: selectedFontMeta.headingCss,
                                fontSize: `${Math.round((mdFontSize + 1) * scale)}px`,
                                fontWeight: 700,
                                lineHeight: 1.25,
                                color,
                                paddingBottom: block.level <= 2 ? "4px" : "0",
                                borderBottom:
                                  block.level === 1
                                    ? `2px solid ${color}`
                                    : block.level === 2
                                      ? "1px solid #e4e4e7"
                                      : "none",
                                marginTop: idx === 0 ? "0" : "6px",
                              }}
                            >
                              <RenderInlineSpans spans={block.spans} />
                            </div>
                          );
                        }
                        if (block.type === "paragraph") {
                          return (
                            <p key={idx} style={{ margin: 0, color: "#18181b" }}>
                              <RenderInlineSpans spans={block.spans} />
                            </p>
                          );
                        }
                        if (block.type === "blockquote") {
                          return (
                            <blockquote
                              key={idx}
                              style={{
                                margin: 0,
                                borderLeft: "3px solid #4f46e5",
                                backgroundColor: "#f5f5ff",
                                padding: "8px 12px",
                                fontStyle: "italic",
                                color: "#52525b",
                              }}
                            >
                              <RenderInlineSpans spans={block.spans} />
                            </blockquote>
                          );
                        }
                        if (block.type === "list") {
                          const Tag = block.ordered ? "ol" : "ul";
                          return (
                            <Tag
                              key={idx}
                              style={{
                                margin: 0,
                                paddingLeft: "22px",
                                listStyleType: block.ordered ? "decimal" : "disc",
                                color: "#18181b",
                                display: "flex",
                                flexDirection: "column",
                                gap: "4px",
                              }}
                            >
                              {block.items.map((itemSpans, i) => (
                                <li key={i}>
                                  <RenderInlineSpans spans={itemSpans} />
                                </li>
                              ))}
                            </Tag>
                          );
                        }
                        if (block.type === "code") {
                          return (
                            <pre
                              key={idx}
                              style={{
                                margin: 0,
                                overflowX: "auto",
                                borderRadius: "6px",
                                backgroundColor: "#f4f4f5",
                                border: "1px solid #e4e4e7",
                                padding: "10px 12px",
                                fontFamily:
                                  "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
                                fontSize: `${Math.max(10, mdFontSize - 1)}px`,
                                lineHeight: 1.45,
                                color: "#18181b",
                              }}
                            >
                              <code>{block.content}</code>
                            </pre>
                          );
                        }
                        if (block.type === "table") {
                          return (
                            <div key={idx} style={{ overflowX: "auto" }}>
                              <table
                                style={{
                                  width: "100%",
                                  borderCollapse: "collapse",
                                  textAlign: "left",
                                  fontSize: `${Math.max(10, mdFontSize - 1)}px`,
                                  color: "#18181b",
                                }}
                              >
                                <thead>
                                  <tr style={{ backgroundColor: "#f4f4f5" }}>
                                    {block.headers.map((h, ci) => (
                                      <th
                                        key={ci}
                                        style={{
                                          border: "1px solid #d4d4d8",
                                          padding: "6px 8px",
                                          fontWeight: 600,
                                          color: "#18181b",
                                        }}
                                      >
                                        {h}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {block.rows.map((row, ri) => (
                                    <tr key={ri}>
                                      {block.headers.map((_, ci) => (
                                        <td
                                          key={ci}
                                          style={{
                                            border: "1px solid #d4d4d8",
                                            padding: "5px 8px",
                                            color: "#27272a",
                                          }}
                                        >
                                          {row[ci] || ""}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          );
                        }
                        return (
                          <hr
                            key={idx}
                            style={{
                              border: "none",
                              borderTop: "1px solid #d4d4d8",
                              margin: "6px 0",
                            }}
                          />
                        );
                      })
                    )}
                  </article>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </ToolShell>
  );
}
