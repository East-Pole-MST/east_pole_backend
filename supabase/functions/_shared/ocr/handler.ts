// Request handler for POST /functions/v1/ocr (ticket #5).
// Dependencies are injected so the whole flow can be tested without a network,
// a Supabase project, or a real OCR provider.
//
// Privacy: this module never logs image bytes or recognized text.

import {
  DEFAULT_LIMITS,
  type OcrLimits,
  type OcrProvider,
  OcrProviderError,
  type OcrResponseBody,
} from "./types.ts";
import { formatMarkdown } from "./markdown.ts";
import { inspectImage } from "./validate.ts";

export interface AuthenticatedUser {
  userId: string;
}

export interface OcrHandlerDeps {
  /** Returns the user for a valid session token, or null. May throw if misconfigured. */
  authenticate(req: Request): Promise<AuthenticatedUser | null>;
  /** Null when no OCR provider is configured (missing secret). */
  provider: OcrProvider | null;
  limits?: OcrLimits;
}

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Max-Age": "86400",
};

// Multipart framing adds a little to the image size.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function errorResponse(
  status: number,
  code: string,
  message: string,
): Response {
  return json(status, { error: { code, message } });
}

export function createOcrHandler(
  deps: OcrHandlerDeps,
): (req: Request) => Promise<Response> {
  const limits = deps.limits ?? DEFAULT_LIMITS;

  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (req.method !== "POST") {
      return errorResponse(405, "method_not_allowed", "Use POST.");
    }

    // 1. Authentication comes before anything else is read from the request.
    let user: AuthenticatedUser | null;
    try {
      user = await deps.authenticate(req);
    } catch {
      return errorResponse(
        500,
        "server_misconfigured",
        "Authentication is not configured on the server.",
      );
    }
    if (!user) {
      return errorResponse(401, "unauthorized", "Sign in to use OCR.");
    }

    if (!deps.provider) {
      return errorResponse(
        503,
        "ocr_not_configured",
        "The OCR provider is not configured on the server.",
      );
    }

    // 2. Cheap request-level checks before reading the body.
    const contentType = req.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
      return errorResponse(
        415,
        "unsupported_media_type",
        "Send the image as multipart/form-data in the 'image' field.",
      );
    }
    const declaredLength = Number(req.headers.get("content-length") ?? "0");
    if (
      Number.isFinite(declaredLength) &&
      declaredLength > limits.maxBytes + MULTIPART_OVERHEAD_BYTES
    ) {
      return errorResponse(
        413,
        "image_too_large",
        `Images must be ${limits.maxBytes} bytes or smaller.`,
      );
    }

    // 3. Read and validate the image.
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return errorResponse(400, "invalid_request", "Could not read the form data.");
    }

    const image = form.get("image");
    if (!(image instanceof File)) {
      return errorResponse(400, "missing_image", "Attach an image in the 'image' field.");
    }
    if (image.size === 0) {
      return errorResponse(400, "empty_file", "The uploaded file is empty.");
    }
    if (image.size > limits.maxBytes) {
      return errorResponse(
        413,
        "image_too_large",
        `Images must be ${limits.maxBytes} bytes or smaller.`,
      );
    }

    const languageField = form.get("language");
    const language = typeof languageField === "string" && languageField !== ""
      ? languageField
      : "eng";
    if (!/^[a-z]{3}$/.test(language)) {
      return errorResponse(
        400,
        "invalid_language",
        "language must be a three-letter code such as 'eng'.",
      );
    }

    const bytes = new Uint8Array(await image.arrayBuffer());
    const info = inspectImage(bytes);
    if (!info) {
      // Distinguish "not a PNG/JPEG at all" from "a PNG/JPEG that is broken".
      const looksLikeSupported = bytes.length >= 3 &&
        ((bytes[0] === 0x89 && bytes[1] === 0x50) ||
          (bytes[0] === 0xff && bytes[1] === 0xd8));
      return looksLikeSupported
        ? errorResponse(400, "corrupt_image", "The image file is corrupt or incomplete.")
        : errorResponse(
          415,
          "unsupported_image_type",
          "Only PNG and JPEG images are supported.",
        );
    }
    if (info.width * info.height > limits.maxPixels) {
      return errorResponse(
        413,
        "image_dimensions_too_large",
        `Images must be ${limits.maxPixels} pixels or fewer (width x height).`,
      );
    }

    // 4. Call the provider with a timeout.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limits.timeoutMs);
    try {
      const result = await deps.provider.recognize({
        bytes,
        mimeType: info.mimeType,
        language,
        signal: controller.signal,
      });

      const empty = result.text.trim() === "";
      const warnings = [...result.warnings];
      if (empty) warnings.push("no_text_detected");

      const formatted = formatMarkdown({ text: result.text, blocks: result.blocks });
      for (const w of formatted.warnings) {
        if (!warnings.includes(w)) warnings.push(w);
      }

      const body: OcrResponseBody = {
        text: result.text,
        blocks: result.blocks,
        language: result.language,
        provider: deps.provider.name,
        empty,
        warnings,
        markdown: formatted.markdown,
        uncertain: formatted.uncertain,
      };
      return json(200, body);
    } catch (error) {
      if (error instanceof OcrProviderError) {
        // Log only the code and the safe message, never image data or text.
        console.error(`ocr provider failure: ${error.code}`);
        if (error.code === "provider_timeout") {
          return errorResponse(504, error.code, "The OCR provider timed out. Try again.");
        }
        return errorResponse(
          502,
          error.code,
          "The OCR provider failed to process the image. Try again later.",
        );
      }
      console.error("ocr unexpected failure");
      return errorResponse(500, "internal_error", "Unexpected server error.");
    } finally {
      clearTimeout(timer);
    }
  };
}
