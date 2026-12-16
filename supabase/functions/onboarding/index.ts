// Server-to-server only (secret key). Idempotent per user.

import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { ONBOARDING_TEMPLATE } from "./template.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    // ON CONFLICT DO NOTHING: returns a row only when it wrote one.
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

