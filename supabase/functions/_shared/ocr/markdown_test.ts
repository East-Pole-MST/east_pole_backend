import { assertEquals } from "@std/assert";
import { escapeMarkdown, formatMarkdown } from "./markdown.ts";
import type { OcrBlock } from "./types.ts";

function line(
  text: string,
  top: number,
  opts: { left?: number; height?: number; confidence?: number | null } = {},
): OcrBlock {
  return {
    text,
    bbox: { left: opts.left ?? 10, top, width: 300, height: opts.height ?? 20 },
    confidence: opts.confidence ?? null,
  };
}

Deno.test("empty input gives empty markdown and no warnings", () => {
  assertEquals(formatMarkdown({ text: "", blocks: [] }), {
    markdown: "",
    warnings: [],
    uncertain: [],
  });
});

Deno.test("consecutive lines join into one paragraph", () => {
  const r = formatMarkdown({
    text: "",
    blocks: [line("Hello there", 10), line("my friend", 32)],
  });
  assertEquals(r.markdown, "Hello there my friend");
  assertEquals(r.warnings, []);
});

Deno.test("a large vertical gap starts a new paragraph", () => {
  const r = formatMarkdown({
    text: "",
    blocks: [line("First para", 10), line("Second para", 80)],
  });
  assertEquals(r.markdown, "First para\n\nSecond para");
});

Deno.test("a much taller short line becomes a heading", () => {
  const r = formatMarkdown({
    text: "",
    blocks: [
      line("Meeting Notes", 10, { height: 44 }),
      line("We met today", 80),
      line("and talked", 102),
      line("about plans", 124),
    ],
  });
  assertEquals(r.markdown, "# Meeting Notes\n\nWe met today and talked about plans");
});

Deno.test("bullet lines become a list", () => {
  const r = formatMarkdown({
    text: "",
    blocks: [line("• apples", 10), line("• pears", 32), line("• plums", 54)],
  });
  assertEquals(r.markdown, "- apples\n- pears\n- plums");
});

Deno.test("numbered lines become an ordered list", () => {
  const r = formatMarkdown({
    text: "",
    blocks: [line("1. mix", 10), line("2. bake", 32)],
  });
  assertEquals(r.markdown, "1. mix\n2. bake");
});

Deno.test("a lone bullet-looking line is not turned into a list", () => {
  const r = formatMarkdown({ text: "", blocks: [line("- maybe", 10)] });
  assertEquals(r.markdown, "\\- maybe");
});

Deno.test("fragments on the same row are merged left to right", () => {
  const r = formatMarkdown({
    text: "",
    blocks: [line("world", 10, { left: 100 }), line("Hello", 10, { left: 10 })],
  });
  assertEquals(r.markdown, "Hello world");
});

Deno.test("markdown and html characters are escaped", () => {
  assertEquals(escapeMarkdown("a*b_c <b>x</b> `y`"), "a\\*b\\_c \\<b\\>x\\</b\\> \\`y\\`");
  const r = formatMarkdown({ text: "", blocks: [line("# not heading", 10)] });
  assertEquals(r.markdown, "\\# not heading");
});

Deno.test("no layout falls back to text with blank-line paragraphs and a warning", () => {
  const r = formatMarkdown({ text: "One\ntwo\n\nThree", blocks: [] });
  assertEquals(r.markdown, "One two\n\nThree");
  assertEquals(r.warnings, ["layout_unavailable"]);
});

Deno.test("blocks without bounding boxes also report layout_unavailable", () => {
  const r = formatMarkdown({
    text: "",
    blocks: [{ text: "Plain line", bbox: null, confidence: null }],
  });
  assertEquals(r.markdown, "Plain line");
  assertEquals(r.warnings, ["layout_unavailable"]);
});

Deno.test("low-confidence lines are reported but text is unchanged", () => {
  const r = formatMarkdown({
    text: "",
    blocks: [line("Clear text", 10, { confidence: 0.95 }), line("fuzzy txt", 32, { confidence: 0.3 })],
  });
  assertEquals(r.markdown, "Clear text fuzzy txt");
  assertEquals(r.uncertain, [{ text: "fuzzy txt", confidence: 0.3 }]);
  assertEquals(r.warnings, ["low_confidence_text"]);
});

Deno.test("output is deterministic", () => {
  const input = { text: "", blocks: [line("A", 10), line("B", 80)] };
  assertEquals(formatMarkdown(input), formatMarkdown(input));
});
