import { createClient } from "npm:@supabase/supabase-js@2";
import { validateCollectorPayload } from "./validation.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-bridge-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "POST required." }, 405);

  const expectedSecret = Deno.env.get("MT5_BRIDGE_SECRET") ?? "";
  const suppliedSecret = req.headers.get("x-bridge-secret") ?? "";
  if (!sameSecret(suppliedSecret, expectedSecret)) {
    return json({ success: false, error: "Unauthorized collector." }, 401);
  }

  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (contentLength > 1_000_000) return json({ success: false, error: "Request body too large." }, 413);

  let payload: unknown;
  try {
    const raw = await req.text();
    if (raw.length > 1_000_000) return json({ success: false, error: "Request body too large." }, 413);
    payload = JSON.parse(raw);
  } catch {
    return json({ success: false, error: "Invalid JSON payload." }, 400);
  }

  const validated = validateCollectorPayload(payload);
  if (!validated.ok) return json({ success: false, error: validated.error }, 400);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ success: false, error: "Server configuration missing." }, 500);

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await supabase
    .from("research_mt5_candle_staging")
    .upsert(validated.rows, {
      onConflict: "account_server,broker_symbol,timeframe,candle_time",
    });

  if (error) {
    console.error("Research candle staging upsert failed:", error.message);
    return json({ success: false, error: "Could not store research candles." }, 500);
  }

  return json({
    success: true,
    accepted: validated.rows.length,
    source: "exness_mt5",
    destination: "research_mt5_candle_staging",
    trading_actions: false,
  });
});
