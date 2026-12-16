import { assertEquals, assertExists } from "@std/assert";
import { FIXTURES } from "./local.ts";
import { inspectImage } from "./validate.ts";

const MAX_BYTES = 1_000_000;

Deno.test("bundled sample PNGs are valid and within the limits", async () => {
  for (const file of [FIXTURES.printed, FIXTURES.blank]) {
    const bytes = await Deno.readFile(file);
    const info = inspectImage(bytes);
    assertExists(info, `${file} is not a valid PNG`);
    assertEquals(info.mimeType, "image/png");
    assertEquals(bytes.length < MAX_BYTES, true);
  }
});

Deno.test("bundled sample photo is a valid JPEG within the limits", async () => {
  const bytes = await Deno.readFile(FIXTURES.photo);
  const info = inspectImage(bytes);
  assertExists(info, "sample_photo.jpg is not a valid JPEG");
  assertEquals(info.mimeType, "image/jpeg");
  assertEquals(bytes.length < MAX_BYTES, true);
});
