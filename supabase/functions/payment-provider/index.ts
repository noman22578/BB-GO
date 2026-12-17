import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  const authorization = request.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const paymentProviderKey = Deno.env.get("PAYMENT_PROVIDER_SECRET");
  if (!authorization) return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  if (!supabaseUrl || !anonKey || !paymentProviderKey) {
    return new Response("Payment provider is not configured", { status: 503, headers: corsHeaders });
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) {
    return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  }

  const body = await request.json().catch(() => ({}));
  const earningId = typeof body.earning_id === "string" ? body.earning_id : "";
  if (!earningId) return new Response("earning_id is required", { status: 400, headers: corsHeaders });

  return new Response(
    "Payment provider checkout must be implemented with a live provider API and signed webhook verification.",
    { status: 501, headers: corsHeaders },
  );
});
