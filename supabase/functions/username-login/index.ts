import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return new Response("Server configuration incomplete", { status: 500, headers: corsHeaders });
  }

  const body = await request.json().catch(() => ({}));
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[a-z0-9_]{3,24}$/.test(username) || password.length < 8) {
    return new Response("Invalid username or password", { status: 400, headers: corsHeaders });
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (profileError || !profile) {
    await admin.rpc("record_auth_attempt", {
      attempt_email: username,
      attempt_success: false,
    });
    return new Response("Invalid username or password", { status: 401, headers: corsHeaders });
  }

  const { data: authUser, error: userError } = await admin.auth.admin.getUserById(profile.id);
  const email = authUser.user?.email;
  if (userError || !email || !authUser.user?.email_confirmed_at) {
    await admin.rpc("record_auth_attempt", {
      attempt_email: username,
      attempt_success: false,
    });
    return new Response("Invalid username or password", { status: 401, headers: corsHeaders });
  }

  const userClient = createClient(supabaseUrl, anonKey);
  const { data: result, error } = await userClient.auth.signInWithPassword({ email, password });
  if (error || !result.session) {
    await admin.rpc("record_auth_attempt", {
      attempt_email: username,
      attempt_success: false,
    });
    return new Response("Invalid username or password", { status: 401, headers: corsHeaders });
  }

  await admin.rpc("record_auth_attempt", {
    attempt_email: username,
    attempt_success: true,
  });

  return new Response(JSON.stringify({
    access_token: result.session.access_token,
    refresh_token: result.session.refresh_token,
  }), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...corsHeaders,
    },
  });
});
