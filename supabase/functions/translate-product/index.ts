import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return reply({ error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!supabaseUrl || !anonKey || !geminiKey) {
    return reply({ error: "Translation service is not configured. Set GEMINI_API_KEY in Supabase secrets." }, 503);
  }

  const client = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  const user = data.user;
  const role = String(user?.app_metadata?.role || "");
  if (error || !user || !user.email_confirmed_at || !["owner", "admin"].includes(role)) {
    return reply({ error: "Only authenticated restaurant administrators can translate menu items." }, 403);
  }

  let input: { name?: string; description?: string; ingredients?: string };
  try { input = await req.json(); } catch { return reply({ error: "Invalid JSON body" }, 400); }
  const name = String(input.name || "").trim().slice(0, 120);
  const description = String(input.description || "").trim().slice(0, 1200);
  const ingredients = String(input.ingredients || "").trim().slice(0, 1000);
  if (!name || !description) return reply({ error: "Arabic product name and description are required." }, 400);

  const prompt = `Translate this restaurant menu item from Arabic into natural, concise French and English.
Preserve food meaning, ingredient names, and culinary terms. Do not add ingredients, claims, allergens, or details not present in the Arabic source. Keep brand/product names recognizable. Return only valid JSON matching:
{"name":{"fr":"...","en":"..."},"description":{"fr":"...","en":"..."},"ingredients":{"fr":"...","en":"..."}}
Arabic source:
${JSON.stringify({ name, description, ingredients })}`;

  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    }),
  });
  if (!response.ok) {
    const details = await response.text();
    console.error("Gemini translation failed", response.status, details.slice(0, 500));
    return reply({ error: "The translation provider could not complete the request." }, 502);
  }

  const result = await response.json();
  const text = result.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("") || "";
  try {
    const translated = JSON.parse(text);
    for (const field of ["name", "description", "ingredients"]) {
      if (typeof translated[field]?.fr !== "string" || typeof translated[field]?.en !== "string") {
        throw new Error("Incomplete translation");
      }
    }
    return reply(translated);
  } catch {
    return reply({ error: "The translation provider returned an invalid response." }, 502);
  }
});
