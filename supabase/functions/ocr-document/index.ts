// OCR document — primary: google/gemini-2.5-pro via Lovable AI Gateway
// Accepts { file_url, file_type } where file_url is either a public URL or a
// storage path within bucket "ai-training-files". Returns extracted text.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { encode as b64encode } from "https://deno.land/std@0.168.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

const MAX_OUT = 200_000;

async function fetchBytes(file_url: string): Promise<{ bytes: Uint8Array; mime: string }> {
  // If it's a full URL fetch directly; else download from storage
  if (/^https?:\/\//i.test(file_url)) {
    const r = await fetch(file_url);
    if (!r.ok) throw new Error(`fetch ${r.status}`);
    const buf = new Uint8Array(await r.arrayBuffer());
    return { bytes: buf, mime: r.headers.get("content-type") || "application/octet-stream" };
  }
  const path = file_url.replace(/^.*ai-training-files\//, "");
  const { data, error } = await admin.storage.from("ai-training-files").download(path);
  if (error || !data) throw new Error(`download ${error?.message}`);
  return { bytes: new Uint8Array(await data.arrayBuffer()), mime: data.type || "application/octet-stream" };
}

async function ocrWithGemini(model: string, dataUrl: string, isPdf: boolean) {
  const userContent: any[] = [
    { type: "text", text: "Extraia TODO o texto deste documento (inclusive manuscrito), mantendo a estrutura e a ordem. Responda APENAS com o texto extraído, sem comentários." },
  ];
  if (isPdf) {
    userContent.push({ type: "file", file: { filename: "doc.pdf", file_data: dataUrl } });
  } else {
    userContent.push({ type: "image_url", image_url: { url: dataUrl } });
  }
  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "user", content: userContent }] }),
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Gemini ${model} ${resp.status}: ${t.slice(0, 300)}`);
  }
  const j = await resp.json();
  const text = j.choices?.[0]?.message?.content ?? "";
  const usage = j.usage || {};
  return { text: String(text), usage };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Light auth: accept either user JWT or service role (called internally)
  let userId: string | null = null;
  const authHeader = req.headers.get("Authorization") || "";
  if (authHeader && !authHeader.includes(SERVICE_KEY)) {
    try {
      const userClient = createClient(SUPABASE_URL, ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data } = await userClient.auth.getUser();
      userId = data.user?.id ?? null;
    } catch { /* ignore */ }
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { file_url, file_type, agent_id, log_usage } = body as {
      file_url?: string; file_type?: string; agent_id?: string | null; log_usage?: boolean;
    };
    if (!file_url) {
      return new Response(JSON.stringify({ error: "file_url required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { bytes, mime: detectedMime } = await fetchBytes(file_url);
    const mime = (file_type || detectedMime || "").toLowerCase();
    const isPdf = mime.includes("pdf") || /\.pdf(\?|$)/i.test(file_url);
    const dataUrl = `data:${isPdf ? "application/pdf" : (mime || "image/png")};base64,${b64encode(bytes)}`;

    let text = "";
    let usage: any = {};
    let modelUsed = "google/gemini-2.5-pro";
    let confidence = 0.9;

    try {
      const r = await ocrWithGemini("google/gemini-2.5-pro", dataUrl, isPdf);
      text = r.text;
      usage = r.usage;
    } catch (primErr) {
      console.warn("[ocr-document] primary failed, falling back to flash", primErr);
      modelUsed = "google/gemini-2.5-flash";
      confidence = 0.75;
      const r = await ocrWithGemini("google/gemini-2.5-flash", dataUrl, isPdf);
      text = r.text;
      usage = r.usage;
    }

    text = (text || "").trim().slice(0, MAX_OUT);
    const pages = isPdf ? Math.max(1, Math.ceil(bytes.byteLength / 60_000)) : 1;

    if (log_usage && userId) {
      try {
        await admin.from("agent_usage_history").insert({
          user_id: userId,
          agent_id: agent_id ?? null,
          provider: "google",
          model: modelUsed,
          tokens_in: usage.prompt_tokens ?? null,
          tokens_out: usage.completion_tokens ?? null,
          cost_usd: null,
          cost_brl: null,
          purpose: "ocr",
        });
      } catch (e) { console.warn("[ocr-document] usage log failed", e); }
    }

    return new Response(JSON.stringify({
      extracted_text: text,
      confidence,
      pages,
      model: modelUsed,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("[ocr-document]", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
