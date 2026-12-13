import { parsePageRangeExpression } from "@/engines/pdf/organizePdf";
import { sanitizeFilename, stripExtension } from "@/lib/format";

export type PdfConvertTarget = "docx" | "png" | "jpeg" | "webp" | "txt" | "md" | "html";
export type DocxConvertMode = "editable" | "pages-as-images";
export type TextAlign = "left" | "center" | "right";

export interface StyledSegment {
  text: string;
  bold: boolean;
  italic: boolean;
}

export interface TableCellData {
  lines: StyledSegment[][];
  text: string;
  align: TextAlign;
}

export type ExtractedBlock =
  | {
      kind: "h1" | "h2" | "h3" | "list" | "paragraph";
      topY: number;
      text: string;
      segments: StyledSegment[];
      align: TextAlign;
      fontSize: number;
    }
  | {
      kind: "table";
      topY: number;
      colWidthPercents: number[];
      rows: TableCellData[][];
    };

export interface ExtractedPage {
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  blocks: ExtractedBlock[];
  rawText: string;
}

export interface PdfConvertProgress {
  label: string;
  percent: number;
}

export interface PdfImageOutput {
  pageNumber: number;
  name: string;
  blob: Blob;
}

interface PositionedToken {
  x: number;
  right: number;
  y: number;
  fontSize: number;
  str: string;
  bold: boolean;
  italic: boolean;
}

interface VectorSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface RawLine {
  y: number;
  leftX: number;
  rightX: number;
  avgFontSize: number;
  text: string;
  segments: StyledSegment[];
  tokens: PositionedToken[];
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function sanitizeXmlText(input: string): string {
  return input
    .normalize("NFC")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

function resolvePageNumbers(totalPages: number, pageRangeExpr?: string): number[] {
  if (!pageRangeExpr || !pageRangeExpr.trim()) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const parsed = parsePageRangeExpression(pageRangeExpr, totalPages);
  return parsed.length > 0 ? parsed : Array.from({ length: totalPages }, (_, i) => i + 1);
}

async function loadPdfDocument(file: File) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/workers/pdf.worker.min.mjs";
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;
  return { pdfDoc, loadingTask, OPS: pdfjs.OPS };
}

function mergeSegments(segments: StyledSegment[]): StyledSegment[] {
  const merged: StyledSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.bold === seg.bold && prev.italic === seg.italic) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}

function joinTokensToSegments(tokens: PositionedToken[]): StyledSegment[] {
  const sorted = [...tokens].sort((a, b) => a.x - b.x);
  const segments: StyledSegment[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    if (i > 0) {
      const prev = sorted[i - 1];
      const gap = cur.x - prev.right;
      const spaceThreshold = Math.max(1.2, cur.fontSize * 0.16);
      if (gap > spaceThreshold && !prev.str.endsWith(" ") && !cur.str.startsWith(" ")) {
        segments.push({ text: " ", bold: false, italic: false });
      }
    }
    segments.push({ text: cur.str, bold: cur.bold, italic: cur.italic });
  }

  return mergeSegments(segments);
}

function segmentsToPlainText(segments: StyledSegment[]): string {
  return segments
    .map((s) => s.text)
    .join("")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function groupTokensIntoVisualLines(tokens: PositionedToken[]): RawLine[] {
  const sorted = [...tokens]
    .filter((t) => t.str.trim().length > 0)
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const lineGroups: PositionedToken[][] = [];
  for (const tok of sorted) {
    const tolerance = Math.max(2.5, tok.fontSize * 0.42);
    const match = lineGroups.find((g) => Math.abs(g[0].y - tok.y) <= tolerance);
    if (match) {
      match.push(tok);
    } else {
      lineGroups.push([tok]);
    }
  }

  return lineGroups
    .map((group) => {
      group.sort((a, b) => a.x - b.x);
      const segments = joinTokensToSegments(group);
      const text = segmentsToPlainText(segments);
      const avgFontSize =
        group.reduce((acc, g) => acc + g.fontSize, 0) / Math.max(1, group.length);
      const leftX = Math.min(...group.map((g) => g.x));
      const rightX = Math.max(...group.map((g) => g.right));
      return {
        y: group[0].y,
        leftX,
        rightX,
        avgFontSize,
        text,
        segments,
        tokens: group,
      };
    })
    .filter((l) => l.text.length > 0)
    .sort((a, b) => b.y - a.y);
}

/* ============================================================================
 * Vector Rule Extractor (for accurate bordered PDF table reconstruction)
 * ============================================================================ */

type Mat6 = [number, number, number, number, number, number];

function mulMat(m1: Mat6, m2: Mat6): Mat6 {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMat(m: Mat6, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

async function extractVectorRules(
  page: { getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[] }> },
  OPS: Record<string, number>
): Promise<{ hLines: VectorSegment[]; vLines: VectorSegment[] }> {
  const hLines: VectorSegment[] = [];
  const vLines: VectorSegment[] = [];

  try {
    const opList = await page.getOperatorList();
    let ctm: Mat6 = [1, 0, 0, 1, 0, 0];
    const stack: Mat6[] = [];

    const pushSeg = (ax: number, ay: number, bx: number, by: number) => {
      const [x1, y1] = applyMat(ctm, ax, ay);
      const [x2, y2] = applyMat(ctm, bx, by);
      const dx = Math.abs(x2 - x1);
      const dy = Math.abs(y2 - y1);
      if (dy <= 2.2 && dx >= 30) {
        hLines.push({
          x1: Math.min(x1, x2),
          y1: (y1 + y2) / 2,
          x2: Math.max(x1, x2),
          y2: (y1 + y2) / 2,
        });
      } else if (dx <= 2.2 && dy >= 10) {
        vLines.push({
          x1: (x1 + x2) / 2,
          y1: Math.min(y1, y2),
          x2: (x1 + x2) / 2,
          y2: Math.max(y1, y2),
        });
      }
    };

    const pushRect = (x: number, y: number, w: number, h: number) => {
      const [p1x, p1y] = applyMat(ctm, x, y);
      const [p2x, p2y] = applyMat(ctm, x + w, y + h);
      const minX = Math.min(p1x, p2x);
      const maxX = Math.max(p1x, p2x);
      const minY = Math.min(p1y, p2y);
      const maxY = Math.max(p1y, p2y);
      const rw = maxX - minX;
      const rh = maxY - minY;

      if (rh <= 3.5 && rw >= 30) {
        // Thin horizontal bar/border
        const midY = (minY + maxY) / 2;
        hLines.push({ x1: minX, y1: midY, x2: maxX, y2: midY });
      } else if (rw <= 3.5 && rh >= 10) {
        // Thin vertical bar/border
        const midX = (minX + maxX) / 2;
        vLines.push({ x1: midX, y1: minY, x2: midX, y2: maxY });
      } else if (rw >= 20 && rh >= 10) {
        // Cell or box rectangle contributes all 4 borders
        hLines.push({ x1: minX, y1: minY, x2: maxX, y2: minY });
        hLines.push({ x1: minX, y1: maxY, x2: maxX, y2: maxY });
        vLines.push({ x1: minX, y1: minY, x2: minX, y2: maxY });
        vLines.push({ x1: maxX, y1: minY, x2: maxX, y2: maxY });
      }
    };

    const parsePathSubOps = (opsArr: ArrayLike<number>, coordsArr: ArrayLike<number>) => {
      let cx = 0;
      let cy = 0;
      let ci = 0;
      for (let j = 0; j < opsArr.length; j++) {
        const subOp = opsArr[j];
        if (subOp === OPS.moveTo) {
          cx = coordsArr[ci++];
          cy = coordsArr[ci++];
        } else if (subOp === OPS.lineTo) {
          const nx = coordsArr[ci++];
          const ny = coordsArr[ci++];
          pushSeg(cx, cy, nx, ny);
          cx = nx;
          cy = ny;
        } else if (subOp === OPS.rectangle) {
          const rx = coordsArr[ci++];
          const ry = coordsArr[ci++];
          const rw = coordsArr[ci++];
          const rh = coordsArr[ci++];
          pushRect(rx, ry, rw, rh);
        } else if (subOp === OPS.curveTo) {
          ci += 4;
          cx = coordsArr[ci++];
          cy = coordsArr[ci++];
        } else if (subOp === OPS.curveTo2 || subOp === OPS.curveTo3) {
          ci += 2;
          cx = coordsArr[ci++];
          cy = coordsArr[ci++];
        }
      }
    };

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i] as unknown[];

      if (fn === OPS.save) {
        stack.push([...ctm]);
      } else if (fn === OPS.restore) {
        const prev = stack.pop();
        if (prev) ctm = prev;
      } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
        ctm = mulMat(ctm, args as Mat6);
      } else if (fn === OPS.rectangle && Array.isArray(args) && args.length >= 4) {
        pushRect(Number(args[0]), Number(args[1]), Number(args[2]), Number(args[3]));
      } else if (fn === OPS.constructPath && Array.isArray(args) && args.length >= 2) {
        // pdfjs v4/v5 style: args = [opsArray, coordsArray, minMax]
        if (Array.isArray(args[0]) && args[1] && typeof (args[1] as ArrayLike<number>).length === "number") {
          parsePathSubOps(args[0] as number[], args[1] as ArrayLike<number>);
        } else if (
          typeof args[0] === "number" &&
          Array.isArray(args[1]) &&
          args[1][0] &&
          typeof (args[1][0] as ArrayLike<number>).length === "number"
        ) {
          // pdfjs v6 compact DrawOPS Float32Array buffer:
          // 0=moveTo(x,y), 1=lineTo(x,y), 2=curveTo(6), 3=quadraticCurveTo(4), 4=closePath()
          const buf = args[1][0] as ArrayLike<number>;
          let k = 0;
          let cx = 0;
          let cy = 0;
          let sx = 0;
          let sy = 0;
          while (k < buf.length) {
            const subOp = buf[k++];
            if (subOp === 0 && k + 1 < buf.length) {
              cx = buf[k++];
              cy = buf[k++];
              sx = cx;
              sy = cy;
            } else if (subOp === 1 && k + 1 < buf.length) {
              const nx = buf[k++];
              const ny = buf[k++];
              pushSeg(cx, cy, nx, ny);
              cx = nx;
              cy = ny;
            } else if (subOp === 2 && k + 5 < buf.length) {
              k += 4;
              cx = buf[k++];
              cy = buf[k++];
            } else if (subOp === 3 && k + 3 < buf.length) {
              k += 2;
              cx = buf[k++];
              cy = buf[k++];
            } else if (subOp === 4) {
              if (cx !== sx || cy !== sy) {
                pushSeg(cx, cy, sx, sy);
                cx = sx;
                cy = sy;
              }
            } else {
              break;
            }
          }
        }
      }
    }
  } catch {
    // Gracefully fallback to borderless table detection if operator list fails
  }

  return { hLines, vLines };
}

function clusterValues(values: number[], tolerance: number): number[] {
  if (values.length === 0) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const clusters: number[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = clusters[clusters.length - 1];
    if (cur - last[last.length - 1] <= tolerance) {
      last.push(cur);
    } else {
      clusters.push([cur]);
    }
  }
  return clusters.map((c) => c.reduce((a, b) => a + b, 0) / c.length);
}

interface TableRegion {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  rowBoundariesDesc: number[]; // Y from top to bottom
  colBoundariesAsc: number[]; // X from left to right (may be empty if no vertical lines)
}

/**
 * Merges collinear horizontal rules on the same Y line and identifies rectangular grid regions.
 */
function detectBorderedTableRegions(
  hLines: VectorSegment[],
  vLines: VectorSegment[],
  pageWidth: number
): TableRegion[] {
  if (hLines.length < 3) return [];

  // Cluster horizontal segments by Y and merge overlapping X spans
  const ySorted = [...hLines].sort((a, b) => b.y1 - a.y1);
  interface MergedHLine {
    y: number;
    x1: number;
    x2: number;
  }
  const mergedH: MergedHLine[] = [];

  for (const seg of ySorted) {
    const existing = mergedH.find(
      (m) => Math.abs(m.y - seg.y1) <= 3.5 && seg.x1 <= m.x2 + 45 && seg.x2 >= m.x1 - 45
    );
    if (existing) {
      existing.x1 = Math.min(existing.x1, seg.x1);
      existing.x2 = Math.max(existing.x2, seg.x2);
    } else {
      mergedH.push({ y: seg.y1, x1: seg.x1, x2: seg.x2 });
    }
  }

  // Second pass: merge collinear horizontal segments on the exact same Y (cell-by-cell borders)
  const coalescedH: MergedHLine[] = [];
  for (const seg of mergedH.sort((a, b) => b.y - a.y || a.x1 - b.x1)) {
    const sameRow = coalescedH.find((m) => Math.abs(m.y - seg.y) <= 3.5);
    if (sameRow && seg.x1 <= sameRow.x2 + 65 && seg.x2 >= sameRow.x1 - 65) {
      sameRow.x1 = Math.min(sameRow.x1, seg.x1);
      sameRow.x2 = Math.max(sameRow.x2, seg.x2);
    } else {
      coalescedH.push({ ...seg });
    }
  }

  // Keep substantial horizontal rules (likely table row dividers, at least 35% of page width)
  const wideRules = coalescedH
    .filter((m) => m.x2 - m.x1 >= pageWidth * 0.35)
    .sort((a, b) => b.y - a.y);

  if (wideRules.length < 3) return [];

  // Group wide rules that share the same horizontal span into candidate table regions
  const regions: TableRegion[] = [];
  let group: MergedHLine[] = [wideRules[0]];

  const flushGroup = () => {
    if (group.length < 3) return;
    const minX = Math.min(...group.map((g) => g.x1));
    const maxX = Math.max(...group.map((g) => g.x2));
    const maxY = Math.max(...group.map((g) => g.y));
    const minY = Math.min(...group.map((g) => g.y));
    const rowBoundariesDesc = clusterValues(
      group.map((g) => g.y),
      4
    ).sort((a, b) => b - a);

    if (rowBoundariesDesc.length < 3) return;

    // Collect vertical dividers intersecting this region (cluster within 10pt to avoid double-border phantom cols)
    const relevantV = vLines.filter(
      (v) =>
        v.x1 >= minX - 8 &&
        v.x1 <= maxX + 8 &&
        v.y2 >= minY - 12 &&
        v.y1 <= maxY + 40 &&
        v.y2 - v.y1 >= 12
    );
    const colXs = clusterValues(
      relevantV.map((v) => v.x1),
      10
    );
    const colBoundariesAsc = colXs.length >= 3 ? colXs : [];

    regions.push({
      minX,
      maxX,
      minY,
      maxY,
      rowBoundariesDesc,
      colBoundariesAsc,
    });
  };

  for (let i = 1; i < wideRules.length; i++) {
    const prev = group[group.length - 1];
    const cur = wideRules[i];
    const sameSpan = Math.abs(cur.x1 - prev.x1) <= 35 && Math.abs(cur.x2 - prev.x2) <= 35;
    const closeVertically = prev.y - cur.y <= 220;
    if (sameSpan && closeVertically) {
      group.push(cur);
    } else {
      flushGroup();
      group = [cur];
    }
  }
  flushGroup();

  return regions;
}

/**
 * Discovers column X boundaries from token gaps inside a table when vertical vector lines are missing.
 */
function inferColumnsFromTokens(
  tokens: PositionedToken[],
  minX: number,
  maxX: number
): number[] {
  if (tokens.length === 0) return [minX, maxX];

  // Look at top row (header) first: headers almost always cleanly mark column starts
  const lines = groupTokensIntoVisualLines(tokens);
  const firstLine = lines[0];
  if (firstLine) {
    const chunks = splitLineIntoHorizontalChunks(firstLine.tokens, Math.max(10, firstLine.avgFontSize * 1.1));
    if (chunks.length >= 2) {
      const bounds: number[] = [minX];
      for (let i = 1; i < chunks.length; i++) {
        const mid = (chunks[i - 1].right + chunks[i].x) / 2;
        bounds.push(mid);
      }
      bounds.push(maxX);
      return bounds;
    }
  }

  // Projection profile fallback: find vertical whitespace gutters across all tokens
  const span = Math.max(1, Math.ceil(maxX - minX));
  const occupancy = new Uint16Array(span + 1);
  for (const tok of tokens) {
    const s = Math.max(0, Math.floor(tok.x - minX));
    const e = Math.min(span, Math.ceil(tok.right - minX));
    for (let x = s; x <= e; x++) occupancy[x]++;
  }

  const gutters: number[] = [];
  let inGap = false;
  let gapStart = 0;
  for (let x = 0; x <= span; x++) {
    if (occupancy[x] === 0) {
      if (!inGap) {
        inGap = true;
        gapStart = x;
      }
    } else {
      if (inGap && gapStart > 8 && x - gapStart >= 6) {
        gutters.push(minX + (gapStart + x) / 2);
      }
      inGap = false;
    }
  }

  return [minX, ...gutters, maxX];
}

function splitLineIntoHorizontalChunks(
  tokens: PositionedToken[],
  gapThreshold: number
): { x: number; right: number; tokens: PositionedToken[] }[] {
  const sorted = [...tokens].sort((a, b) => a.x - b.x);
  if (sorted.length === 0) return [];

  const chunks: { x: number; right: number; tokens: PositionedToken[] }[] = [
    { x: sorted[0].x, right: sorted[0].right, tokens: [sorted[0]] },
  ];

  for (let i = 1; i < sorted.length; i++) {
    const tok = sorted[i];
    const cur = chunks[chunks.length - 1];
    if (tok.x - cur.right > gapThreshold) {
      chunks.push({ x: tok.x, right: tok.right, tokens: [tok] });
    } else {
      cur.tokens.push(tok);
      cur.right = Math.max(cur.right, tok.right);
    }
  }
  return chunks;
}

function buildTableBlockFromRegion(
  region: TableRegion,
  regionTokens: PositionedToken[]
): ExtractedBlock | null {
  if (regionTokens.length < 2) return null;

  const colBounds =
    region.colBoundariesAsc.length >= 3
      ? region.colBoundariesAsc
      : inferColumnsFromTokens(regionTokens, region.minX, region.maxX);

  const numCols = colBounds.length - 1;
  if (numCols < 2) return null;

  const totalSpan = Math.max(1, colBounds[colBounds.length - 1] - colBounds[0]);
  const colWidthPercents: number[] = [];
  for (let c = 0; c < numCols; c++) {
    colWidthPercents.push(
      Math.max(6, Math.round(((colBounds[c + 1] - colBounds[c]) / totalSpan) * 100))
    );
  }

  const rows: TableCellData[][] = [];
  const rowYs = region.rowBoundariesDesc;

  for (let r = 0; r < rowYs.length - 1; r++) {
    const topY = rowYs[r];
    const botY = rowYs[r + 1];
    if (topY - botY < 6) continue;

    const rowTokens = regionTokens.filter((t) => {
      const tokenMidY = t.y + t.fontSize * 0.35;
      return tokenMidY <= topY + 3 && tokenMidY >= botY - 3;
    });
    if (rowTokens.length === 0) continue;

    const cells: TableCellData[] = [];
    for (let c = 0; c < numCols; c++) {
      const cLeft = colBounds[c];
      const cRight = colBounds[c + 1];
      const cellTokens = rowTokens.filter((t) => {
        const tokenCenterX = t.x + Math.min(t.right - t.x, 12) * 0.5;
        return tokenCenterX >= cLeft - 3 && tokenCenterX < cRight + 3;
      });

      const visualLines = groupTokensIntoVisualLines(cellTokens);
      const lines = visualLines.map((vl) => vl.segments);
      const text = visualLines.map((vl) => vl.text).join("\n");

      // Detect cell horizontal alignment
      let align: TextAlign = "left";
      if (visualLines.length > 0 && cRight - cLeft > 24) {
        const first = visualLines[0];
        const cellMid = (cLeft + cRight) / 2;
        const lineMid = (first.leftX + first.rightX) / 2;
        const lineW = first.rightX - first.leftX;
        if (lineW < (cRight - cLeft) * 0.75 && Math.abs(lineMid - cellMid) <= (cRight - cLeft) * 0.12) {
          align = "center";
        }
      }

      cells.push({ lines, text, align });
    }

    if (cells.some((c) => c.text.length > 0)) {
      rows.push(cells);
    }
  }

  if (rows.length < 2) return null;

  // Prune completely empty phantom columns (e.g., narrow gaps between double borders)
  const keepColIndices: number[] = [];
  for (let c = 0; c < numCols; c++) {
    const hasAnyText = rows.some((r) => (r[c]?.text || "").trim().length > 0);
    if (hasAnyText) {
      keepColIndices.push(c);
    }
  }

  if (keepColIndices.length < 2) return null;

  const cleanedRows = rows.map((r) => keepColIndices.map((ci) => r[ci]));
  const cleanedWidths = keepColIndices.map((ci) => colWidthPercents[ci]);

  return {
    kind: "table",
    topY: region.maxY,
    colWidthPercents: cleanedWidths,
    rows: cleanedRows,
  };
}

function detectLineAlignment(
  line: RawLine,
  pageWidth: number,
  contentLeft: number,
  contentRight: number
): TextAlign {
  const contentWidth = Math.max(100, contentRight - contentLeft);
  const lineWidth = line.rightX - line.leftX;
  if (lineWidth >= contentWidth * 0.82) return "left";

  const pageCenter = pageWidth / 2;
  const contentCenter = (contentLeft + contentRight) / 2;
  const lineCenter = (line.leftX + line.rightX) / 2;

  const centeredOnPage = Math.abs(lineCenter - pageCenter) <= pageWidth * 0.055;
  const centeredInContent = Math.abs(lineCenter - contentCenter) <= contentWidth * 0.06;

  if ((centeredOnPage || centeredInContent) && line.leftX > contentLeft + 18) {
    return "center";
  }

  if (
    Math.abs(line.rightX - contentRight) <= 18 &&
    line.leftX > contentLeft + contentWidth * 0.38
  ) {
    return "right";
  }

  return "left";
}

function appendLineToParagraph(target: StyledSegment[], lineSegments: StyledSegment[]) {
  if (target.length === 0) {
    target.push(...lineSegments.map((s) => ({ ...s })));
    return;
  }
  const lastSeg = target[target.length - 1];
  const firstNext = lineSegments[0];
  if (!firstNext) return;

  if (/[A-Za-zÀ-ÿ]-$/.test(lastSeg.text) && /^[a-zà-ÿ]/.test(firstNext.text)) {
    lastSeg.text = lastSeg.text.slice(0, -1);
    target.push(...lineSegments.map((s) => ({ ...s })));
    return;
  }

  if (!lastSeg.text.endsWith(" ") && !firstNext.text.startsWith(" ")) {
    target.push({ text: " ", bold: false, italic: false });
  }
  target.push(...lineSegments.map((s) => ({ ...s })));
}

function buildTextBlocks(
  lines: RawLine[],
  bodyFontSize: number,
  pageWidth: number,
  contentLeft: number,
  contentRight: number
): ExtractedBlock[] {
  const blocks: ExtractedBlock[] = [];
  let currentParaSegments: StyledSegment[] = [];
  let currentParaTopY = 0;
  let currentParaAlign: TextAlign = "left";
  let currentParaFontSize = bodyFontSize;

  const flushPara = () => {
    if (currentParaSegments.length === 0) return;
    const merged = mergeSegments(currentParaSegments);
    const fullText = segmentsToPlainText(merged);
    if (fullText) {
      blocks.push({
        kind: "paragraph",
        topY: currentParaTopY,
        text: fullText,
        segments: merged,
        align: currentParaAlign,
        fontSize: currentParaFontSize,
      });
    }
    currentParaSegments = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const prev = i > 0 ? lines[i - 1] : null;
    const text = line.text.trim();
    if (!text) continue;

    const align = detectLineAlignment(line, pageWidth, contentLeft, contentRight);
    const prevAlign = prev ? detectLineAlignment(prev, pageWidth, contentLeft, contentRight) : align;
    const gapY = prev ? Math.abs(prev.y - line.y) : 0;
    const isLargeGap = prev !== null && gapY > Math.max(bodyFontSize * 1.6, 17);
    const isBullet = /^([•●◦▪▫\-–—*]|\d+[.)]|[a-zA-Z][)])\s+/.test(text);
    const ratio = bodyFontSize > 0 ? line.avgFontSize / bodyFontSize : 1;
    const allBold =
      line.segments.length > 0 && line.segments.every((s) => s.bold || !s.text.trim());

    // Keep centered or right-aligned standalone lines (e.g. institutional headers, signatures) as separate paragraphs
    if (align === "center" || align === "right") {
      flushPara();
      const kind =
        ratio >= 1.38
          ? "h1"
          : ratio >= 1.18 || (allBold && text.length <= 90)
            ? "h2"
            : "paragraph";
      blocks.push({
        kind,
        topY: line.y,
        text,
        segments: mergeSegments(line.segments),
        align,
        fontSize: line.avgFontSize,
      });
      continue;
    }

    if (ratio >= 1.42 && text.length <= 150) {
      flushPara();
      blocks.push({
        kind: "h1",
        topY: line.y,
        text,
        segments: mergeSegments(line.segments),
        align,
        fontSize: line.avgFontSize,
      });
    } else if (ratio >= 1.2 && text.length <= 150) {
      flushPara();
      blocks.push({
        kind: "h2",
        topY: line.y,
        text,
        segments: mergeSegments(line.segments),
        align,
        fontSize: line.avgFontSize,
      });
    } else if (
      (ratio >= 1.08 || allBold) &&
      text.length <= 105 &&
      !/[.,;]$/.test(text) &&
      isLargeGap
    ) {
      flushPara();
      blocks.push({
        kind: "h3",
        topY: line.y,
        text,
        segments: mergeSegments(line.segments),
        align,
        fontSize: line.avgFontSize,
      });
    } else if (isBullet) {
      flushPara();
      blocks.push({
        kind: "list",
        topY: line.y,
        text,
        segments: mergeSegments(line.segments),
        align: "left",
        fontSize: line.avgFontSize,
      });
    } else {
      const prevWasShort = prev ? prev.rightX - prev.leftX < (contentRight - contentLeft) * 0.62 : false;
      if (isLargeGap || prevAlign !== align || prevWasShort) {
        flushPara();
      }
      if (currentParaSegments.length === 0) {
        currentParaTopY = line.y;
        currentParaAlign = align;
        currentParaFontSize = line.avgFontSize;
      }
      appendLineToParagraph(currentParaSegments, line.segments);
    }
  }

  flushPara();
  return blocks;
}

/**
 * Fallback detector for borderless multi-column tables among remaining lines.
 */
function extractBorderlessTablesAndText(
  lines: RawLine[],
  bodyFontSize: number,
  pageWidth: number,
  contentLeft: number,
  contentRight: number
): ExtractedBlock[] {
  const blocks: ExtractedBlock[] = [];
  let textBuffer: RawLine[] = [];

  const flushText = () => {
    if (textBuffer.length === 0) return;
    blocks.push(...buildTextBlocks(textBuffer, bodyFontSize, pageWidth, contentLeft, contentRight));
    textBuffer = [];
  };

  let i = 0;
  while (i < lines.length) {
    const chunks = splitLineIntoHorizontalChunks(
      lines[i].tokens,
      Math.max(16, lines[i].avgFontSize * 1.8)
    );
    if (chunks.length >= 2) {
      // Collect contiguous multi-column lines
      const tableLines: RawLine[] = [lines[i]];
      let j = i + 1;
      while (j < lines.length) {
        const gapY = tableLines[tableLines.length - 1].y - lines[j].y;
        const nextChunks = splitLineIntoHorizontalChunks(
          lines[j].tokens,
          Math.max(16, lines[j].avgFontSize * 1.8)
        );
        if (gapY <= Math.max(bodyFontSize * 2.5, 28) && nextChunks.length >= 2) {
          tableLines.push(lines[j]);
          j++;
        } else {
          break;
        }
      }

      if (tableLines.length >= 2) {
        flushText();
        const allTokens = tableLines.flatMap((l) => l.tokens);
        const minX = Math.min(...allTokens.map((t) => t.x));
        const maxX = Math.max(...allTokens.map((t) => t.right));
        const colBounds = inferColumnsFromTokens(allTokens, minX, maxX);
        const numCols = colBounds.length - 1;
        const totalSpan = Math.max(1, maxX - minX);
        const colWidthPercents = Array.from({ length: numCols }, (_, c) =>
          Math.max(8, Math.round(((colBounds[c + 1] - colBounds[c]) / totalSpan) * 100))
        );

        const rows: TableCellData[][] = tableLines.map((tl) => {
          const cells: TableCellData[] = [];
          for (let c = 0; c < numCols; c++) {
            const cTokens = tl.tokens.filter((t) => {
              const cx = t.x + Math.min(t.right - t.x, 12) * 0.5;
              return cx >= colBounds[c] - 3 && cx < colBounds[c + 1] + 3;
            });
            const segs = joinTokensToSegments(cTokens);
            cells.push({
              lines: segs.length > 0 ? [segs] : [],
              text: segmentsToPlainText(segs),
              align: "left",
            });
          }
          return cells;
        });

        blocks.push({
          kind: "table",
          topY: tableLines[0].y,
          colWidthPercents,
          rows,
        });
        i = j;
        continue;
      }
    }

    textBuffer.push(lines[i]);
    i++;
  }

  flushText();
  return blocks;
}

export async function extractStructuredPdf(
  file: File,
  pageRangeExpr?: string,
  onProgress?: (info: PdfConvertProgress) => void
): Promise<{ pages: ExtractedPage[]; totalPages: number; isLikelyScanned: boolean }> {
  const { pdfDoc, loadingTask, OPS } = await loadPdfDocument(file);
  const totalPages = pdfDoc.numPages;
  const pageNumbers = resolvePageNumbers(totalPages, pageRangeExpr);

  interface RawPageData {
    pageNumber: number;
    pageWidth: number;
    pageHeight: number;
    tokens: PositionedToken[];
    regions: TableRegion[];
  }

  const rawPages: RawPageData[] = [];
  const allFontSizes: number[] = [];

  try {
    for (let idx = 0; idx < pageNumbers.length; idx++) {
      const pageNum = pageNumbers[idx];
      onProgress?.({
        label: `Analisando layout e texto da página ${pageNum} de ${totalPages}...`,
        percent: Math.round(((idx + 0.5) / pageNumbers.length) * 65),
      });

      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const [textContent, rules] = await Promise.all([
        page.getTextContent(),
        extractVectorRules(page, OPS as unknown as Record<string, number>),
      ]);

      const styles = textContent.styles || {};
      const tokens: PositionedToken[] = [];

      for (const rawItem of textContent.items) {
        if (!("str" in rawItem)) continue;
        const cleanStr = sanitizeXmlText(rawItem.str);
        if (!cleanStr) continue;
        const tr = rawItem.transform;
        const fontSize = Math.max(6, Math.hypot(tr[0], tr[1]) || rawItem.height || 11);
        const width = typeof rawItem.width === "number" && rawItem.width >= 0 ? rawItem.width : 0;

        const fontKey = rawItem.fontName || "";
        const styleFamily = styles[fontKey]?.fontFamily || "";
        const fontDescriptor = `${fontKey} ${styleFamily}`;
        const bold = /bold|black|heavy|demi|semi/i.test(fontDescriptor);
        const italic = /italic|oblique/i.test(fontDescriptor);

        if (cleanStr.trim().length > 0) {
          allFontSizes.push(Math.round(fontSize));
        }

        tokens.push({
          x: tr[4],
          right: tr[4] + width,
          y: tr[5],
          fontSize,
          str: cleanStr,
          bold,
          italic,
        });
      }

      const regions = detectBorderedTableRegions(rules.hLines, rules.vLines, viewport.width);
      rawPages.push({
        pageNumber: pageNum,
        pageWidth: viewport.width,
        pageHeight: viewport.height,
        tokens,
        regions,
      });

      page.cleanup();
      await yieldToMain();
    }
  } finally {
    await loadingTask.destroy();
  }

  allFontSizes.sort((a, b) => a - b);
  const bodyFontSize =
    allFontSizes.length > 0 ? allFontSizes[Math.floor(allFontSizes.length * 0.5)] : 11;

  const pages: ExtractedPage[] = rawPages.map((rp) => {
    const claimedTokens = new Set<PositionedToken>();
    const pageBlocks: ExtractedBlock[] = [];

    // 1. Reconstruct bordered tables directly from PDF vector grid lines
    // Also check right above each region for an un-capped header row or un-bordered first row
    for (const region of rp.regions) {
      const aboveTokens = rp.tokens.filter(
        (t) =>
          !claimedTokens.has(t) &&
          t.x >= region.minX - 10 &&
          t.x <= region.maxX + 10 &&
          t.y > region.maxY + 1 &&
          t.y <= region.maxY + 150
      );
      const aboveLines = groupTokensIntoVisualLines(aboveTokens);
      // Walk upwards from region.maxY until hitting prose or a large gap, keeping the TOPMOST multi-column header line
      let headerLine: RawLine | null = null;
      let prevLineY = region.maxY;
      for (let li = aboveLines.length - 1; li >= 0; li--) {
        const cand = aboveLines[li];
        const gap = cand.y - prevLineY;
        if (gap > 42) break;
        const chunks = splitLineIntoHorizontalChunks(
          cand.tokens,
          Math.max(10, cand.avgFontSize * 1.1)
        );
        const looksLikeProse =
          chunks.length === 1 &&
          cand.rightX - cand.leftX > (region.maxX - region.minX) * 0.72;
        if (looksLikeProse) break;
        if (chunks.length >= 3) {
          headerLine = cand;
        }
        prevLineY = cand.y;
      }

      const effectiveRegion: TableRegion = {
        ...region,
        rowBoundariesDesc: [...region.rowBoundariesDesc],
      };

      if (headerLine) {
        const headerTop = headerLine.y + headerLine.avgFontSize + 5;
        const headerBottom = headerLine.y - 4;
        if (headerBottom - region.maxY > 14) {
          // There is an un-bordered first row between header and region.maxY
          effectiveRegion.rowBoundariesDesc.unshift(headerBottom);
        }
        effectiveRegion.rowBoundariesDesc.unshift(headerTop);
        effectiveRegion.maxY = headerTop;
      }

      const regionTokens = rp.tokens.filter((t) => {
        if (claimedTokens.has(t)) return false;
        const midY = t.y + t.fontSize * 0.35;
        return (
          midY <= effectiveRegion.maxY + 4 &&
          midY >= effectiveRegion.minY - 4 &&
          t.x >= effectiveRegion.minX - 8 &&
          t.x <= effectiveRegion.maxX + 8
        );
      });

      const tableBlock = buildTableBlockFromRegion(effectiveRegion, regionTokens);
      if (tableBlock) {
        regionTokens.forEach((t) => claimedTokens.add(t));
        pageBlocks.push(tableBlock);
      }
    }

    // 2. Process remaining tokens into aligned headings, paragraphs, lists, and borderless tables
    const remainingTokens = rp.tokens.filter((t) => !claimedTokens.has(t));
    const remainingLines = groupTokensIntoVisualLines(remainingTokens);

    const allNonEmpty = rp.tokens.filter((t) => t.str.trim().length > 0);
    const contentLeft =
      allNonEmpty.length > 0 ? Math.min(...allNonEmpty.map((t) => t.x)) : 40;
    const contentRight =
      allNonEmpty.length > 0
        ? Math.max(...allNonEmpty.map((t) => t.right))
        : rp.pageWidth - 40;

    // Split remaining lines into contiguous vertical segments between tables so paragraphs never merge across a table!
    const tableBands = rp.regions
      .map((r) => ({ top: r.maxY, bottom: r.minY }))
      .sort((a, b) => b.top - a.top);

    const lineChunks: RawLine[][] = [];
    let curChunk: RawLine[] = [];
    for (const line of remainingLines) {
      const prev = curChunk[curChunk.length - 1];
      const crossedTable =
        prev &&
        tableBands.some((band) => prev.y >= band.top - 4 && line.y <= band.bottom + 4);
      if (crossedTable) {
        lineChunks.push(curChunk);
        curChunk = [line];
      } else {
        curChunk.push(line);
      }
    }
    if (curChunk.length > 0) lineChunks.push(curChunk);

    for (const chunk of lineChunks) {
      pageBlocks.push(
        ...extractBorderlessTablesAndText(
          chunk,
          bodyFontSize,
          rp.pageWidth,
          contentLeft,
          contentRight
        )
      );
    }

    // 3. Sort all blocks strictly top-to-bottom
    pageBlocks.sort((a, b) => b.topY - a.topY);

    const rawText = pageBlocks
      .map((b) => {
        if (b.kind === "table") {
          return b.rows
            .map((row) => row.map((c) => c.text.replace(/\n/g, " ")).join("\t"))
            .join("\n");
        }
        return b.text;
      })
      .join("\n\n");

    return {
      pageNumber: rp.pageNumber,
      pageWidth: rp.pageWidth,
      pageHeight: rp.pageHeight,
      blocks: pageBlocks,
      rawText,
    };
  });

  const totalChars = pages.reduce((acc, p) => acc + p.rawText.trim().length, 0);
  const isLikelyScanned = totalChars < 20;

  return { pages, totalPages, isLikelyScanned };
}

export async function convertPdfToImages(
  file: File,
  options: {
    format: "png" | "jpeg" | "webp";
    scale: 1 | 2 | 3;
    quality: number;
    pageRangeExpr?: string;
  },
  onProgress?: (info: PdfConvertProgress) => void
): Promise<PdfImageOutput[]> {
  const { pdfDoc, loadingTask } = await loadPdfDocument(file);
  const totalPages = pdfDoc.numPages;
  const pageNumbers = resolvePageNumbers(totalPages, options.pageRangeExpr);
  const base = sanitizeFilename(stripExtension(file.name), "documento");
  const ext = options.format === "jpeg" ? "jpg" : options.format;
  const mime =
    options.format === "jpeg"
      ? "image/jpeg"
      : options.format === "webp"
        ? "image/webp"
        : "image/png";

  const outputs: PdfImageOutput[] = [];

  try {
    for (let idx = 0; idx < pageNumbers.length; idx++) {
      const pageNum = pageNumbers[idx];
      onProgress?.({
        label: `Renderizando página ${pageNum} de ${totalPages} (${options.scale}x)...`,
        percent: Math.round(((idx + 0.5) / pageNumbers.length) * 100),
      });

      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: options.scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext("2d");

      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      }

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error(`Falha ao gerar imagem da página ${pageNum}.`))),
          mime,
          options.format === "png" ? undefined : options.quality / 100
        );
      });

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      const padded = String(pageNum).padStart(String(totalPages).length, "0");
      outputs.push({
        pageNumber: pageNum,
        name: `${base}-pag-${padded}.${ext}`,
        blob,
      });

      onProgress?.({
        label: `Página ${pageNum} convertida (${idx + 1}/${pageNumbers.length})`,
        percent: Math.round(((idx + 1) / pageNumbers.length) * 100),
      });
      await yieldToMain();
    }
  } finally {
    await loadingTask.destroy();
  }

  return outputs;
}

export async function convertPdfToDocx(
  file: File,
  options: {
    mode: DocxConvertMode;
    pageRangeExpr?: string;
  },
  onProgress?: (info: PdfConvertProgress) => void
): Promise<{ blob: Blob; outputName: string; isLikelyScanned: boolean }> {
  const base = sanitizeFilename(stripExtension(file.name), "documento");
  const outputName = `${base}.docx`;

  const docx = await import("docx");
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    HeadingLevel,
    PageBreak,
    ImageRun,
    AlignmentType,
    Table,
    TableRow,
    TableCell,
    WidthType,
    BorderStyle,
    ShadingType,
    VerticalAlign,
  } = docx;

  if (options.mode === "pages-as-images") {
    const rendered = await convertPdfToImages(
      file,
      { format: "jpeg", scale: 2, quality: 88, pageRangeExpr: options.pageRangeExpr },
      (p) => onProgress?.({ label: p.label, percent: Math.round(p.percent * 0.85) })
    );

    onProgress?.({ label: "Montando arquivo Word (.docx)...", percent: 90 });

    const children: InstanceType<typeof Paragraph>[] = [];
    const maxW = 640;
    const maxH = 910;

    for (let i = 0; i < rendered.length; i++) {
      const item = rendered[i];
      const bitmap = await createImageBitmap(item.blob);
      const scale = Math.min(maxW / Math.max(1, bitmap.width), maxH / Math.max(1, bitmap.height));
      const width = Math.max(10, Math.round(bitmap.width * scale));
      const height = Math.max(10, Math.round(bitmap.height * scale));
      bitmap.close();

      const data = new Uint8Array(await item.blob.arrayBuffer());
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
          children: [
            new ImageRun({
              type: "jpg",
              data,
              transformation: { width, height },
            }),
          ],
        })
      );

      if (i < rendered.length - 1) {
        children.push(new Paragraph({ children: [new PageBreak()] }));
      }
    }

    const doc = new Document({
      creator: "LokalKit",
      sections: [
        {
          properties: {
            page: {
              size: { width: 11906, height: 16838 },
              margin: { top: 567, right: 567, bottom: 567, left: 567 },
            },
          },
          children,
        },
      ],
    });
    const blob = await Packer.toBlob(doc);
    onProgress?.({ label: "DOCX concluído!", percent: 100 });
    return { blob, outputName, isLikelyScanned: false };
  }

  // Editable DOCX with real reconstructed Word tables, alignments & font sizes
  const { pages, isLikelyScanned } = await extractStructuredPdf(
    file,
    options.pageRangeExpr,
    onProgress
  );

  onProgress?.({ label: "Montando tabelas e layout no Word (.docx)...", percent: 85 });

  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [];
  const FONT = "Calibri";

  const mapAlign = (align: TextAlign) =>
    align === "center"
      ? AlignmentType.CENTER
      : align === "right"
        ? AlignmentType.RIGHT
        : AlignmentType.LEFT;

  const segmentsToRuns = (
    segments: StyledSegment[],
    opts: { size: number; forceBold?: boolean; color?: string }
  ) =>
    segments
      .map((s) => ({ ...s, text: sanitizeXmlText(s.text) }))
      .filter((s) => s.text.length > 0)
      .map(
        (s) =>
          new TextRun({
            text: s.text,
            font: FONT,
            size: opts.size,
            bold: opts.forceBold || s.bold,
            italics: s.italic,
            color: opts.color || "18181B",
          })
      );

  const tableBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: "CBD5E1",
  };

  pages.forEach((page, pageIdx) => {
    for (const block of page.blocks) {
      if (block.kind === "table") {
        const totalDxa = 9638; // A4 width minus 2cm margins
        const sumPct = block.colWidthPercents.reduce((a, b) => a + b, 0) || 100;
        const colWidthsDxa = block.colWidthPercents.map((p) =>
          Math.max(700, Math.round((p / sumPct) * totalDxa))
        );

        const tableRows = block.rows.map(
          (row, rIdx) =>
            new TableRow({
              tableHeader: rIdx === 0,
              children: row.map((cell, cIdx) => {
                const cellParagraphs =
                  cell.lines.length > 0
                    ? cell.lines.map(
                        (lineSegs) =>
                          new Paragraph({
                            alignment: mapAlign(cell.align),
                            spacing: { before: 20, after: 20, line: 240 },
                            children: segmentsToRuns(lineSegs, {
                              size: rIdx === 0 ? 19 : 18,
                              forceBold: rIdx === 0,
                            }),
                          })
                      )
                    : [new Paragraph({ children: [] })];

                return new TableCell({
                  width: {
                    size: colWidthsDxa[cIdx] || Math.round(totalDxa / row.length),
                    type: WidthType.DXA,
                  },
                  verticalAlign: VerticalAlign.CENTER,
                  margins: { top: 80, bottom: 80, left: 100, right: 100 },
                  shading:
                    rIdx === 0
                      ? { fill: "F1F5F9", type: ShadingType.CLEAR, color: "auto" }
                      : undefined,
                  borders: {
                    top: tableBorder,
                    bottom: tableBorder,
                    left: tableBorder,
                    right: tableBorder,
                  },
                  children: cellParagraphs,
                });
              }),
            })
        );

        children.push(
          new Table({
            width: { size: totalDxa, type: WidthType.DXA },
            columnWidths: colWidthsDxa,
            rows: tableRows,
          })
        );

        // Breathing space after table
        children.push(new Paragraph({ spacing: { after: 100 }, children: [] }));
        continue;
      }

      const halfPts = Math.min(48, Math.max(16, Math.round(block.fontSize * 2)));

      if (block.kind === "h1") {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            alignment: mapAlign(block.align),
            spacing: { before: 220, after: 100 },
            children: segmentsToRuns(block.segments, {
              size: Math.max(26, halfPts),
              forceBold: true,
              color: "111827",
            }),
          })
        );
      } else if (block.kind === "h2") {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            alignment: mapAlign(block.align),
            spacing: { before: 160, after: 80 },
            children: segmentsToRuns(block.segments, {
              size: Math.max(22, halfPts),
              forceBold: true,
              color: "1F2937",
            }),
          })
        );
      } else if (block.kind === "h3") {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            alignment: mapAlign(block.align),
            spacing: { before: 140, after: 60 },
            children: segmentsToRuns(block.segments, {
              size: Math.max(21, halfPts),
              forceBold: true,
              color: "1F2937",
            }),
          })
        );
      } else if (block.kind === "list") {
        const cleanText = sanitizeXmlText(block.text.replace(/^([•●◦▪▫\-–—*])\s+/, ""));
        const isNumbered = /^\d+[.)]|^[a-zA-Z][)]/.test(cleanText);
        children.push(
          new Paragraph({
            indent: { left: 420, hanging: 220 },
            spacing: { after: 80, line: 264 },
            children: [
              new TextRun({
                text: isNumbered ? cleanText : `•  ${cleanText}`,
                font: FONT,
                size: halfPts,
                color: "18181B",
              }),
            ],
          })
        );
      } else {
        children.push(
          new Paragraph({
            alignment: mapAlign(block.align),
            spacing: { after: 110, line: 264 },
            children: segmentsToRuns(block.segments, { size: halfPts }),
          })
        );
      }
    }

    if (pageIdx < pages.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });

  if (children.length === 0) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "(Nenhum texto selecionável foi encontrado neste PDF. Experimente o modo 'Páginas como imagem (layout fiel)'.)",
            font: FONT,
            size: 22,
            italics: true,
          }),
        ],
      })
    );
  }

  const doc = new Document({
    creator: "LokalKit",
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  onProgress?.({ label: "DOCX concluído!", percent: 100 });
  return { blob, outputName, isLikelyScanned };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function convertPdfToTextFormat(
  file: File,
  options: {
    format: "txt" | "md" | "html";
    pageRangeExpr?: string;
  },
  onProgress?: (info: PdfConvertProgress) => void
): Promise<{ blob: Blob; outputName: string; previewText: string; isLikelyScanned: boolean }> {
  const { pages, isLikelyScanned } = await extractStructuredPdf(
    file,
    options.pageRangeExpr,
    onProgress
  );
  const base = sanitizeFilename(stripExtension(file.name), "documento");

  let content = "";
  let mime = "text/plain;charset=utf-8";

  if (options.format === "txt") {
    content = pages
      .map((p) =>
        pages.length > 1 ? `--- Página ${p.pageNumber} ---\n\n${p.rawText}` : p.rawText
      )
      .join("\n\n");
  } else if (options.format === "md") {
    mime = "text/markdown;charset=utf-8";
    content = pages
      .map((p) => {
        const body = p.blocks
          .map((b) => {
            if (b.kind === "table") {
              const header = `| ${b.rows[0].map((c) => c.text.replace(/\n/g, " / ").replace(/\|/g, "\\|")).join(" | ")} |`;
              const sep = `| ${b.rows[0].map(() => "---").join(" | ")} |`;
              const bodyRows = b.rows
                .slice(1)
                .map(
                  (r) =>
                    `| ${r.map((c) => c.text.replace(/\n/g, " / ").replace(/\|/g, "\\|")).join(" | ")} |`
                )
                .join("\n");
              return [header, sep, bodyRows].filter(Boolean).join("\n");
            }
            if (b.kind === "h1") return `# ${b.text}`;
            if (b.kind === "h2") return `## ${b.text}`;
            if (b.kind === "h3") return `### ${b.text}`;
            if (b.kind === "list") return `- ${b.text.replace(/^([•●◦▪▫\-–—*])\s+/, "")}`;
            return b.text;
          })
          .join("\n\n");
        return pages.length > 1 ? `<!-- Página ${p.pageNumber} -->\n\n${body}` : body;
      })
      .join("\n\n---\n\n");
  } else {
    mime = "text/html;charset=utf-8";
    const bodyHtml = pages
      .map((p) => {
        const blocksHtml = p.blocks
          .map((b) => {
            if (b.kind === "table") {
              const rowsHtml = b.rows
                .map((r, ri) => {
                  const tag = ri === 0 ? "th" : "td";
                  return `<tr>${r.map((c) => `<${tag}>${escapeHtml(c.text).replace(/\n/g, "<br/>")}</${tag}>`).join("")}</tr>`;
                })
                .join("\n");
              return `<table>\n${rowsHtml}\n</table>`;
            }
            const alignStyle = b.align !== "left" ? ` style="text-align:${b.align}"` : "";
            if (b.kind === "h1") return `<h1${alignStyle}>${escapeHtml(b.text)}</h1>`;
            if (b.kind === "h2") return `<h2${alignStyle}>${escapeHtml(b.text)}</h2>`;
            if (b.kind === "h3") return `<h3${alignStyle}>${escapeHtml(b.text)}</h3>`;
            if (b.kind === "list") {
              return `<ul><li>${escapeHtml(b.text.replace(/^([•●◦▪▫\-–—*])\s+/, ""))}</li></ul>`;
            }
            return `<p${alignStyle}>${escapeHtml(b.text)}</p>`;
          })
          .join("\n");
        return `<section class="page" data-page="${p.pageNumber}">\n${blocksHtml}\n</section>`;
      })
      .join("\n<hr />\n");

    content = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(base)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 820px; margin: 2.5rem auto; padding: 0 1.25rem; line-height: 1.65; color: #18181b; }
    h1, h2, h3 { line-height: 1.25; margin-top: 1.3em; }
    table { width: 100%; border-collapse: collapse; margin: 1.25rem 0; font-size: 0.92rem; }
    th, td { border: 1px solid #cbd5e1; padding: 0.5rem 0.65rem; vertical-align: middle; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; }
    hr { border: none; border-top: 1px solid #e4e4e7; margin: 2rem 0; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
  }

  onProgress?.({ label: "Conversão concluída!", percent: 100 });
  const blob = new Blob([content], { type: mime });
  return {
    blob,
    outputName: `${base}.${options.format}`,
    previewText: content,
    isLikelyScanned,
  };
}
