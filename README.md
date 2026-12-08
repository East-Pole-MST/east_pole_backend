# Supabase Setup & Developer Guide (east_pole_backend)

This document goes over the setup steps for the **East Pole** backend.

## 1. Project Overview

* **Supabase Organization:** `East Pole`
* **Project Name:** `east-pole-dev`
* **Auth Configuration:**
  * Email sign-in enabled
* **Storage:**
  * Private bucket: `attachments`, for images users upload. Each user can upload, list, read and delete only files inside a folder named with their user id. The bucket accepts PNG, JPEG, WebP and GIF up to 5 MB, and no SVG, because SVG files can carry scripts. The app keeps background images under `<user id>/backgrounds/` and images placed in a document's text under `<user id>/images/`, and shows them through signed URLs. A document's Markdown refers to an image as `![name](upload:<path>)`, which doesn't expire; the frontend swaps it for a signed URL when it shows the image.
  * Removing an image from a document's text, or deleting the document, leaves the file in storage.
  * Storage files are not removed when an account is deleted. Delete a user's files (Storage → `attachments` → their folder) before deleting the user, or they stay behind.
* **Baseline Schema & RLS:**
  * `public.profiles` table linked to `auth.users(id)` with Row-Level Security enabled (`SELECT`, `INSERT`, and `UPDATE` restricted to `auth.uid() = id`).
  * `public.documents` table (title + Markdown content, `folder_id`, `template`, `updated_at`) owned by `auth.users(id)` through `owner_id`, with Row-Level Security so users can only read and change their own documents.
  * `public.folders` table for organizing documents. Folders can sit inside other folders (`parent_id`), and each document can sit in one folder (`documents.folder_id`, or `null` for the top level). Foreign keys require a document's folder and a folder's parent to have the same owner, and a trigger stops a folder from being moved inside itself.
  * `documents.starred_at`: when the user starred the document, or `null`. Starred documents appear as shortcuts in the sidebar's **Starred** group without leaving their folder. Until the published frontend uses it, a trigger keeps the older `documents.bookmarked_at` equal to it (see `20261208150753_star_documents.sql`); a later migration drops `bookmarked_at`.
  * `public.bookmarks`: named spots inside a document (a character offset plus the text around it, so a bookmark is found again after edits, and a label of up to 20 characters in the app). A composite foreign key ties each bookmark to a document with the same owner, and bookmarks are deleted with their document. Row-Level Security limits them to their owner.
  * `documents.background_image`: the photo behind the document. `stock:<id>` is an example photo that ships with the frontend, `upload:<path>` is one of the owner's images in `attachments`, and `null` is none. A check constraint enforces the format and requires an upload path to be inside the document owner's own folder.
  * `public.delete_folder(target_folder_id)` deletes a folder and moves its documents and subfolders up into the folder that contained it, in one transaction. Documents are never deleted with a folder. The frontend calls it with `supabase.rpc('delete_folder', { target_folder_id })`.
* **Onboarding:** every new account gets a "Welcome to East Pole" document from the `onboarding` Edge Function. See [Onboarding document](#onboarding-document).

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
* This project doesn't give the API roles access to new tables automatically. In the same migration that creates a table, grant access to the roles that need it (for example `grant select, insert, update, delete on table public.<name> to authenticated, service_role;`). Without that, every request fails with "permission denied for table", even with correct RLS policies. `public.profiles` has no grants yet, so add them before the app uses it.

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

## Onboarding document

When someone creates an account, they get a "Welcome to East Pole" document in `public.documents` that shows them how the app works.

1. The trigger `on_auth_user_created_request_onboarding` on `auth.users` runs when the account is created. It sends `POST /functions/v1/onboarding` with `{ "user_id": "<new user's id>" }` through `pg_net`.
2. The `onboarding` Edge Function (`supabase/functions/onboarding/`) writes the document from `template.ts`.

Sign-up never waits on this or fails because of it. If the call can't be made, Postgres logs a warning starting with `onboarding:` and the account is created anyway.

The function only accepts the project's **secret** API key (`sb_secret_...`) in the `apikey` header, so it can't be called from the browser. Calling it twice for the same user is safe: the second call returns the existing document (`"created": false`) instead of making a copy.

### One-time setup per environment

The trigger reads the function's address and key from Vault. Until both secrets exist, new accounts get no onboarding document. Run this once in **SQL Editor** (hosted project) or in Studio at `http://127.0.0.1:54323` (local):

```sql
select vault.create_secret('https://etxeifqfutrckgnxuoak.supabase.co', 'project_url');
select vault.create_secret('<default secret key, sb_secret_...>', 'functions_secret_key');
```

* Hosted: the secret key is under **Project Settings → API Keys**.
* Local: use `http://host.docker.internal:54321` as `project_url`, because the request comes from inside the database container. The local secret key is shown by `npx supabase status`.
* To change a value later: `select vault.update_secret((select id from vault.secrets where name = 'project_url'), '<new value>');`

### Changing the document

Edit `supabase/functions/onboarding/template.ts` and merge to `main`; CD redeploys the function. Only accounts created after that get the new text. Existing documents are not rewritten.

### Giving an existing account the document

Accounts created before this was set up don't have it. Find the user's id under **Authentication → Users**, then from `east_pole_backend` in PowerShell (with `.env` populated):

```powershell
$key = ((Get-Content .env | Where-Object { $_ -match '^SUPABASE_SERVICE_ROLE_KEY=' }) -replace '^SUPABASE_SERVICE_ROLE_KEY=', '').Trim().Trim('"').Trim("'"); curl.exe -X POST "https://etxeifqfutrckgnxuoak.supabase.co/functions/v1/onboarding" -H "apikey: $key" -H "Content-Type: application/json" -d '{\"user_id\":\"<user id>\"}'
```

Expected response: `{"created":true,"document":{"id":"...","title":"Welcome to East Pole"}}` (HTTP 201). A second call returns `"created":false` with the same document.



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
npx supabase db reset                                     # replay every migration locally
npx supabase db push --include-all --dry-run --remote     # show what CD would apply
```

*Never push migrations to the shared project from a feature branch. `main` is the only
branch that deploys: merging a PR runs `supabase db push` in `deploy.yml`. A migration
pushed from a branch reaches the shared database before review, and the next `main`
deploy then collides with it — which is exactly what happened with `public.documents`.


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
deno test --allow-read --config supabase/functions/ocr/deno.json supabase/functions/_shared supabase/functions/ocr
deno check --config supabase/functions/ocr/deno.json supabase/functions/ocr/index.ts
deno lint supabase/functions
```

(`--config` loads the function's import map; `--allow-read` lets the fixture test read the sample images.)

### Try it with only a git clone (no download, no account)

Needs only [Deno 2](https://deno.com). Sample images are in `supabase/functions/_shared/ocr/fixtures/`: `sample.png` (clean printed text), `sample_photo.jpg` (a simulated phone photo with tilt, uneven light and noise, containing a heading, a paragraph and a bullet list; regenerate with `make_sample_photo.py`) and `sample_blank.png` (no text). Without a key it uses OCR.space's public demo key (shared and rate limited); a key in your environment or in the repo's `.env` is used first. Images are sent to OCR.space, so do not use private documents. The sign-in check is replaced locally only; everything else is the real handler and the real OCR call.

```powershell
# Prints the recognized text for the three bundled samples (add an image path to try your own)
deno task --config supabase/functions/ocr/deno.json smoke

# Opens a small page at http://127.0.0.1:8787 where you pick an image and see the result
deno task --config supabase/functions/ocr/deno.json demo
```

### Real smoke test (deployed function)

With the function running locally or deployed, and a signed-in user's access token in `$token`:

```powershell
curl.exe -X POST "$env:SUPABASE_URL/functions/v1/ocr" -H "Authorization: Bearer $token" -H "apikey: $env:SUPABASE_ANON_KEY" -F "image=@sample.png;type=image/png" -F "language=eng"
```

Expected: HTTP 200 and the text from the image in `text`.

## Authenticated Document Integration

The `documents` Edge Function provides authenticated document CRUD operations through PostgreSQL.

### Endpoint

`POST /functions/v1/documents`

Requests require a valid user access token.

| Action | Required fields |
|---|---|
| list | action |
| get | action, id |
| create | action, title, content |
| update | action, id, title, content |
| delete | action, id |

Successful responses return `success: true` and a data field. Failed responses return `success: false` and an error message.

HTTP status codes include 200 for successful operations, 201 for creation, 400 for invalid input, 401 for authentication failure, 404 for missing or inaccessible documents, 405 for unsupported methods, and 500 for backend errors.

The function validates the authenticated user and uses a user-scoped Supabase client. Database RLS policies restrict CRUD operations to the document owner.

Documents belong to a user through `documents.owner_id`, and the function reads and writes that column. The frontend may also read and write `documents` directly through PostgREST; Row-Level Security applies either way.

### Local testing

Run:

- `npx supabase start`
- `npx supabase functions serve documents --no-verify-jwt`

Database migrations and Edge Functions are deployed through the existing GitHub Actions workflow after approved changes are merged into main.
