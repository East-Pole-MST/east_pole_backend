// Local-only helpers for the smoke test and the demo page. Not used by the deployed
// function (`functions/ocr/index.ts` has its own real authentication).
//
// The handler is the real one and the OCR call is real; only the sign-in check is
// replaced, because there is no Supabase session on a laptop.

import { createOcrHandler } from "./handler.ts";
import { createOcrSpaceProvider } from "./providers/ocrspace.ts";

/** OCR.space's public demo key. Shared and rate limited: fine for a quick demo, not for real use. */
export const DEMO_KEY = "helloworld";

/** Repo-root `.env` (gitignored), two levels above `supabase/functions/_shared/ocr/`. */
function readEnvFileKey(): string | undefined {
  try {
    const text = Deno.readTextFileSync(new URL("../../../../.env", import.meta.url));
    const match = text.match(/^\s*OCR_SPACE_API_KEY\s*=\s*"?([^"\r\n#]+?)"?\s*$/m);
    return match?.[1]?.trim() || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Key order: OCR_SPACE_API_KEY from the environment, then from the repo's `.env`,
 * then the public demo key. Returns the key and where it came from (never print the key).
 */
export function resolveApiKey(): { key: string; source: string } {
  const fromEnv = Deno.env.get("OCR_SPACE_API_KEY");
  if (fromEnv) return { key: fromEnv, source: "environment variable" };
  const fromFile = readEnvFileKey();
  if (fromFile) return { key: fromFile, source: ".env file" };
  return { key: DEMO_KEY, source: "OCR.space public demo key (rate limited)" };
}

export function createLocalHandler(apiKey: string) {
  return createOcrHandler({
    authenticate: () => Promise.resolve({ userId: "local-demo" }),
    provider: createOcrSpaceProvider({ apiKey }),
  });
}

export const FIXTURES = {
  printed: new URL("./fixtures/sample.png", import.meta.url),
  // Simulated phone photo (tilt, uneven light, noise); see fixtures/make_sample_photo.py.
  photo: new URL("./fixtures/sample_photo.jpg", import.meta.url),
  blank: new URL("./fixtures/sample_blank.png", import.meta.url),
};
