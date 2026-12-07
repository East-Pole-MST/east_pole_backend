# Supabase Setup & Developer Guide (east_pole_backend)

This document goes over the setup steps for the **East Pole** backend.

## 1. Project Overview

* **Supabase Organization:** `East Pole`
* **Project Name:** `east-pole-dev`
* **Auth Configuration:**
  * Email sign-in enabled
* **Storage:**
  * Private bucket: `attachments` (scoped by user UUID folder via RLS)
* **Baseline Schema & RLS:**
  * `public.profiles` table linked to `auth.users(id)` with Row-Level Security enabled (`SELECT`, `INSERT`, and `UPDATE` restricted to `auth.uid() = id`).

## 2. Teammate Onboarding & Local Environment Setup

### Step 1: Create Your Local `.env` File
1. Copy `.env.example` to `.env` in the root of `east_pole_backend`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Populate `.env` using the credentials pinned in the private team Discord channel (or retrieve them from "Supabase Dashboard → Project Settings → API Keys" if have access)

### Step 2: Link the Supabase CLI (Optional — Needed for Migrations & Edge Functions)
1. Log in to your Supabase account via CLI:
   ```powershell
   npx supabase login
   ```
2. Link your local repo to the hosted project (enter `SUPABASE_DB_PASSWORD` when prompted):
   ```powershell
   npx supabase link --project-ref etxeifqfutrckgnxuoak
   ```

## 3. Credential & Security Rules

* Never commit `.env` or secrets to Git. `.env` is ignored via `.gitignore`. 
* Always enable Row-Level Security (RLS) on any new table created in the public schema.

## 4. Verification Steps

### Verify Database & RLS
1. Open the Supabase Dashboard → **Table Editor → `profiles`** and confirm RLS is active (`3` policies enabled).
2. Open **SQL Editor → New query** and run:
   ```sql
   select now();
   select * from public.profiles;
   ```
   Confirm both queries succeed without errors.

### Verify the `health` Edge Function
From `east_pole_backend` in PowerShell (with `.env` populated), run:

```powershell
$key = ((Get-Content .env | Where-Object { $_ -match '^SUPABASE_ANON_KEY=' }) -replace '^SUPABASE_ANON_KEY=', '').Trim().Trim('"').Trim("'"); curl.exe -X POST "https://etxeifqfutrckgnxuoak.supabase.co/functions/v1/health" -H "Authorization: Bearer $key" -H "apikey: $key" -H "Content-Type: application/json" -d '{\"name\":\"Functions\"}'
```

Expected response: {"message":"Hello Functions!"}



## Local Development & Submodule Workflow

### 1. Cloning with the Backend Submodule
From a fresh clone of the parent repository:
```powershell
git clone --recurse-submodules [https://github.com/East-Pole-MST/east_pole_project.git](https://github.com/East-Pole-MST/east_pole_project.git)
# Or if already cloned:
git submodule update --init --recursive
```

### 2. Local Environment Setup
```powershell
cd east_pole_backend
Copy-Item .env.example .env
# Fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_DB_PASSWORD
npx supabase login
npx supabase link --project-ref etxeifqfutrckgnxuoak
```

### 3. Creating, Modifying, and Testing Edge Functions Locally
Create a new Edge Function:
```powershell
npx supabase functions new <function-name>
```

Run functions locally (requires Docker Desktop):
```powershell
npx supabase start
npx supabase functions serve --env-file .env
```

Invoke a local function in another PowerShell window:
```powershell
$key = ((Get-Content .env \vert{} Where-Object {$_ -match '^SUPABASE_ANON_KEY=' }) -replace '^SUPABASE_ANON_KEY=', '').Trim().Trim('"').Trim("'")
curl.exe -X POST "[http://127.0.0.1:54321/functions/v1/health](http://127.0.0.1:54321/functions/v1/health)" -H "Authorization: Bearer $key" -H "apikey: $key" -H "Content-Type: application/json" -d '{\"name\":\"LocalTest\"}'
```

Deploy a function to the linked Supabase project:
```powershell
npx supabase functions deploy health --no-verify-jwt
```

### 4. Creating Database Migrations
```powershell
npx supabase migration new <descriptive_name>
# Edit the generated SQL file in supabase/migrations/
npx supabase db push --remote
```

*(Note: Adding `--remote` is for a no-Docker workflow)


## CI/CD Pipeline & Deployment

### How Automation Works
- **Pull Requests (`ci.yml`):** Opening or updating a pull request runs **CI - Validate Backend**, which validates SQL migration filenames/contents and runs `deno check` and `deno lint` on Edge Functions. Branch protection requires this check to pass and code review to be satisfied before merging. While prerequisite stacked PRs are still unmerged, PRs can target their parent feature branch first and merge into `main` once earlier PRs land.
- **Merges to `main` (`deploy.yml`):** Merging a PR into `main` runs **CD - Deploy Backend to Supabase**, which links the Supabase project (`east-pole-dev`), pushes pending database migrations, and deploys Edge Functions automatically.

### Required GitHub Secrets
`SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_ID`, and `SUPABASE_DB_PASSWORD` are configured under **Settings → Secrets and variables → Actions → Repository secrets**.

### Troubleshooting & Recovery
1. **Inspect failed workflow logs:** Go to the **Actions** tab on GitHub, open the failed workflow run, and expand the failed step to read the exact error output.
2. **Fix forward via PR:** Create a branch from `main` (or the active stacked base branch), fix the migration SQL, Edge Function code, or workflow step, open a PR, let CI pass, and merge.
3. **Repair out-of-sync migration history:** If remote migration state diverges from local migrations, check remote status and repair history with the Supabase CLI:
   ```powershell
   npx supabase migration list --remote
   npx supabase migration repair
   ```

### Updating Parent Repo Submodule
```powershell
# From the root of your local east_pole_project parent repository
git submodule update --remote east_pole_backend
git add east_pole_backend
git commit -m "Update east_pole_backend submodule to latest main"
git push
```


## OCR Service (Edge Function `ocr`)

Image-to-text endpoint for the editor's "import image" feature (ticket #5). Convert-to-Markdown is added on top in ticket #6; this function returns raw text plus layout data.

### Engine selection and data handling

| Item | Decision |
|---|---|
| Engine | [OCR.space](https://ocr.space/ocrapi) hosted API (engine 2), used through a replaceable adapter. No model training. |
| Where it runs | OCR.space's servers. The Edge Function only validates the request and forwards it, so no CPU-heavy OCR runs inside Supabase. |
| Cost | Free tier (free API key, no payment method). Free-tier limits: 1 MB per image and a rate limit, so the default `OCR_MAX_BYTES` is 1,000,000. **Do not upgrade to a paid plan without team approval.** |
| Data handling | Uploaded images are sent to a third party (OCR.space). Do not use screenshots of private or sensitive documents. The API key stays in the server environment. The function never logs image bytes or recognized text. |
| Swapping engines | Implement `OcrProvider` (`supabase/functions/_shared/ocr/types.ts`) in a new file under `_shared/ocr/providers/` and select it in `functions/ocr/index.ts`. The handler, validation and tests do not change. |

### API contract

`POST /functions/v1/ocr`

* Headers: `Authorization: Bearer <user access token>` (a signed-in user's session token; the publishable key alone is rejected).
* Body: `multipart/form-data`
  * `image` (required): one PNG or JPEG, at most `OCR_MAX_BYTES` bytes and `OCR_MAX_PIXELS` pixels (width x height).
  * `language` (optional): three-letter code, default `eng`.

Success `200`:

```json
{
  "text": "Meeting Notes\nBuy milk",
  "blocks": [
    { "text": "Meeting Notes", "bbox": { "left": 10, "top": 10, "width": 150, "height": 20 }, "confidence": null }
  ],
  "language": "eng",
  "provider": "ocrspace",
  "empty": false,
  "warnings": [],
  "markdown": "Meeting Notes

Buy milk",
  "uncertain": []
}
```

* A valid image with no text returns `200` with `"text": ""`, `"empty": true` and the warning `no_text_detected`. This is not an error.
* Other warnings: `partial_result`, `image_was_rotated`.
* `confidence` is `null` when the engine does not report it (OCR.space does not).
* `bbox` values are pixels in the source image.

### Structured Markdown (`markdown`, `uncertain`)

`markdown` is built by `_shared/ocr/markdown.ts`, a pure deterministic formatter (no AI, no network), so the same OCR output always gives the same Markdown.

* Lines close together form one paragraph; a larger vertical gap starts a new one.
* A short line much taller than typical becomes a heading (`#`, `##` or `###`).
* Two or more consecutive bullet (`-`, `*`, bullet dot) or numbered (`1.`) lines become a list; a single marker-like line stays plain text.
* Markdown and HTML control characters in the text are backslash-escaped, so the result renders as literal text and never as raw HTML.
* If the engine returns no layout, the raw text is used with blank lines as paragraph breaks and the warning `layout_unavailable` is added.
* Lines with engine confidence under 0.6 are listed in `uncertain` (`{ text, confidence }`) with the warning `low_confidence_text`; the Markdown itself is not changed. OCR.space does not report confidence, so this stays empty with it.
* A blank image gives `"markdown": ""`.

Errors (`{ "error": { "code": "...", "message": "..." } }`):

| Status | `code` | Meaning |
|---|---|---|
| 400 | `invalid_request`, `missing_image`, `empty_file`, `invalid_language`, `corrupt_image` | Bad form, no image, empty file, bad language, or a truncated/corrupt PNG or JPEG |
| 401 | `unauthorized` | Missing, invalid or expired session token |
| 405 | `method_not_allowed` | Not a POST (OPTIONS is allowed for CORS) |
| 413 | `image_too_large`, `image_dimensions_too_large` | Over the byte or pixel limit |
| 415 | `unsupported_media_type`, `unsupported_image_type` | Not multipart, or the file content is not PNG/JPEG (checked from the bytes, not the file name) |
| 500 | `server_misconfigured`, `internal_error` | Server setup problem or unexpected error (details are never returned) |
| 502 | `provider_error`, `provider_unavailable` | The OCR engine failed or could not be reached |
| 503 | `ocr_not_configured` | `OCR_SPACE_API_KEY` is not set |
| 504 | `provider_timeout` | The engine did not answer within `OCR_TIMEOUT_MS` |

### Setup

1. Get a free key at https://ocr.space/ocrapi/freekey (use a team-owned email, not a personal one).
2. Local: put `OCR_SPACE_API_KEY=<key>` in `.env` (see `.env.example`), then `npx supabase functions serve --env-file .env`.
3. Deployed: `npx supabase secrets set OCR_SPACE_API_KEY=<key>` (or Dashboard -> Edge Functions -> Secrets), then merge to `main` (CD deploys the function) or `npx supabase functions deploy ocr --no-verify-jwt`.
4. Never commit the key. Optional overrides: `OCR_MAX_BYTES`, `OCR_MAX_PIXELS`, `OCR_TIMEOUT_MS`.

### Tests

Unit tests use mocked provider responses (clean printed text, rotated/partial, blank, provider failure, timeout, invalid and corrupt inputs, auth and limit checks), so they need no network or secrets and run in CI:

```powershell
deno test --config supabase/functions/ocr/deno.json supabase/functions/_shared supabase/functions/ocr
deno check --config supabase/functions/ocr/deno.json supabase/functions/ocr/index.ts
deno lint supabase/functions
```

### Real smoke test

With the function running locally or deployed, and a signed-in user's access token in `$token`:

```powershell
curl.exe -X POST "$env:SUPABASE_URL/functions/v1/ocr" -H "Authorization: Bearer $token" -H "apikey: $env:SUPABASE_ANON_KEY" -F "image=@sample.png;type=image/png" -F "language=eng"
```

Expected: HTTP 200 and the text from the image in `text`.
