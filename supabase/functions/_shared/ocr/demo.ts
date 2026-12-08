// Local demo page: pick an image in the browser and see the OCR result.
//
//   deno task --config supabase/functions/ocr/deno.json demo
//   then open http://127.0.0.1:8787
//
// It runs the real OCR handler against the real OCR.space API. Only the sign-in check is
// replaced (there is no Supabase session locally), so it listens on 127.0.0.1 only.
// Do not use private documents: images are sent to OCR.space (third party).

import { createLocalHandler, resolveApiKey } from "./local.ts";

const { key, source } = resolveApiKey();
const handler = createLocalHandler(key);
const PORT = Number(Deno.env.get("PORT") ?? 8787);

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>OCR demo</title>
<style>
 body{font-family:system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem}
 pre{background:#f4f4f5;padding:1rem;border-radius:6px;white-space:pre-wrap}
 img{max-width:100%;border:1px solid #ddd;border-radius:6px}
 .note{color:#555;font-size:.9rem}
</style></head><body>
<h1>OCR demo</h1>
<p class="note">Local demo of the OCR Edge Function (PNG or JPEG, up to 1 MB). Images are sent to OCR.space.</p>
<input id="file" type="file" accept="image/png,image/jpeg">
<button id="go" disabled>Read text</button>
<p id="status" role="status"></p>
<img id="preview" alt="" hidden>
<h2>Text</h2><pre id="text">(nothing yet)</pre>
<h2>Markdown</h2><pre id="markdown">(nothing yet)</pre>
<script>
const f=document.getElementById('file'),go=document.getElementById('go'),st=document.getElementById('status');
f.onchange=()=>{go.disabled=!f.files[0];if(f.files[0]){const i=document.getElementById('preview');i.src=URL.createObjectURL(f.files[0]);i.hidden=false;}};
go.onclick=async()=>{
  go.disabled=true;st.textContent='Reading the image...';
  const form=new FormData();form.append('image',f.files[0]);form.append('language','eng');
  try{
    const res=await fetch('/ocr',{method:'POST',body:form});const body=await res.json();
    if(!res.ok){st.textContent='Error: '+(body.error&&body.error.message||res.status);}
    else{st.textContent=body.empty?'No text was found in that image.':'Done.';
      document.getElementById('text').textContent=body.text||'(empty)';
      document.getElementById('markdown').textContent=('markdown' in body)?(body.markdown||'(empty)'):'(not available on this branch)';}
  }catch(e){st.textContent='Network error: '+e.message;}
  go.disabled=false;
};
</script></body></html>`;

Deno.serve({ hostname: "127.0.0.1", port: PORT }, (req) => {
  const { pathname } = new URL(req.url);
  if (req.method === "GET" && pathname === "/") {
    return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (req.method === "POST" && pathname === "/ocr") {
    const headers = new Headers(req.headers);
    headers.set("Authorization", "Bearer local");
    return handler(new Request(req.url, { method: "POST", headers, body: req.body }));
  }
  return new Response("Not found", { status: 404 });
});
console.log(`OCR key source: ${source}`);
console.log(`Demo running at http://127.0.0.1:${PORT}  (Ctrl+C to stop)`);
