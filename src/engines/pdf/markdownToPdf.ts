export type MarkdownPdfFont =
  | "helvetica"
  | "times"
  | "courier"
  | "editorial"
  | "executive";

export type MarkdownPdfSpacing = "compact" | "normal" | "relaxed";
export type MarkdownPdfPageSize = "a4" | "letter";

export interface MarkdownToPdfOptions {
  pageSize: MarkdownPdfPageSize;
  font: MarkdownPdfFont;
  spacing: MarkdownPdfSpacing;
  baseFontSize: number; // 8 | 9 | 10 | 11 | 12 | 14 | 16 | 18
  showPageNumbers: boolean;
}

export const MARKDOWN_FONT_OPTIONS: {
  id: MarkdownPdfFont;
  label: string;
  bodyCss: string;
  headingCss: string;
}[] = [
  {
    id: "helvetica",
    label: "Helvetica (Sans-serif moderna)",
    bodyCss: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif",
    headingCss: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif",
  },
  {
    id: "times",
    label: "Times New Roman (Serif clássica)",
    bodyCss: "'Times New Roman', Georgia, Cambria, Times, serif",
    headingCss: "'Times New Roman', Georgia, Cambria, Times, serif",
  },
  {
    id: "courier",
    label: "Courier (Monospace técnica)",
    bodyCss: "'Courier New', Courier, ui-monospace, monospace",
    headingCss: "'Courier New', Courier, ui-monospace, monospace",
  },
  {
    id: "editorial",
    label: "Editorial (Títulos Sans + Corpo Serif)",
    bodyCss: "'Times New Roman', Georgia, Cambria, Times, serif",
    headingCss: "ui-sans-serif, system-ui, -apple-system, Helvetica, Arial, sans-serif",
  },
  {
    id: "executive",
    label: "Executivo (Títulos Serif + Corpo Sans)",
    bodyCss: "ui-sans-serif, system-ui, -apple-system, Helvetica, Arial, sans-serif",
    headingCss: "'Times New Roman', Georgia, Cambria, Times, serif",
  },
];

export const MARKDOWN_FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18] as const;

export type InlineSpan =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "bold-italic"; text: string }
  | { type: "code"; text: string }
  | { type: "link"; text: string; url: string };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; spans: InlineSpan[] }
  | { type: "paragraph"; spans: InlineSpan[] }
  | { type: "blockquote"; spans: InlineSpan[] }
  | { type: "code"; lang: string; content: string }
  | { type: "list"; ordered: boolean; items: InlineSpan[][] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "hr" };

export function parseInlineMarkdown(input: string): InlineSpan[] {
  const spans: InlineSpan[] = [];
  const regex =
    /(`[^`]+`|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|\[([^\]]+)\]\(([^)]+)\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ type: "text", text: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith("`")) {
      spans.push({ type: "code", text: token.slice(1, -1) });
    } else if (token.startsWith("***")) {
      spans.push({ type: "bold-italic", text: token.slice(3, -3) });
    } else if (token.startsWith("**") || token.startsWith("__")) {
      spans.push({ type: "bold", text: token.slice(2, -2) });
    } else if (token.startsWith("*") || token.startsWith("_")) {
      spans.push({ type: "italic", text: token.slice(1, -1) });
    } else if (token.startsWith("[") && match[2] !== undefined && match[3] !== undefined) {
      spans.push({ type: "link", text: match[2], url: match[3] });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < input.length) {
    spans.push({ type: "text", text: input.slice(lastIndex) });
  }

  return spans.length > 0 ? spans : [{ type: "text", text: input }];
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

export function parseMarkdownDocument(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: "code", lang, content: codeLines.join("\n") });
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      blocks.push({ type: "heading", level, spans: parseInlineMarkdown(headingMatch[2].trim()) });
      i++;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", spans: parseInlineMarkdown(quoteLines.join(" ")) });
      continue;
    }

    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: InlineSpan[][] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(parseInlineMarkdown(lines[i].trim().replace(/^[-*+]\s+/, "")));
        i++;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: InlineSpan[][] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(parseInlineMarkdown(lines[i].trim().replace(/^\d+[.)]\s+/, "")));
        i++;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith("```") ||
        next.startsWith("#") ||
        next.startsWith(">") ||
        /^[-*+]\s+/.test(next) ||
        /^\d+[.)]\s+/.test(next) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i++;
    }
    blocks.push({ type: "paragraph", spans: parseInlineMarkdown(paraLines.join(" ")) });
  }

  return blocks;
}

function sanitizeWinAnsi(input: string): string {
  const replacements: Record<string, string> = {
    "\u2192": "->",
    "\u2190": "<-",
    "\u2194": "<->",
    "\u2014": "-",
    "\u2013": "-",
    "\u2018": "'",
    "\u2019": "'",
    "\u201C": '"',
    "\u201D": '"',
    "\u2026": "...",
    "\u2022": "*",
    "\u00A0": " ",
    "\u2705": "[OK]",
    "\u274C": "[X]",
  };

  let out = "";
  for (const ch of input.normalize("NFC")) {
    if (replacements[ch] !== undefined) {
      out += replacements[ch];
      continue;
    }
    const code = ch.codePointAt(0) || 32;
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) {
      out += ch;
    } else if (ch === "\t") {
      out += "  ";
    }
  }
  return out;
}

export async function renderMarkdownToPdf(
  markdown: string,
  options: MarkdownToPdfOptions
): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator("LokalKit");
  pdfDoc.setProducer("LokalKit Markdown to PDF");

  const bodyUseSerif = options.font === "times" || options.font === "editorial";
  const bodyUseMono = options.font === "courier";
  const headingUseSerif = options.font === "times" || options.font === "executive";
  const headingUseMono = options.font === "courier";

  const fontRegular = await pdfDoc.embedFont(
    bodyUseMono
      ? StandardFonts.Courier
      : bodyUseSerif
        ? StandardFonts.TimesRoman
        : StandardFonts.Helvetica
  );
  const fontBold = await pdfDoc.embedFont(
    bodyUseMono
      ? StandardFonts.CourierBold
      : bodyUseSerif
        ? StandardFonts.TimesRomanBold
        : StandardFonts.HelveticaBold
  );
  const fontItalic = await pdfDoc.embedFont(
    bodyUseMono
      ? StandardFonts.CourierOblique
      : bodyUseSerif
        ? StandardFonts.TimesRomanItalic
        : StandardFonts.HelveticaOblique
  );
  const fontBoldItalic = await pdfDoc.embedFont(
    bodyUseMono
      ? StandardFonts.CourierBoldOblique
      : bodyUseSerif
        ? StandardFonts.TimesRomanBoldItalic
        : StandardFonts.HelveticaBoldOblique
  );
  const headingFontBold = await pdfDoc.embedFont(
    headingUseMono
      ? StandardFonts.CourierBold
      : headingUseSerif
        ? StandardFonts.TimesRomanBold
        : StandardFonts.HelveticaBold
  );
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const [pageW, pageH] = options.pageSize === "letter" ? [612, 792] : [595.28, 841.89];
  const isCompact = options.spacing === "compact";
  const isRelaxed = options.spacing === "relaxed";

  const marginX = isCompact ? 42 : isRelaxed ? 64 : 54;
  const marginTop = isCompact ? 46 : isRelaxed ? 64 : 56;
  const marginBottom = isCompact ? 46 : isRelaxed ? 60 : 54;
  const contentWidth = pageW - marginX * 2;
  const baseSize = options.baseFontSize;
  const lineHeightFactor = isCompact ? 1.35 : isRelaxed ? 1.65 : 1.5;

  const textColor = rgb(0.11, 0.11, 0.14);
  const mutedColor = rgb(0.38, 0.39, 0.44);
  const accentColor =
    options.font === "times" || options.font === "executive"
      ? rgb(0.15, 0.22, 0.42)
      : rgb(0.24, 0.24, 0.72);
  const borderColor = rgb(0.84, 0.85, 0.88);
  const codeBg = rgb(0.95, 0.96, 0.97);
  const quoteBg = rgb(0.96, 0.96, 0.99);

  const pages: ReturnType<typeof pdfDoc.addPage>[] = [];
  let page = pdfDoc.addPage([pageW, pageH]);
  pages.push(page);
  let cursorY = pageH - marginTop;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < marginBottom) {
      page = pdfDoc.addPage([pageW, pageH]);
      pages.push(page);
      cursorY = pageH - marginTop;
    }
  };

  interface StyledWord {
    text: string;
    font: typeof fontRegular;
    size: number;
    color: ReturnType<typeof rgb>;
    isCode?: boolean;
    isLink?: boolean;
  }

  const drawRichSpans = (
    spans: InlineSpan[],
    opts: {
      x: number;
      maxWidth: number;
      size: number;
      isHeading?: boolean;
      defaultBold?: boolean;
      defaultItalic?: boolean;
      defaultColor?: ReturnType<typeof rgb>;
    }
  ) => {
    const words: StyledWord[] = [];
    const baseColor = opts.defaultColor || textColor;

    for (const span of spans) {
      const clean = sanitizeWinAnsi(span.text);
      if (!clean) continue;

      let font = opts.isHeading ? headingFontBold : fontRegular;
      let color = baseColor;
      let size = opts.size;
      let isCode = false;
      let isLink = false;

      if (span.type === "code") {
        font = fontMono;
        size = Math.max(7.5, opts.size - 1);
        color = rgb(0.72, 0.12, 0.3);
        isCode = true;
      } else if (opts.isHeading) {
        font = headingFontBold;
      } else if (span.type === "bold-italic" || (opts.defaultBold && span.type === "italic")) {
        font = fontBoldItalic;
      } else if (span.type === "bold" || opts.defaultBold) {
        font = fontBold;
      } else if (span.type === "italic" || opts.defaultItalic) {
        font = fontItalic;
      } else if (span.type === "link") {
        font = fontRegular;
        color = accentColor;
        isLink = true;
      }

      const tokens = clean.split(/(\s+)/).filter((t) => t.length > 0);
      for (const tok of tokens) {
        words.push({ text: tok, font, size, color, isCode, isLink });
      }
    }

    const lines: StyledWord[][] = [];
    let currentLine: StyledWord[] = [];
    let currentWidth = 0;

    for (const w of words) {
      const isSpace = /^\s+$/.test(w.text);
      if (isSpace && currentLine.length === 0) continue;
      const wWidth = w.font.widthOfTextAtSize(w.text, w.size) + (w.isCode ? 4 : 0);

      if (currentLine.length > 0 && currentWidth + wWidth > opts.maxWidth && !isSpace) {
        lines.push(currentLine);
        currentLine = [w];
        currentWidth = wWidth;
      } else {
        currentLine.push(w);
        currentWidth += wWidth;
      }
    }
    if (currentLine.length > 0) lines.push(currentLine);

    const lineStep = opts.size * lineHeightFactor;

    for (const lineWords of lines) {
      ensureSpace(lineStep);
      let drawX = opts.x;
      const baselineY = cursorY - opts.size;

      for (const w of lineWords) {
        const textW = w.font.widthOfTextAtSize(w.text, w.size);
        if (w.isCode && w.text.trim()) {
          page.drawRectangle({
            x: drawX - 1.5,
            y: baselineY - 2,
            width: textW + 3,
            height: w.size + 4,
            color: codeBg,
          });
        }
        page.drawText(w.text, {
          x: drawX,
          y: baselineY,
          size: w.size,
          font: w.font,
          color: w.color,
        });
        if (w.isLink && w.text.trim()) {
          page.drawLine({
            start: { x: drawX, y: baselineY - 1.5 },
            end: { x: drawX + textW, y: baselineY - 1.5 },
            thickness: 0.6,
            color: accentColor,
          });
        }
        drawX += textW + (w.isCode ? 3 : 0);
      }
      cursorY -= lineStep;
    }
  };

  const blocks = parseMarkdownDocument(markdown);

  for (const block of blocks) {
    if (block.type === "heading") {
      const sizeMap = {
        1: Math.round(baseSize * 1.7),
        2: Math.round(baseSize * 1.38),
        3: Math.round(baseSize * 1.18),
        4: Math.round(baseSize * 1.06),
      };
      const hSize = sizeMap[block.level];
      const topGap = block.level === 1 ? 14 : block.level === 2 ? 12 : 8;
      if (cursorY < pageH - marginTop - 4) cursorY -= topGap;
      ensureSpace(hSize * 1.8);

      drawRichSpans(block.spans, {
        x: marginX,
        maxWidth: contentWidth,
        size: hSize,
        isHeading: true,
        defaultBold: true,
        defaultColor: block.level === 1 ? accentColor : textColor,
      });

      if (block.level <= 2) {
        page.drawLine({
          start: { x: marginX, y: cursorY + 2 },
          end: { x: marginX + contentWidth, y: cursorY + 2 },
          thickness: block.level === 1 ? 1.2 : 0.6,
          color: block.level === 1 ? accentColor : borderColor,
        });
        cursorY -= 6;
      } else {
        cursorY -= 3;
      }
    } else if (block.type === "paragraph") {
      drawRichSpans(block.spans, {
        x: marginX,
        maxWidth: contentWidth,
        size: baseSize,
      });
      cursorY -= isCompact ? 6 : isRelaxed ? 12 : 9;
    } else if (block.type === "blockquote") {
      const startY = cursorY;
      const quoteIndent = 14;
      ensureSpace(baseSize * 2);

      const prevPage = page;
      cursorY -= 4;
      drawRichSpans(block.spans, {
        x: marginX + quoteIndent,
        maxWidth: contentWidth - quoteIndent - 8,
        size: baseSize,
        defaultItalic: true,
        defaultColor: mutedColor,
      });
      cursorY -= 4;

      if (page === prevPage) {
        const boxH = Math.max(16, startY - cursorY);
        page.drawRectangle({
          x: marginX,
          y: cursorY,
          width: 3,
          height: boxH,
          color: accentColor,
        });
        page.drawRectangle({
          x: marginX + 3,
          y: cursorY,
          width: contentWidth - 3,
          height: boxH,
          color: quoteBg,
          opacity: 0.35,
        });
      }
      cursorY -= 8;
    } else if (block.type === "list") {
      const indent = 18;
      for (let idx = 0; idx < block.items.length; idx++) {
        ensureSpace(baseSize * lineHeightFactor);
        const marker = block.ordered ? `${idx + 1}.` : "*";
        page.drawText(marker, {
          x: marginX + 4,
          y: cursorY - baseSize,
          size: baseSize,
          font: fontBold,
          color: accentColor,
        });
        drawRichSpans(block.items[idx], {
          x: marginX + indent,
          maxWidth: contentWidth - indent,
          size: baseSize,
        });
        cursorY -= 3;
      }
      cursorY -= 6;
    } else if (block.type === "code") {
      const codeSize = Math.max(7.5, baseSize - 1.5);
      const codeLineStep = codeSize * 1.45;
      const rawLines = sanitizeWinAnsi(block.content).split("\n");
      const wrapped: string[] = [];
      const maxChars = Math.max(
        28,
        Math.floor((contentWidth - 20) / fontMono.widthOfTextAtSize("M", codeSize))
      );

      for (const rl of rawLines) {
        if (rl.length <= maxChars) {
          wrapped.push(rl);
        } else {
          for (let pos = 0; pos < rl.length; pos += maxChars) {
            wrapped.push(rl.slice(pos, pos + maxChars));
          }
        }
      }

      const padding = 10;
      const blockHeight = wrapped.length * codeLineStep + padding * 2;
      if (blockHeight < pageH - marginTop - marginBottom) {
        ensureSpace(blockHeight);
      }

      const startY = cursorY;
      cursorY -= padding;
      for (const cl of wrapped) {
        ensureSpace(codeLineStep + padding);
        if (cursorY === pageH - marginTop) {
          cursorY -= padding;
        }
        page.drawRectangle({
          x: marginX,
          y: cursorY - codeLineStep + 2,
          width: contentWidth,
          height: codeLineStep + 1,
          color: codeBg,
        });
        page.drawText(cl, {
          x: marginX + 10,
          y: cursorY - codeSize,
          size: codeSize,
          font: fontMono,
          color: textColor,
        });
        cursorY -= codeLineStep;
      }
      if (startY - cursorY > 0) {
        page.drawLine({
          start: { x: marginX, y: cursorY - 2 },
          end: { x: marginX + contentWidth, y: cursorY - 2 },
          thickness: 0.5,
          color: borderColor,
        });
      }
      cursorY -= 10;
    } else if (block.type === "table") {
      const colCount = Math.max(1, block.headers.length);
      const colW = contentWidth / colCount;
      const cellSize = Math.max(7.5, baseSize - 1);
      const rowH = cellSize * 2.1;

      const drawRow = (cells: string[], isHeader: boolean) => {
        ensureSpace(rowH + 4);
        const rowBottom = cursorY - rowH;
        page.drawRectangle({
          x: marginX,
          y: rowBottom,
          width: contentWidth,
          height: rowH,
          color: isHeader ? codeBg : rgb(1, 1, 1),
          borderColor,
          borderWidth: 0.6,
        });

        for (let c = 0; c < colCount; c++) {
          const val = sanitizeWinAnsi(cells[c] || "");
          const font = isHeader ? fontBold : fontRegular;
          const maxCellW = colW - 10;
          let display = val;
          while (display.length > 3 && font.widthOfTextAtSize(display, cellSize) > maxCellW) {
            display = `${display.slice(0, -4)}...`;
          }
          page.drawText(display, {
            x: marginX + c * colW + 5,
            y: rowBottom + (rowH - cellSize) / 2 + 1,
            size: cellSize,
            font,
            color: textColor,
          });
        }
        cursorY -= rowH;
      };

      drawRow(block.headers, true);
      for (const r of block.rows) {
        drawRow(r, false);
      }
      cursorY -= 10;
    } else if (block.type === "hr") {
      ensureSpace(16);
      cursorY -= 6;
      page.drawLine({
        start: { x: marginX, y: cursorY },
        end: { x: marginX + contentWidth, y: cursorY },
        thickness: 0.8,
        color: borderColor,
      });
      cursorY -= 12;
    }
  }

  if (options.showPageNumbers) {
    pages.forEach((p, idx) => {
      const label = `Pagina ${idx + 1} de ${pages.length}`;
      const size = 9;
      const width = fontRegular.widthOfTextAtSize(label, size);
      p.drawText(label, {
        x: (pageW - width) / 2,
        y: 26,
        size,
        font: fontRegular,
        color: mutedColor,
      });
    });
  }

  const bytes = await pdfDoc.save();
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}
