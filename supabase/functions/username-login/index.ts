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

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const unknownIdentifierLock = await admin.rpc("check_auth_lock", {
    attempt_email: username,
  });
  if (unknownIdentifierLock.error) {
    return new Response("Authentication service is temporarily unavailable", {
      status: 503,
      headers: corsHeaders,
    });
  }
  if (unknownIdentifierLock.data?.locked) {
    return new Response("Account temporarily locked for 3 days", {
      status: 423,
      headers: corsHeaders,
    });
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (profileError) {
    return new Response("Authentication service is temporarily unavailable", {
      status: 503,
      headers: corsHeaders,
    });
  }
  if (!profile) {
    const attempt = await admin.rpc("record_auth_attempt", {
      attempt_email: username,
      attempt_success: false,
    });
    if (attempt.error) {
      return new Response("Authentication service is temporarily unavailable", {
        status: 503,
        headers: corsHeaders,
      });
    }
    if (attempt.data?.locked) {
      return new Response("Account temporarily locked for 3 days", {
        status: 423,
        headers: corsHeaders,
      });
    }
    return new Response("Invalid username or password", { status: 401, headers: corsHeaders });
  }

  const { data: authUser, error: userError } = await admin.auth.admin.getUserById(profile.id);
  const email = authUser.user?.email;
  if (userError) {
    return new Response("Authentication service is temporarily unavailable", {
      status: 503,
      headers: corsHeaders,
    });
  }
  if (!email || !authUser.user?.email_confirmed_at) {
    return new Response("Invalid username or password", { status: 401, headers: corsHeaders });
  }

  const lockCheck = await admin.rpc("check_auth_lock", { attempt_email: email });
  if (lockCheck.error) {
    return new Response("Authentication service is temporarily unavailable", {
      status: 503,
      headers: corsHeaders,
    });
  }
  if (lockCheck.data?.locked) {
    return new Response("Account temporarily locked for 3 days", {
      status: 423,
      headers: corsHeaders,
    });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: result, error } = await userClient.auth.signInWithPassword({ email, password });
  if (error || !result.session) {
    const attempt = await admin.rpc("record_auth_attempt", {
      attempt_email: email,
      attempt_success: false,
    });
    if (attempt.error) {
      return new Response("Authentication service is temporarily unavailable", {
        status: 503,
        headers: corsHeaders,
      });
    }
    if (attempt.data?.locked) {
      return new Response("Account temporarily locked for 3 days", {
        status: 423,
        headers: corsHeaders,
      });
    }
    return new Response("Invalid username or password", { status: 401, headers: corsHeaders });
  }

  const attempt = await admin.rpc("record_auth_attempt", {
    attempt_email: email,
    attempt_success: true,
  });
  if (attempt.error) {
    return new Response("Authentication service is temporarily unavailable", {
      status: 503,
      headers: corsHeaders,
    });
  }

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
