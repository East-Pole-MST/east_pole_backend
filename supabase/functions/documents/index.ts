import { createClient } from "@supabase/supabase-js";

import type {
    Document,
} from "../_shared/generated/frontend/database.ts";

import {
    validateDocumentInput,
    validateDocumentId,
    deserializeDocument,
} from "../_shared/shared/document.js";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
        },
    });
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response(null, {
            status: 204,
            headers: corsHeaders,
        });
    }

    if (req.method !== "POST") {
        return respond({
            success: false,
            error: "Method not allowed",
        }, 405);
    }

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
        return respond({
            success: false,
            error: "Authentication required",
        }, 401);
    }

    try {
        const supabase = createClient(
            Deno.env.get("SUPABASE_URL")!,
            Deno.env.get("SUPABASE_ANON_KEY")!,
            {
                global: {
                    headers: {
                        Authorization: authorization,
                    },
                },
                auth: {
                    persistSession: false,
                    autoRefreshToken: false,
                },
            },
        );

        const token = authorization.slice(7);

        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser(token);

        if (authError || !user) {
            return respond({
                success: false,
                error: "Invalid or expired session",
            }, 401);
        }

        let body;

        try {
            body = await req.json();
        } catch {
            return respond({
                success: false,
                error: "Invalid JSON",
            }, 400);
        }

        if (!body || typeof body !== "object") {
            return respond({
                success: false,
                error: "Invalid request",
            }, 400);
        }

        let id = "";
        let input = { title: "", content: "" };

        try {
            if (
                ["get", "update", "delete"].includes(body.action)
            ) {
                id = validateDocumentId(body.id);
            }

            if (
                ["create", "update"].includes(body.action)
            ) {
                input = validateDocumentInput(body);
            }
        } catch (error) {
            return respond({
                success: false,
                error: error instanceof Error
                    ? error.message
                    : "Invalid input",
            }, 400);
        }

        const table = supabase.from("documents");

        switch (body.action) {
            case "list": {
                const { data, error } = await table
                    .select("*")
                    .eq("owner_id", user.id)
                    .order("updated_at", {
                        ascending: false,
                    });

                if (error) throw error;

                const documents: Document[] =
                    data.map(deserializeDocument);

                return respond({
                    success: true,
                    data: documents,
                });
            }

            case "create": {
                const { data, error } = await table
                    .insert({
                        ...input,
                        owner_id: user.id,
                    })
                    .select()
                    .single();

                if (error) throw error;

                return respond({
                    success: true,
                    data: deserializeDocument(data),
                }, 201);
            }

            case "get": {
                const { data, error } = await table
                    .select("*")
                    .eq("id", id)
                    .eq("owner_id", user.id)
                    .maybeSingle();

                if (error) throw error;

                if (!data) {
                    return respond({
                        success: false,
                        error: "Document not found",
                    }, 404);
                }

                return respond({
                    success: true,
                    data: deserializeDocument(data),
                });
            }

            case "update": {
                const { data, error } = await table
                    .update(input)
                    .eq("id", id)
                    .eq("owner_id", user.id)
                    .select()
                    .maybeSingle();

                if (error) throw error;

                if (!data) {
                    return respond({
                        success: false,
                        error: "Document not found",
                    }, 404);
                }

                return respond({
                    success: true,
                    data: deserializeDocument(data),
                });
            }

            case "delete": {
                const { data, error } = await table
                    .delete()
                    .eq("id", id)
                    .eq("owner_id", user.id)
                    .select("id")
                    .maybeSingle();

                if (error) throw error;

                if (!data) {
                    return respond({
                        success: false,
                        error: "Document not found",
                    }, 404);
                }

                return respond({
                    success: true,
                    data,
                });
            }

            default:
                return respond({
                    success: false,
                    error: "Invalid action",
                }, 400);
        }
    } catch (error) {
        console.error("Document operation failed", error);

        return respond({
            success: false,
            error: "Backend operation failed",
        }, 500);
    }
});