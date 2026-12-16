# east_pole_backend Guide

This document goes over the setup steps for the East Pole backend.

## Project Overview

**Supabase Organization:** `East Pole`
**Project Name:** `east-pole-dev`
**Auth Configuration:** Email sign-in enabled
**Onboarding:** every new account has a "Welcome to East Pole" document, which helps orient them. 

## 2. Setup

### Step 1: Create Your Local `.env` File
1. Copy `.env.example` to `.env` in `east_pole_backend` (not a sub-folder though):
   ```powershell
   Copy-Item .env.example .env
   ```
For convenience, this provides you all the .env details you need, as none of these details are "secret" enough to matter. The only thing we haven't provided is an OCR key, but you can run things like normal and it will use a rate-limited version, or you can get a free key and add it to the .env template if you want. 

And as usual, make sure you do `npm install`. You'll be running things from the frontend repo, though. 

### Local Setup (only if offline...in which case you need Docker too, so ideally avoid this)
```powershell
cd east_pole_backend
Copy-Item .env.example .env
# Make sure .env is filled in
npx supabase login
npx supabase link --project-ref etxeifqfutrckgnxuoak
```

## CI/CD

### Automation
- **Pull Requests:** Opening/updating a pull request runs CI validation. 
- **Merges to `main`:** Merging a PR into `main` runs CD

## OCR Stuff

A valid image with no text returns with the warning `no_text_detected`; this isn't an error though. 
Other warnings: `partial_result`, `image_was_rotated`.

### Setup

1. It is possible to get a free key at https://ocr.space/ocrapi/freekey
2. Local: put `OCR_SPACE_API_KEY=<key>` in `.env`

### Tests

```powershell
deno test --allow-read --config supabase/functions/ocr/deno.json supabase/functions/_shared supabase/functions/ocr
deno check --config supabase/functions/ocr/deno.json supabase/functions/ocr/index.ts
deno lint supabase/functions
```

### Local testing

Run:
`npx supabase start`
`npx supabase functions serve documents --no-verify-jwt`
