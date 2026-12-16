export type SupportedMimeType = "image/png" | "image/jpeg";

export interface BoundingBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface OcrBlock {
  text: string;
  bbox: BoundingBox | null;
  confidence: number | null;
}

export interface OcrProviderRequest {
  bytes: Uint8Array;
  mimeType: SupportedMimeType;
  language: string;
  signal: AbortSignal;
}

export interface OcrProviderResult {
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

/** Message must be safe to log: no credentials, image data or text. */
export class OcrProviderError extends Error {
  readonly code: OcrProviderErrorCode;

  constructor(code: OcrProviderErrorCode, message: string) {
    super(message);
    this.name = "OcrProviderError";
    this.code = code;
  }
}

export interface OcrResponseBody {
  text: string;
  blocks: OcrBlock[];
  language: string | null;
  provider: string;
  empty: boolean;
  warnings: string[];
  markdown: string;
  uncertain: { text: string; confidence: number }[];
}

export interface OcrLimits {
  maxBytes: number;
  maxPixels: number;
  timeoutMs: number;
}

export const DEFAULT_LIMITS: OcrLimits = {
  // Matches OCR.space's free tier.
  maxBytes: 1_000_000,
  maxPixels: 25_000_000,
  timeoutMs: 25_000,
};
