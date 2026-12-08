// Guards the bundled sample images used by the smoke test and demo: they must stay
// valid PNGs that the service would accept.

import { assertEquals, assertExists } from "@std/assert";
import { FIXTURES } from "./local.ts";
import { inspectImage } from "./validate.ts";

Deno.test("bundled sample images are valid PNGs within the limits", async () => {
  for (const file of [FIXTURES.printed, FIXTURES.blank]) {
    const info = inspectImage(await Deno.readFile(file));
    assertExists(info, `${file} is not a valid PNG`);
    assertEquals(info.mimeType, "image/png");
  }
});
