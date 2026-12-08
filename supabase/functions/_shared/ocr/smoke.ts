// Real smoke test: sends the bundled sample images (or the files you name) through the
// real OCR handler to the real OCR.space API and prints the result.
//
//   deno task --config supabase/functions/ocr/deno.json smoke
//   deno task --config supabase/functions/ocr/deno.json smoke path\to\your\image.png
//
// No setup needed: without an OCR_SPACE_API_KEY it uses OCR.space's public demo key.

import { createLocalHandler, FIXTURES, resolveApiKey } from "./local.ts";

const { key, source } = resolveApiKey();
console.log(`OCR key source: ${source}\n`);
const handler = createLocalHandler(key);

async function run(label: string, file: string | URL) {
  const bytes = await Deno.readFile(file);
  const name = String(file).split(/[\\/]/).pop() ?? "image.png";
  const type = /\.jpe?g$/i.test(name) ? "image/jpeg" : "image/png";
  const form = new FormData();
  form.append("image", new File([bytes], name, { type }));
  const res = await handler(
    new Request("http://localhost/ocr", {
      method: "POST",
      headers: { Authorization: "Bearer local" },
      body: form,
    }),
  );
  const body = await res.json();
  console.log(`=== ${label} (${name}): HTTP ${res.status}`);
  if (!res.ok) {
    console.log(JSON.stringify(body, null, 2));
    return false;
  }
  console.log(`empty:    ${body.empty}`);
  console.log(`warnings: ${JSON.stringify(body.warnings)}`);
  console.log(`text:\n${body.text}`);
  if ("markdown" in body) console.log(`\nmarkdown:\n${body.markdown}`);
  console.log("");
  return true;
}

const args = Deno.args;
let ok = true;
if (args.length > 0) {
  for (const file of args) ok = (await run("your image", file)) && ok;
} else {
  ok = (await run("printed text", FIXTURES.printed)) && ok;
  ok = (await run("simulated phone photo (heading, paragraph, bullets)", FIXTURES.photo)) && ok;
  ok = (await run("blank image (expect empty: true)", FIXTURES.blank)) && ok;
}
if (!ok) Deno.exit(1);
