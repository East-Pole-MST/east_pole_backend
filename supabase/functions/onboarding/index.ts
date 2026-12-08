// Creates the "Welcome to East Pole" onboarding document for an account.
//
// Server-to-server only: it needs the project's secret API key, so never call
// it from the browser. The database calls it when someone signs up (trigger
// on_auth_user_created_request_onboarding), and you can call it yourself to
// give an existing account the document.
//
//   POST /functions/v1/onboarding
//   apikey: sb_secret_...
//   { "user_id": "<auth.users id>" }
//
//   201 { "created": true,  "document": { "id", "title" } }  document written
//   200 { "created": false, "document": { "id", "title" } }  user already had it
//   400 bad body · 401 missing or wrong key · 404 no such user · 405 not POST
//
// Calling it again for the same user is safe: it never makes a second copy.

// Setup type definitions for built-in Supabase Runtime APIs
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { ONBOARDING_TEMPLATE } from "./template.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Postgres error code for a foreign key violation: owner_id isn't a real user.
const FOREIGN_KEY_VIOLATION = "23503";

export default {
  fetch: withSupabase({ auth: "secret" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return Response.json(
        { error: "Use POST." },
        { status: 405, headers: { Allow: "POST" } },
      );
    }

    const userId = await readUserId(req);
    if (!userId) {
      return Response.json(
        { error: 'Send a JSON body like { "user_id": "<uuid>" }.' },
        { status: 400 },
      );
    }

    const { key, title, content } = ONBOARDING_TEMPLATE;

    // ignoreDuplicates turns this into INSERT ... ON CONFLICT DO NOTHING on the
    // (owner_id, template) unique key, so it returns a row only when it wrote one.
    const { data: inserted, error: insertError } = await ctx.supabaseAdmin
      .from("documents")
      .upsert(
        { owner_id: userId, template: key, title, content },
        { onConflict: "owner_id,template", ignoreDuplicates: true },
      )
      .select("id, title");

    if (insertError) {
      if (insertError.code === FOREIGN_KEY_VIOLATION) {
        return Response.json(
          { error: `No user with id ${userId}.` },
          { status: 404 },
        );
      }
      console.error("onboarding: could not create document", insertError);
      return Response.json(
        { error: "Could not create the onboarding document." },
        { status: 500 },
      );
    }

    if (inserted.length > 0) {
      return Response.json(
        { created: true, document: inserted[0] },
        { status: 201 },
      );
    }

    const { data: existing, error: selectError } = await ctx.supabaseAdmin
      .from("documents")
      .select("id, title")
      .eq("owner_id", userId)
      .eq("template", key)
      .single();

    if (selectError) {
      console.error("onboarding: could not read existing document", selectError);
      return Response.json(
        { error: "Could not read the onboarding document." },
        { status: 500 },
      );
    }

    return Response.json({ created: false, document: existing });
  }),
};

async function readUserId(req: Request): Promise<string | null> {
  try {
    const body = await req.json();
    const userId = body?.user_id;
    return typeof userId === "string" && UUID_PATTERN.test(userId)
      ? userId
      : null;
  } catch {
    return null;
  }
}

/* To invoke locally (see README, "Onboarding document"):

  1. Run `supabase start` and `supabase functions serve --env-file .env`
  2. Make an HTTP request with the local secret key from `supabase status`:

  curl -i --request POST 'http://127.0.0.1:54321/functions/v1/onboarding' \
    --header 'apikey: sb_secret_...' \
    --header 'Content-Type: application/json' \
    --data '{"user_id":"<auth.users id>"}'

*/
