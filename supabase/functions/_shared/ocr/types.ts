// Shared types for the OCR service (ticket #5).
// The provider interface keeps the OCR engine replaceable: the Edge Function only
// talks to `OcrProvider`, never to a specific vendor.

export type SupportedMimeType = "image/png" | "image/jpeg";

export interface BoundingBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** One recognized line (or block) of text in reading order. */
export interface OcrBlock {
  text: string;
  /** Pixel coordinates in the source image, or null if the provider gives none. */
  bbox: BoundingBox | null;
  /** 0-1, or null if the provider does not report confidence. */
  confidence: number | null;
}

export interface OcrProviderRequest {
  bytes: Uint8Array;
  mimeType: SupportedMimeType;
  /** ISO 639-2 three-letter language code, e.g. "eng". */
  language: string;
  signal: AbortSignal;
}

export interface OcrProviderResult {
  /** Raw recognized text with "\n" line endings. Empty string for a blank image. */
  text: string;
  blocks: OcrBlock[];
  language: string | null;
  warnings: string[];
}

export interface OcrProvider {
  readonly name: string;
  recognize(request: OcrProviderRequest): Promise<OcrProviderResult>;
}

export type OcrProviderErrorCode =
  | "provider_timeout"
  | "provider_unavailable"
  | "provider_error"
  | "provider_rejected_image";

/**
 * Thrown by providers. The message must be safe to log: it must never contain
 * credentials, image contents, or recognized text.
 */
export class OcrProviderError extends Error {
  readonly code: OcrProviderErrorCode;

  constructor(code: OcrProviderErrorCode, message: string) {
    super(message);
    this.name = "OcrProviderError";
    this.code = code;
  }
}

/** Response body returned by POST /functions/v1/ocr on success. */
export interface OcrResponseBody {
  text: string;
  blocks: OcrBlock[];
  language: string | null;
  provider: string;
  /** True when the image was valid but no text was found. */
  empty: boolean;
  warnings: string[];
  /** Structured Markdown built from the recognized text (ticket #6). */
  markdown: string;
  /** Low-confidence segments, reported separately from the Markdown. */
  uncertain: { text: string; confidence: number }[];
}

export interface OcrLimits {
  /** Maximum accepted image size in bytes. */
  maxBytes: number;
  /** Maximum accepted width * height. */
  maxPixels: number;
  /** Provider call timeout in milliseconds. */
  timeoutMs: number;
}

export const DEFAULT_LIMITS: OcrLimits = {
  // 1 MB matches the free tier of the default provider (OCR.space).
  maxBytes: 1_000_000,
  maxPixels: 25_000_000,
  timeoutMs: 25_000,
};
