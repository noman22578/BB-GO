import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  const authorization = request.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const ownerEmail = Deno.env.get("OWNER_ADMIN_EMAIL")?.trim().toLowerCase();
  if (!authorization) return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  if (!supabaseUrl || !anonKey || !serviceKey || !ownerEmail) {
    return new Response("Server configuration incomplete", { status: 500, headers: corsHeaders });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: auth, error: authError } = await userClient.auth.getUser();
  if (authError || !auth.user) return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  if (auth.user.email?.toLowerCase() !== ownerEmail || !auth.user.email_confirmed_at) {
    return new Response("Not the verified owner account", { status: 403, headers: corsHeaders });
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: bootstrap, error: bootstrapError } = await admin
    .from("owner_bootstrap")
    .select("owner_user_id,locked_at")
    .eq("id", true)
    .single();
  if (bootstrapError) return new Response("Owner bootstrap unavailable", { status: 500, headers: corsHeaders });
  if (bootstrap.locked_at) {
    if (bootstrap.owner_user_id === auth.user.id) {
      return Response.json({ success: true, alreadyOwner: true }, { headers: corsHeaders });
    }
    return new Response("Owner registration is permanently locked", { status: 409, headers: corsHeaders });
  }

  const { data: claimed, error: claimError } = await admin.rpc("claim_owner_role", {
    target_owner: auth.user.id,
  });
  if (claimError) return new Response("Owner registration failed", { status: 500, headers: corsHeaders });
  if (!claimed) return new Response("Owner registration was claimed by another account", { status: 409, headers: corsHeaders });
  return Response.json({ success: true, alreadyOwner: false }, { headers: corsHeaders });
});
