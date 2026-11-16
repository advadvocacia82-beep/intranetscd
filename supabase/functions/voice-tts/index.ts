// Voz Sueli (ElevenLabs): teste no painel admin e áudio sob demanda no Portal do Cliente.
// A chave fica só no backend; nunca é devolvida.
import { createClient } from "npm:@supabase/supabase-js@2";
import { requireUser } from "../_shared/auth.ts";
import { synthesizeSpeech, hasElevenLabsKey, resolveSueliVoiceId } from "../_shared/elevenlabs-tts.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const audio = (b64: string) =>
  new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), {
    headers: { ...cors, "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=3600" },
  });

async function findVoiceByName(name: string): Promise<string | null> {
  const key = Deno.env.get("ELEVENLABS_VOICE_API_KEY") || Deno.env.get("ELEVENLABS_API_KEY");
  if (!key) return null;
  const r = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": key } });
  if (!r.ok) { console.error("[voice-tts] voices", r.status, (await r.text()).slice(0, 300)); return null; }
  const d = await r.json();
  const n = name.trim().toLowerCase();
  const v = (d.voices || []).find((x: any) => String(x.name || "").toLowerCase().includes(n));
  return v?.voice_id || null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let ctx;
  try { ctx = await requireUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || "");
  const { data: cfg } = await admin.from("voice_reply_settings").select("*").eq("id", 1).maybeSingle();

  if (!hasElevenLabsKey()) return json({ error: "A chave da ElevenLabs ainda não foi cadastrada." }, 400);

  if (action === "status") {
    if (!ctx.isAdmin) return json({ error: "Somente administradores." }, 403);
    return json({ keyConfigured: true });
  }

  if (action === "find_voice" || action === "test") {
    if (!ctx.isAdmin) return json({ error: "Somente administradores." }, 403);
    let voiceId = String(body?.voiceId || cfg?.voice_id || "").trim();
    if (action === "find_voice" || !voiceId) {
      const found = await findVoiceByName(String(body?.voiceName || cfg?.voice_name || "Sueli"));
      if (!found) return json({ error: "Não encontrei a voz com esse nome na sua conta ElevenLabs." }, 404);
      voiceId = found;
      if (action === "find_voice") return json({ voiceId });
    }
    const text = String(body?.text || "Olá! Aqui é a Dra. Sueli, do escritório SCD Advocacia. Este é um teste da minha voz.").slice(0, 400);
    const tts = await synthesizeSpeech(text, voiceId);
    if (!tts) return json({ error: "Não foi possível gerar o áudio. Confira a chave e a voz na ElevenLabs." }, 502);
    return audio(tts.base64);
  }

  if (action === "portal_message") {
    const sueliId = await resolveSueliVoiceId(admin);
    if (!sueliId) return json({ error: "Voz Sueli não encontrada na ElevenLabs." }, 502);
    const id = String(body?.messageId || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Mensagem inválida." }, 400);
    const { data: m } = await admin.from("client_messages").select("sender_id, sender_type, content").eq("id", id).maybeSingle();
    if (!m || m.sender_type !== "ia" || (m.sender_id !== ctx.userId && !ctx.isAdmin)) return json({ error: "Mensagem não encontrada." }, 404);
    const tts = await synthesizeSpeech(String(m.content || "").slice(0, 2500), sueliId);
    if (!tts) return json({ error: "Não foi possível gerar o áudio agora." }, 502);
    return audio(tts.base64);
  }
  return json({ error: "Ação inválida." }, 400);
});
