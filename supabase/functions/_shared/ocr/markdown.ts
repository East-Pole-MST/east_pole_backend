// Deterministic OCR-to-Markdown formatter (ticket #6).
//
// Pure functions only: no network, no randomness, no AI. The same OCR output always
// produces the same Markdown. The OCR adapter knows nothing about this module.
//
// Rules are deliberately conservative. When structure is unclear the output falls
// back to plain paragraphs; nothing is invented and recognized words are never
// reworded. Markdown control characters in the recognized text are backslash-escaped
// so the result renders as the literal text and never as raw HTML.

import type { OcrBlock } from "./types.ts";

export interface MarkdownInput {
  /** Raw recognized text. Used only when no layout blocks are available. */
  text: string;
  /** Recognized lines in the provider's reading order. */
  blocks: OcrBlock[];
}

export interface UncertainSegment {
  text: string;
  confidence: number;
}

export interface MarkdownResult {
  markdown: string;
  /** Machine-readable notes, e.g. "layout_unavailable". */
  warnings: string[];
  /** Low-confidence text, reported separately. The Markdown itself is never altered. */
  uncertain: UncertainSegment[];
}

/** Lines below this confidence are listed in `uncertain` (when the engine reports one). */
export const LOW_CONFIDENCE_THRESHOLD = 0.6;
/** A gap larger than this fraction of the typical line height starts a new paragraph. */
const PARAGRAPH_GAP_RATIO = 0.8;
/** A line at least this much taller than typical may be a heading. */
const HEADING_MIN_RATIO = 1.4;
const HEADING_MAX_LENGTH = 80;

interface Line {
  text: string;
  top: number | null;
  left: number | null;
  height: number | null;
  confidence: number | null;
  /** True when the raw text had a blank line before this line (no-layout fallback). */
  blankBefore: boolean;
}

interface ParagraphBlock {
  kind: "paragraph";
  lines: Line[];
}

interface ItemBlock {
  kind: "item";
  ordered: boolean;
  number: number;
  text: string;
  /** Original line text including its marker, used if the item ends up alone. */
  raw: string;
  left: number | null;
  last: Line;
}

interface ListBlock {
  kind: "list";
  ordered: boolean;
  items: ItemBlock[];
}

type Block = ParagraphBlock | ItemBlock;
type OutBlock = ParagraphBlock | ListBlock;

// ---- Text cleanup -----------------------------------------------------------

/** Drops control characters, converts all whitespace runs to single spaces, trims. */
export function cleanText(input: string): string {
  let kept = "";
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    const isControl = (code < 32 && code !== 9 && code !== 10 && code !== 13) ||
      code === 127;
    if (!isControl) kept += ch;
  }
  return kept.replace(/\s+/g, " ").trim();
}

/**
 * Escapes Markdown control characters so the text renders literally.
 * `<` and `>` are escaped, so raw HTML can never be produced.
 */
export function escapeMarkdown(text: string): string {
  let out = text.replace(/[\\`*_[\]<>|~]/g, "\\$&");
  out = out.replace(/&(?=#?[A-Za-z0-9]+;)/g, "\\&");
  // Characters that only matter at the start of a block.
  out = out.replace(/^#/, "\\#");
  out = out.replace(/^([-+])(?=[\s\-+]|$)/, "\\$1");
  out = out.replace(/^(\d+)([.)])(?=\s|$)/, "$1\\$2");
  return out;
}

// ---- Line building ----------------------------------------------------------

function hasLayout(block: OcrBlock): boolean {
  return block.bbox !== null;
}

function buildLines(input: MarkdownInput): { lines: Line[]; layout: boolean } {
  const usable = input.blocks.filter((b) => cleanText(b.text) !== "");

  if (usable.length > 0) {
    const layout = usable.every(hasLayout);
    const lines: Line[] = usable.map((b) => ({
      text: cleanText(b.text),
      top: layout ? b.bbox!.top : null,
      left: layout ? b.bbox!.left : null,
      height: layout ? b.bbox!.height : null,
      confidence: b.confidence,
      blankBefore: false,
    }));
    return { lines: layout ? mergeRows(lines) : lines, layout };
  }

  // No layout: fall back to the raw text, using blank lines as paragraph breaks.
  const lines: Line[] = [];
  let blank = false;
  for (const raw of input.text.split(/\r\n?|\n/)) {
    const text = cleanText(raw);
    if (text === "") {
      blank = lines.length > 0;
      continue;
    }
    lines.push({
      text,
      top: null,
      left: null,
      height: null,
      confidence: null,
      blankBefore: blank,
    });
    blank = false;
  }
  return { lines, layout: false };
}

/**
 * Merges consecutive fragments that sit on the same visual row (for engines that
 * return words or phrases instead of whole lines). Order is otherwise preserved:
 * the provider's reading order is trusted, so columns are never interleaved.
 */
function mergeRows(lines: Line[]): Line[] {
  const rows: Line[][] = [];
  for (const line of lines) {
    const row = rows[rows.length - 1];
    if (row && sameRow(row, line)) row.push(line);
    else rows.push([line]);
  }
  return rows.map((row) => {
    if (row.length === 1) return row[0];
    const ordered = [...row].sort((a, b) => a.left! - b.left!);
    const top = Math.min(...ordered.map((l) => l.top!));
    const bottom = Math.max(...ordered.map((l) => l.top! + l.height!));
    const confidences = ordered
      .map((l) => l.confidence)
      .filter((c): c is number => c !== null);
    return {
      text: ordered.map((l) => l.text).join(" "),
      top,
      left: ordered[0].left,
      height: bottom - top,
      confidence: confidences.length > 0 ? Math.min(...confidences) : null,
      blankBefore: false,
    };
  });
}

function sameRow(row: Line[], line: Line): boolean {
  const top = Math.min(...row.map((l) => l.top!));
  const bottom = Math.max(...row.map((l) => l.top! + l.height!));
  const rowHeight = bottom - top;
  const rowCenter = (top + bottom) / 2;
  const center = line.top! + line.height! / 2;
  const tolerance = 0.5 * Math.min(rowHeight, line.height!);
  return Math.abs(center - rowCenter) <= tolerance;
}

/** Typical line height: the lower median, so a few large headings do not skew it. */
function typicalHeight(lines: Line[]): number | null {
  const heights = lines
    .map((l) => l.height)
    .filter((h): h is number => h !== null && h > 0)
    .sort((a, b) => a - b);
  if (heights.length === 0) return null;
  return heights[Math.floor((heights.length - 1) / 2)];
}

// ---- Block building ---------------------------------------------------------

const BULLET_RE = /^([•●▪◦·‣▸►■○*\-–—])\s+(\S.*)$/u;
const NUMBER_RE = /^(\d{1,3})[.)]\s+(\S.*)$/;

function startsNewParagraph(prev: Line, line: Line, typical: number | null): boolean {
  if (line.blankBefore) return true;
  if (typical === null || prev.top === null || line.top === null) return false;
  const gap = line.top - (prev.top + (prev.height ?? 0));
  return gap > PARAGRAPH_GAP_RATIO * typical;
}

function continuesItem(
  item: ItemBlock,
  prev: Line,
  line: Line,
  typical: number | null,
): boolean {
  if (typical === null || item.left === null) return false;
  if (line.left === null || line.top === null || prev.top === null) return false;
  if (line.blankBefore || startsNewParagraph(prev, line, typical)) return false;
  // Wrapped item text is indented past the marker.
  return line.left > item.left + 0.5 * (line.height ?? typical);
}

function buildBlocks(lines: Line[], typical: number | null): Block[] {
  const blocks: Block[] = [];
  let paragraph: ParagraphBlock | null = null;
  let item: ItemBlock | null = null;
  let prev: Line | null = null;

  for (const line of lines) {
    const bullet = BULLET_RE.exec(line.text);
    const number = bullet ? null : NUMBER_RE.exec(line.text);

    if (bullet || number) {
      paragraph = null;
      item = {
        kind: "item",
        ordered: number !== null,
        number: number ? Number(number[1]) : 0,
        text: (bullet ?? number)![2],
        raw: line.text,
        left: line.left,
        last: line,
      };
      blocks.push(item);
    } else if (item && prev && continuesItem(item, prev, line, typical)) {
      item.text += " " + line.text;
      item.raw += " " + line.text;
      item.last = line;
    } else {
      item = null;
      if (paragraph && prev && !startsNewParagraph(prev, line, typical)) {
        paragraph.lines.push(line);
      } else {
        paragraph = { kind: "paragraph", lines: [line] };
        blocks.push(paragraph);
      }
    }
    prev = line;
  }
  return blocks;
}

/** Groups runs of 2+ same-type items into lists; a lone item stays plain text. */
function groupLists(blocks: Block[]): OutBlock[] {
  const out: OutBlock[] = [];
  let i = 0;
  while (i < blocks.length) {
    const block = blocks[i];
    if (block.kind === "paragraph") {
      out.push(block);
      i++;
      continue;
    }
    let j = i;
    while (
      j < blocks.length &&
      blocks[j].kind === "item" &&
      (blocks[j] as ItemBlock).ordered === block.ordered
    ) j++;
    const run = blocks.slice(i, j) as ItemBlock[];
    if (run.length >= 2) {
      out.push({ kind: "list", ordered: block.ordered, items: run });
    } else {
      // Marker-like text on its own line is not enough evidence of a list.
      out.push({ kind: "paragraph", lines: [{ ...block.last, text: block.raw }] });
    }
    i = j;
  }
  return out;
}

// ---- Rendering --------------------------------------------------------------

function headingLevel(
  block: ParagraphBlock,
  typical: number | null,
): number | null {
  if (typical === null || block.lines.length !== 1) return null;
  const line = block.lines[0];
  if (line.height === null || line.height < HEADING_MIN_RATIO * typical) return null;
  if (line.text.length > HEADING_MAX_LENGTH) return null;
  if (/[.,;:!?]$/.test(line.text)) return null;
  const ratio = line.height / typical;
  if (ratio >= 2) return 1;
  if (ratio >= 1.7) return 2;
  return 3;
}

function renderBlock(block: OutBlock, typical: number | null): string {
  if (block.kind === "list") {
    let n = block.items[0].number;
    return block.items.map((item) => {
      const prefix = block.ordered ? `${n++}. ` : "- ";
      return prefix + escapeMarkdown(item.text);
    }).join("\n");
  }
  const text = escapeMarkdown(block.lines.map((l) => l.text).join(" "));
  const level = headingLevel(block, typical);
  return level === null ? text : `${"#".repeat(level)} ${text}`;
}

// ---- Public API -------------------------------------------------------------

export function formatMarkdown(input: MarkdownInput): MarkdownResult {
  const { lines, layout } = buildLines(input);
  const warnings: string[] = [];
  const uncertain: UncertainSegment[] = [];

  if (lines.length === 0) return { markdown: "", warnings, uncertain };

  if (!layout) warnings.push("layout_unavailable");

  for (const line of lines) {
    if (line.confidence !== null && line.confidence < LOW_CONFIDENCE_THRESHOLD) {
      uncertain.push({ text: line.text, confidence: line.confidence });
    }
  }
  if (uncertain.length > 0) warnings.push("low_confidence_text");

  const typical = layout ? typicalHeight(lines) : null;
  const blocks = groupLists(buildBlocks(lines, typical));
  const markdown = blocks.map((b) => renderBlock(b, typical)).join("\n\n");
  return { markdown, warnings, uncertain };
}
