// POST /functions/v1/ocr  (ticket #5)
//
// Authenticated image-to-text endpoint. Accepts one PNG or JPEG per request as
// multipart/form-data (field "image", optional field "language", default "eng").
// The image is validated, then forwarded to the configured OCR provider.
// See README.md ("OCR service") for the full contract and setup.

import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import {
  type AuthenticatedUser,
  createOcrHandler,
} from "../_shared/ocr/handler.ts";
import { createOcrSpaceProvider } from "../_shared/ocr/providers/ocrspace.ts";
import { DEFAULT_LIMITS, type OcrLimits } from "../_shared/ocr/types.ts";

function readPositiveInt(name: string, fallback: number): number {
  const raw = Deno.env.get(name);
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

const limits: OcrLimits = {
  maxBytes: readPositiveInt("OCR_MAX_BYTES", DEFAULT_LIMITS.maxBytes),
  maxPixels: readPositiveInt("OCR_MAX_PIXELS", DEFAULT_LIMITS.maxPixels),
  timeoutMs: readPositiveInt("OCR_TIMEOUT_MS", DEFAULT_LIMITS.timeoutMs),
};

// Provider secret lives only in the server environment (Supabase secrets / .env).
const apiKey = Deno.env.get("OCR_SPACE_API_KEY");
const provider = apiKey ? createOcrSpaceProvider({ apiKey }) : null;

async function authenticate(req: Request): Promise<AuthenticatedUser | null> {
  const match = /^Bearer\s+(.+)$/i.exec(req.headers.get("Authorization") ?? "");
  if (!match) return null;

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) {
    throw new Error("Supabase environment is not configured");
  }

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(match[1]);
  if (error || !data.user) return null;
  return { userId: data.user.id };
}

Deno.serve(createOcrHandler({ authenticate, provider, limits }));
