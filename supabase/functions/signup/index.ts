import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(message: string, status: number) {
  return new Response(message, { status, headers: corsHeaders });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return response("Method not allowed", 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return response("Server configuration incomplete", 500);

  const body = await request.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const displayName = typeof body.display_name === "string" ? body.display_name.trim().slice(0, 60) : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response("Enter a valid email address", 400);
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return response("Username must be 3-24 letters, numbers, or underscores", 400);
  if (password.length < 8 || password.length > 128) return response("Password must be 8-128 characters", 400);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const lock = await admin.rpc("check_auth_lock", { attempt_email: email });
  if (lock.error) return response("Authentication service is temporarily unavailable", 503);
  if (lock.data?.locked) return response("Account temporarily locked for 3 days", 423);

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await userClient.auth.signUp({
    email,
    password,
    options: {
      data: { username, display_name: displayName },
      emailRedirectTo: Deno.env.get("PUBLIC_APP_URL"),
    },
  });

  if (error) {
    const attempt = await admin.rpc("record_auth_attempt", {
      attempt_email: email,
      attempt_success: false,
    });
    if (attempt.error) return response("Authentication service is temporarily unavailable", 503);
    if (attempt.data?.locked) return response("Account temporarily locked for 3 days", 423);
    return response("Could not create an account with those details", 400);
  }

  const attempt = await admin.rpc("record_auth_attempt", {
    attempt_email: email,
    attempt_success: true,
  });
  if (attempt.error) return response("Account was created but audit confirmation failed; contact support", 503);

  return Response.json(
    { confirmationRequired: !data.session },
    { headers: { "Content-Type": "application/json", ...corsHeaders } },
  );
});
