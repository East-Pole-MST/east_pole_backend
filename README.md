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
