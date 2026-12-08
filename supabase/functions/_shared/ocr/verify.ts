// Live proof that a PNG really becomes that text (tickets #5 and #6).
//
//   deno task --config supabase/functions/ocr/deno.json verify
//
// This is the only check that proves the pipeline reads pixels instead of
// repeating text that already exists in the repository: the assertions below look
// for words that appear nowhere in the source tree ("Call Sam", "and eggs",
// "5pm"), so only OCR of fixtures/sample.png can produce them.
//
// It calls the real OCR.space API. Without OCR_SPACE_API_KEY it falls back to the
// public demo key, which injects an advisory sentence into the recognized text;
// in that mode the blank-image check is skipped rather than failed.

import { createLocalHandler, FIXTURES, resolveApiKey } from "./local.ts";
import type { OcrResponseBody } from "./types.ts";

/** Words that exist nowhere in the repository, so they can only come from the image. */
const EXPECTED_FROM_IMAGE = ["meeting notes", "and eggs", "call sam", "5pm"];

interface CheckResult {
  label: string;
  ok: boolean;
}

const results: CheckResult[] = [];

function check(label: string, ok: boolean): void {
  results.push({ label, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

const { key, source } = resolveApiKey();
console.log(`OCR key source: ${source}\n`);
const handler = createLocalHandler(key);

interface PostResult {
  status: number;
  body: Partial<OcrResponseBody> & { error?: { message?: string } };
}

async function postImage(file: URL): Promise<PostResult> {
  const bytes = await Deno.readFile(file);
  const name = String(file).split(/[\\/]/).pop() ?? "image.png";
  const form = new FormData();
  form.append("image", new File([bytes], name, { type: "image/png" }));

  const response = await handler(
    new Request("http://localhost/ocr", {
      method: "POST",
      headers: { Authorization: "Bearer local" },
      body: form,
    }),
  );

  return { status: response.status, body: await response.json() };
}

try {
  const printed = await postImage(FIXTURES.printed);
  check(`sample.png is accepted (HTTP ${printed.status})`, printed.status === 200);

  const text = normalize(printed.body.text ?? "");
  check("sample.png is not reported as empty", printed.body.empty === false);

  for (const expected of EXPECTED_FROM_IMAGE) {
    check(`recognized text contains "${expected}"`, text.includes(expected));
  }

  const markdown = normalize(printed.body.markdown ?? "");
  check(
    "markdown carries the same words",
    EXPECTED_FROM_IMAGE.every((expected) => markdown.includes(expected)),
  );

  if (source.includes("demo key")) {
    console.log("SKIP  blank image - the public demo key adds its own text to every result");
  } else {
    const blank = await postImage(FIXTURES.blank);
    check(`sample_blank.png is accepted (HTTP ${blank.status})`, blank.status === 200);
    check(
      "blank image yields no text",
      blank.body.empty === true && normalize(blank.body.text ?? "") === "",
    );
  }
} catch (error) {
  check(
    `requests completed (${error instanceof Error ? error.message : String(error)})`,
    false,
  );
}

const failed = results.filter((result) => !result.ok).length;
console.log(
  `\n${failed === 0 ? "PASS" : "FAIL"}: ${results.length - failed}/${results.length} checks passed`,
);

if (failed > 0) Deno.exit(1);