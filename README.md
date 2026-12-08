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
  * `public.documents` table (title + Markdown content, `folder_id`, `template`, `updated_at`) owned by `auth.users(id)` through `owner_id`, with Row-Level Security so users can only read and change their own documents.
  * `public.folders` table for organizing documents. Folders can sit inside other folders (`parent_id`), and each document can sit in one folder (`documents.folder_id`, or `null` for the top level). Foreign keys require a document's folder and a folder's parent to have the same owner, and a trigger stops a folder from being moved inside itself.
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