// Fidelity checks: evidence that the pipeline reports what is in the image and
// nothing else. Everything here is offline and deterministic (the provider is a
// canned OCR.space response), so these run in CI with no network and no secrets.
//
// 1. The formatter never invents or rewords a word: every word in the Markdown
//    already exists in the OCR text it was built from.
// 2. A blank image produces no text.
// 3. The same image always produces the same response.
// 4. Text the provider adds by itself is reported, not hidden. OCR.space does this
//    with its public demo key, which is why the live blank-image check in
//    verify.ts needs a real API key.
//
// The live counterpart, which proves that real pixels become that text, is
// verify.ts (`deno task verify`).

import { assert, assertEquals } from "@std/assert";
import { createOcrHandler } from "./handler.ts";
import { formatMarkdown } from "./markdown.ts";
import { createOcrSpaceProvider } from "./providers/ocrspace.ts";
import {
  FIXTURE_BLANK,
  FIXTURE_CLEAN_PRINTED,
  FIXTURE_ROTATED_PARTIAL,
  jsonResponse,
  makePng,
  multipartRequest,
} from "./testing.ts";
import type { OcrProvider, OcrResponseBody } from "./types.ts";

/** Text full of Markdown control characters, to prove escaping adds no words. */
const FIXTURE_MARKDOWN_CHARS = {
  ParsedResults: [
    {
      TextOrientation: "0",
      FileParseExitCode: 1,
      ParsedText: "plain *star* [link](target) <tag> `tick`",
      TextOverlay: {
        Lines: [{ LineText: "plain *star* [link](target) <tag> `tick`", Words: [] }],
      },
    },
  ],
  OCRExitCode: 1,
  IsErroredOnProcessing: false,
};

function providerReturning(body: unknown): OcrProvider {
  return createOcrSpaceProvider({
    apiKey: "test-key",
    fetchImpl: () => Promise.resolve(jsonResponse(body)),
  });
}

function handlerWith(body: unknown) {
  return createOcrHandler({
    authenticate: () => Promise.resolve({ userId: "fidelity-test" }),
    provider: providerReturning(body),
  });
}

function imageRequest(): Request {
  return multipartRequest({
    image: makePng(10, 10),
    filename: "test.png",
    type: "image/png",
  });
}

async function recognize(body: unknown) {
  return await providerReturning(body).recognize({
    bytes: makePng(10, 10),
    mimeType: "image/png",
    language: "eng",
    signal: new AbortController().signal,
  });
}

/** Every alphanumeric word in the text, lowercased. */
function words(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
}

Deno.test("the formatter never invents a word", async () => {
  const fixtures = [
    FIXTURE_CLEAN_PRINTED,
    FIXTURE_ROTATED_PARTIAL,
    FIXTURE_BLANK,
    FIXTURE_MARKDOWN_CHARS,
  ];

  for (const fixture of fixtures) {
    const recognized = await recognize(fixture);
    const source = words(
      [recognized.text, ...recognized.blocks.map((block) => block.text)].join(" "),
    );
    const formatted = formatMarkdown({
      text: recognized.text,
      blocks: recognized.blocks,
    });

    for (const word of words(formatted.markdown)) {
      assert(
        source.has(word),
        `markdown contains "${word}", which is not in the recognized text`,
      );
    }
  }
});

Deno.test("a blank image produces no text", async () => {
  const response = await handlerWith(FIXTURE_BLANK)(imageRequest());
  assertEquals(response.status, 200);

  const body = await response.json() as OcrResponseBody;
  assertEquals(body.empty, true);
  assertEquals(body.text, "");
  assertEquals(body.markdown.trim(), "");
});

Deno.test("the same image always produces the same response", async () => {
  const handler = handlerWith(FIXTURE_CLEAN_PRINTED);
  const first = await (await handler(imageRequest())).text();
  const second = await (await handler(imageRequest())).text();
  assertEquals(first, second);
});

Deno.test("text the provider adds by itself is reported, not hidden", async () => {
  const advisory = "Get your own free OCR API key";
  const response = await handlerWith({
    ParsedResults: [
      {
        TextOrientation: "0",
        FileParseExitCode: 1,
        ParsedText: advisory,
        TextOverlay: { Lines: [] },
      },
    ],
    OCRExitCode: 1,
    IsErroredOnProcessing: false,
  })(imageRequest());

  const body = await response.json() as OcrResponseBody;
  assertEquals(body.empty, false);
  assertEquals(body.text, advisory);
});