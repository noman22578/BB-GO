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
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!authorization) return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  if (!supabaseUrl || !anonKey || !geminiKey) {
    return new Response("Server configuration incomplete", { status: 500, headers: corsHeaders });
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) {
    return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  }

  const body = await request.json().catch(() => ({}));
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
  if (!prompt) return new Response("Prompt is required", { status: 400, headers: corsHeaders });

  const usage = await supabase.rpc("consume_ai_message");
  if (usage.error) {
    if (usage.error.message.includes("limit")) {
      return new Response("AI message limit reached", { status: 429, headers: corsHeaders });
    }
    return new Response("Unable to use AI", { status: 500, headers: corsHeaders });
  }

  const geminiResponse = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
      }),
    },
  );

  if (!geminiResponse.ok) {
    await supabase.rpc("refund_ai_message");
    return new Response("AI provider request failed", { status: 502, headers: corsHeaders });
  }

  const data = await geminiResponse.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) {
    await supabase.rpc("refund_ai_message");
    return new Response("AI returned no answer", { status: 502, headers: corsHeaders });
  }

  return Response.json({ text }, { headers: corsHeaders });
});
