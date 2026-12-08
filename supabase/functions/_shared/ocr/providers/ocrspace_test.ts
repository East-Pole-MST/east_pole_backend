import { assert, assertEquals, assertRejects } from "@std/assert";
import { createOcrSpaceProvider } from "./ocrspace.ts";
import { OcrProviderError } from "../types.ts";
import {
  FIXTURE_BLANK,
  FIXTURE_CLEAN_PRINTED,
  FIXTURE_PROVIDER_ERROR,
  FIXTURE_ROTATED_PARTIAL,
  jsonResponse,
  makePng,
} from "../testing.ts";

const SECRET = "SECRET-KEY-VALUE";

function request(signal = new AbortController().signal) {
  return {
    bytes: makePng(50, 50),
    mimeType: "image/png" as const,
    language: "eng",
    signal,
  };
}

function providerWith(fetchImpl: typeof fetch) {
  return createOcrSpaceProvider({ apiKey: SECRET, fetchImpl });
}

Deno.test("clean printed text: returns text, ordered blocks and boxes", async () => {
  const provider = providerWith(() => Promise.resolve(jsonResponse(FIXTURE_CLEAN_PRINTED)));
  const result = await provider.recognize(request());
  assertEquals(result.text, "Meeting Notes\nBuy milk");
  assertEquals(result.blocks.length, 2);
  assertEquals(result.blocks[0].text, "Meeting Notes");
  assertEquals(result.blocks[0].bbox, { left: 10, top: 10, width: 150, height: 20 });
  assertEquals(result.warnings, []);
  assertEquals(result.language, "eng");
});

Deno.test("sends the key as a header and never in the body", async () => {
  let seenHeaders: Headers | undefined;
  let seenBody: BodyInit | null | undefined;
  const provider = providerWith((_input, init) => {
    seenHeaders = new Headers(init?.headers);
    seenBody = init?.body;
    return Promise.resolve(jsonResponse(FIXTURE_CLEAN_PRINTED));
  });
  await provider.recognize(request());
  assertEquals(seenHeaders?.get("apikey"), SECRET);
  assert(seenBody instanceof FormData);
  assertEquals(seenBody.get("apikey"), null);
});

Deno.test("rotated / partial result is flagged with warnings", async () => {
  const provider = providerWith(() => Promise.resolve(jsonResponse(FIXTURE_ROTATED_PARTIAL)));
  const result = await provider.recognize(request());
  assertEquals(result.text, "Rotated text");
  assertEquals(result.warnings, ["partial_result", "image_was_rotated"]);
});

Deno.test("blank image returns empty text, not an error", async () => {
  const provider = providerWith(() => Promise.resolve(jsonResponse(FIXTURE_BLANK)));
  const result = await provider.recognize(request());
  assertEquals(result.text, "");
  assertEquals(result.blocks, []);
});

Deno.test("provider-reported failure becomes provider_error without leaking details", async () => {
  const provider = providerWith(() => Promise.resolve(jsonResponse(FIXTURE_PROVIDER_ERROR)));
  const error = await assertRejects(() => provider.recognize(request()), OcrProviderError);
  assertEquals(error.code, "provider_error");
  assert(!error.message.includes(SECRET));
});

Deno.test("HTTP 500 from provider becomes provider_error", async () => {
  const provider = providerWith(() => Promise.resolve(new Response("boom", { status: 500 })));
  const error = await assertRejects(() => provider.recognize(request()), OcrProviderError);
  assertEquals(error.code, "provider_error");
});

Deno.test("unreadable provider body becomes provider_error", async () => {
  const provider = providerWith(() => Promise.resolve(new Response("<html>not json</html>")));
  const error = await assertRejects(() => provider.recognize(request()), OcrProviderError);
  assertEquals(error.code, "provider_error");
});

Deno.test("network failure becomes provider_unavailable", async () => {
  const provider = providerWith(() => Promise.reject(new TypeError("network down")));
  const error = await assertRejects(() => provider.recognize(request()), OcrProviderError);
  assertEquals(error.code, "provider_unavailable");
});

Deno.test("abort becomes provider_timeout", async () => {
  const provider = providerWith(() =>
    Promise.reject(new DOMException("aborted", "AbortError"))
  );
  const error = await assertRejects(() => provider.recognize(request()), OcrProviderError);
  assertEquals(error.code, "provider_timeout");
});
