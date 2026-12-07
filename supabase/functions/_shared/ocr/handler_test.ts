import { assertEquals } from "@std/assert";
import { createOcrHandler, type OcrHandlerDeps } from "./handler.ts";
import {
  type OcrProvider,
  OcrProviderError,
  type OcrProviderResult,
} from "./types.ts";
import { makeGif, makeJpeg, makePng, multipartRequest } from "./testing.ts";

const OK_RESULT: OcrProviderResult = {
  text: "Hello world",
  blocks: [{ text: "Hello world", bbox: null, confidence: null }],
  language: "eng",
  warnings: [],
};

function fakeProvider(
  behavior: (signal: AbortSignal) => Promise<OcrProviderResult>,
): OcrProvider {
  return { name: "fake", recognize: (req) => behavior(req.signal) };
}

function handlerWith(overrides: Partial<OcrHandlerDeps> = {}) {
  return createOcrHandler({
    authenticate: (req) =>
      Promise.resolve(
        req.headers.get("Authorization") === "Bearer test-token"
          ? { userId: "user-1" }
          : null,
      ),
    provider: fakeProvider(() => Promise.resolve(OK_RESULT)),
    limits: { maxBytes: 1000 * 1000, maxPixels: 1_000_000, timeoutMs: 200 },
    ...overrides,
  });
}

async function errorCode(res: Response): Promise<string> {
  const body = await res.json();
  return body.error.code;
}

Deno.test("valid PNG returns text, blocks and provider name", async () => {
  const res = await handlerWith()(multipartRequest({ image: makePng(100, 100) }));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.text, "Hello world");
  assertEquals(body.provider, "fake");
  assertEquals(body.empty, false);
  // The fake provider returns no bounding boxes, so layout is unavailable.
  assertEquals(body.warnings, ["layout_unavailable"]);
  assertEquals(body.markdown, "Hello world");
  assertEquals(body.uncertain, []);
});

Deno.test("blank image has empty markdown", async () => {
  const handler = handlerWith({
    provider: fakeProvider(() =>
      Promise.resolve({ text: "", blocks: [], language: "eng", warnings: [] })
    ),
  });
  const body = await (await handler(multipartRequest({ image: makePng(100, 100) }))).json();
  assertEquals(body.markdown, "");
  assertEquals(body.uncertain, []);
});

Deno.test("valid JPEG is accepted", async () => {
  const res = await handlerWith()(
    multipartRequest({ image: makeJpeg(100, 100), filename: "a.jpg", type: "image/jpeg" }),
  );
  assertEquals(res.status, 200);
});

Deno.test("blank image is a success with empty=true and a warning", async () => {
  const handler = handlerWith({
    provider: fakeProvider(() =>
      Promise.resolve({ text: "", blocks: [], language: "eng", warnings: [] })
    ),
  });
  const res = await handler(multipartRequest({ image: makePng(100, 100) }));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.empty, true);
  assertEquals(body.warnings, ["no_text_detected"]);
});

Deno.test("OPTIONS preflight returns 204 with CORS headers", async () => {
  const res = await handlerWith()(
    new Request("http://localhost/functions/v1/ocr", { method: "OPTIONS" }),
  );
  assertEquals(res.status, 204);
  assertEquals(res.headers.get("Access-Control-Allow-Origin"), "*");
});

Deno.test("non-POST methods are rejected with 405", async () => {
  const res = await handlerWith()(new Request("http://localhost/functions/v1/ocr"));
  assertEquals(res.status, 405);
  assertEquals(await errorCode(res), "method_not_allowed");
});

Deno.test("missing or invalid token is rejected with 401", async () => {
  const handler = handlerWith();
  const none = await handler(multipartRequest({ image: makePng(10, 10) }, {}));
  assertEquals(none.status, 401);
  const bad = await handler(
    multipartRequest({ image: makePng(10, 10) }, { Authorization: "Bearer nope" }),
  );
  assertEquals(bad.status, 401);
  assertEquals(await errorCode(bad), "unauthorized");
});

Deno.test("auth is checked before the provider is called", async () => {
  let called = false;
  const handler = handlerWith({
    provider: fakeProvider(() => {
      called = true;
      return Promise.resolve(OK_RESULT);
    }),
  });
  await handler(multipartRequest({ image: makePng(10, 10) }, {}));
  assertEquals(called, false);
});

Deno.test("authentication misconfiguration returns 500 server_misconfigured", async () => {
  const handler = handlerWith({
    authenticate: () => Promise.reject(new Error("missing env")),
  });
  const res = await handler(multipartRequest({ image: makePng(10, 10) }));
  assertEquals(res.status, 500);
  assertEquals(await errorCode(res), "server_misconfigured");
});

Deno.test("missing provider secret returns 503 without details", async () => {
  const res = await handlerWith({ provider: null })(
    multipartRequest({ image: makePng(10, 10) }),
  );
  assertEquals(res.status, 503);
  assertEquals(await errorCode(res), "ocr_not_configured");
});

Deno.test("non-multipart body is rejected with 415", async () => {
  const res = await handlerWith()(
    new Request("http://localhost/functions/v1/ocr", {
      method: "POST",
      headers: { Authorization: "Bearer test-token", "Content-Type": "application/json" },
      body: "{}",
    }),
  );
  assertEquals(res.status, 415);
  assertEquals(await errorCode(res), "unsupported_media_type");
});

Deno.test("missing image field is rejected with 400", async () => {
  const res = await handlerWith()(multipartRequest({ language: "eng" }));
  assertEquals(res.status, 400);
  assertEquals(await errorCode(res), "missing_image");
});

Deno.test("empty file is rejected with 400", async () => {
  const res = await handlerWith()(multipartRequest({ image: new Uint8Array(0) }));
  // An empty upload may surface as a missing field or an empty file; both are 400.
  assertEquals(res.status, 400);
});

Deno.test("GIF renamed to .png is rejected as unsupported by content", async () => {
  const res = await handlerWith()(
    multipartRequest({ image: makeGif(), filename: "fake.png", type: "image/png" }),
  );
  assertEquals(res.status, 415);
  assertEquals(await errorCode(res), "unsupported_image_type");
});

Deno.test("truncated PNG is rejected as corrupt", async () => {
  const png = makePng(100, 100);
  const res = await handlerWith()(multipartRequest({ image: png.slice(0, png.length - 12) }));
  assertEquals(res.status, 400);
  assertEquals(await errorCode(res), "corrupt_image");
});

Deno.test("oversized file is rejected with 413", async () => {
  const handler = handlerWith({
    limits: { maxBytes: 50, maxPixels: 1_000_000, timeoutMs: 200 },
  });
  const res = await handler(multipartRequest({ image: makePng(10, 10) }));
  assertEquals(res.status, 413);
  assertEquals(await errorCode(res), "image_too_large");
});

Deno.test("too many pixels is rejected with 413", async () => {
  const res = await handlerWith()(multipartRequest({ image: makePng(5000, 5000) }));
  assertEquals(res.status, 413);
  assertEquals(await errorCode(res), "image_dimensions_too_large");
});

Deno.test("invalid language code is rejected with 400", async () => {
  const res = await handlerWith()(
    multipartRequest({ image: makePng(10, 10), language: "english; drop" }),
  );
  assertEquals(res.status, 400);
  assertEquals(await errorCode(res), "invalid_language");
});

Deno.test("provider failure returns 502 and leaks nothing", async () => {
  const handler = handlerWith({
    provider: fakeProvider(() =>
      Promise.reject(new OcrProviderError("provider_error", "secret-detail-123"))
    ),
  });
  const res = await handler(multipartRequest({ image: makePng(10, 10) }));
  assertEquals(res.status, 502);
  const text = await res.text();
  assertEquals(text.includes("secret-detail-123"), false);
});

Deno.test("provider timeout returns 504", async () => {
  const handler = handlerWith({
    limits: { maxBytes: 1000 * 1000, maxPixels: 1_000_000, timeoutMs: 20 },
    provider: fakeProvider((signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () =>
          reject(new OcrProviderError("provider_timeout", "timed out")));
      })
    ),
  });
  const res = await handler(multipartRequest({ image: makePng(10, 10) }));
  assertEquals(res.status, 504);
  assertEquals(await errorCode(res), "provider_timeout");
});

Deno.test("unexpected errors return a generic 500", async () => {
  const handler = handlerWith({
    provider: fakeProvider(() => Promise.reject(new Error("db password is hunter2"))),
  });
  const res = await handler(multipartRequest({ image: makePng(10, 10) }));
  assertEquals(res.status, 500);
  assertEquals((await res.text()).includes("hunter2"), false);
});
