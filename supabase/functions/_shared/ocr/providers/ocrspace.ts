// OCR.space provider adapter (ticket #5).
// This is the only file that knows about the OCR.space API. To switch engines,
// write another adapter that implements `OcrProvider` and select it in
// `ocr/index.ts`; nothing else changes.
//
// Data handling: the image bytes are sent to https://api.ocr.space. The API key is
// read from the OCR_SPACE_API_KEY secret on the server and never reaches the browser.

import {
  type BoundingBox,
  type OcrBlock,
  OcrProviderError,
  type OcrProvider,
  type OcrProviderRequest,
  type OcrProviderResult,
} from "../types.ts";

const DEFAULT_ENDPOINT = "https://api.ocr.space/parse/image";

interface OcrSpaceWord {
  Left?: number;
  Top?: number;
  Height?: number;
  Width?: number;
}

interface OcrSpaceLine {
  LineText?: string;
  Words?: OcrSpaceWord[];
}

interface OcrSpaceParsedResult {
  ParsedText?: string;
  FileParseExitCode?: number;
  TextOrientation?: string | number;
  TextOverlay?: { Lines?: OcrSpaceLine[] } | null;
}

interface OcrSpaceResponse {
  ParsedResults?: OcrSpaceParsedResult[] | null;
  OCRExitCode?: number;
  IsErroredOnProcessing?: boolean;
}

export interface OcrSpaceOptions {
  apiKey: string;
  endpoint?: string;
  /** Injectable for tests. */
  fetchImpl?: typeof fetch;
}

function unionBox(words: OcrSpaceWord[]): BoundingBox | null {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const w of words) {
    if (
      typeof w.Left !== "number" || typeof w.Top !== "number" ||
      typeof w.Width !== "number" || typeof w.Height !== "number"
    ) {
      continue;
    }
    left = Math.min(left, w.Left);
    top = Math.min(top, w.Top);
    right = Math.max(right, w.Left + w.Width);
    bottom = Math.max(bottom, w.Top + w.Height);
  }
  if (!Number.isFinite(left)) return null;
  return { left, top, width: right - left, height: bottom - top };
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
}

export function createOcrSpaceProvider(options: OcrSpaceOptions): OcrProvider {
  const endpoint = options.endpoint ?? DEFAULT_ENDPOINT;
  const fetchImpl = options.fetchImpl ?? fetch;

  return {
    name: "ocrspace",
    async recognize(request: OcrProviderRequest): Promise<OcrProviderResult> {
      const form = new FormData();
      const copy = request.bytes.slice();
      const extension = request.mimeType === "image/png" ? "png" : "jpg";
      form.append(
        "file",
        new Blob([copy.buffer as ArrayBuffer], { type: request.mimeType }),
        `image.${extension}`,
      );
      form.append("language", request.language);
      form.append("isOverlayRequired", "true");
      form.append("OCREngine", "2");
      form.append("detectOrientation", "true");
      form.append("scale", "true");

      let response: Response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: { apikey: options.apiKey },
          body: form,
          signal: request.signal,
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          throw new OcrProviderError("provider_timeout", "OCR provider timed out");
        }
        throw new OcrProviderError(
          "provider_unavailable",
          "OCR provider could not be reached",
        );
      }

      if (!response.ok) {
        throw new OcrProviderError(
          "provider_error",
          `OCR provider returned HTTP ${response.status}`,
        );
      }

      let body: OcrSpaceResponse;
      try {
        body = await response.json() as OcrSpaceResponse;
      } catch {
        throw new OcrProviderError(
          "provider_error",
          "OCR provider returned an unreadable response",
        );
      }

      if (body.IsErroredOnProcessing || body.OCRExitCode === 3 || body.OCRExitCode === 4) {
        // OCR.space reports unreadable images as an error with exit code 3.
        // The provider's own message is deliberately not forwarded.
        throw new OcrProviderError(
          "provider_error",
          `OCR provider failed (exit code ${body.OCRExitCode ?? "unknown"})`,
        );
      }

      const parsed = body.ParsedResults?.[0];
      if (!parsed) {
        throw new OcrProviderError(
          "provider_error",
          "OCR provider returned no results",
        );
      }

      const warnings: string[] = [];
      if (body.OCRExitCode === 2) warnings.push("partial_result");
      const orientation = Number(parsed.TextOrientation ?? 0);
      if (Number.isFinite(orientation) && orientation !== 0) {
        warnings.push("image_was_rotated");
      }

      const blocks: OcrBlock[] = [];
      for (const line of parsed.TextOverlay?.Lines ?? []) {
        const text = (line.LineText ?? "").trim();
        if (text === "") continue;
        blocks.push({
          text,
          bbox: unionBox(line.Words ?? []),
          confidence: null,
        });
      }

      return {
        text: normalizeNewlines(parsed.ParsedText ?? ""),
        blocks,
        language: request.language,
        warnings,
      };
    },
  };
}
