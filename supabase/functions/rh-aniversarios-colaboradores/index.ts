// Envia parabéns via Z-API para colaboradores que fazem aniversário hoje.
// Idempotente: não envia duas vezes para a mesma pessoa no mesmo dia.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizePhone(tel: string) {
  const digits = tel.replace(/\D/g, "");
  return digits.startsWith("55") ? digits : `55${digits}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Chamada pela UI: exige admin. Chamada pelo cron (sem Authorization): liberada.
  if (req.headers.get("Authorization")) {
    try {
      const ctx = await requireApprovedUser(req);
      if (!ctx.isServiceRole && !ctx.isAdmin) return json({ error: "Apenas administradores" }, 403);
    } catch (resp) {
      if (resp instanceof Response) return resp;
      throw resp;
    }
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
  const TOKEN = Deno.env.get("ZAPI_TOKEN_COMERCIAL");
  const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL");
  if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
    return json({ error: "Z-API Comercial não configurada" }, 500);
  }
  const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;

  const hoje = new Date();
  const hojeISO = hoje.toISOString().slice(0, 10);
  const mes = hoje.getMonth() + 1;
  const dia = hoje.getDate();

  const { data: colaboradores, error } = await supabase
    .from("rh_colaboradores")
    .select("id, nome, telefone, data_nascimento, status, setor")
    .eq("status", "ativo")
    .not("data_nascimento", "is", null);
  if (error) return json({ error: error.message }, 500);

  const aniversariantes = (colaboradores ?? []).filter((c) => {
    const d = new Date(`${c.data_nascimento}T12:00:00`);
    return d.getMonth() + 1 === mes && d.getDate() === dia;
  });

  let enviados = 0, ignorados = 0, falhas = 0;
  const detalhes: any[] = [];

  for (const c of aniversariantes) {
    const { data: jaEnviado } = await supabase
      .from("birthday_greetings_log")
      .select("id")
      .eq("sent_date", hojeISO)
      .eq("sent_type", "colaborador")
      .eq("client_name", c.nome)
      .maybeSingle();
    if (jaEnviado) { ignorados++; continue; }

    if (!c.telefone) {
      falhas++;
      await supabase.from("birthday_greetings_log").insert({
        client_name: c.nome, client_phone: null, sent_date: hojeISO,
        status: "erro", sent_type: "colaborador", error_message: "Colaborador sem telefone cadastrado",
      });
      detalhes.push({ nome: c.nome, erro: "sem telefone" });
      continue;
    }

    const primeiroNome = c.nome.split(" ")[0];
    const mensagem = `🎉 Feliz aniversário, ${primeiroNome}!\n\nToda a equipe do escritório deseja um dia especial e um ano cheio de conquistas. Obrigado por caminhar com a gente! 🎂`;

    try {
      const resp = await fetch(`${BASE_URL}/send-text`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Client-Token": CLIENT_TOKEN },
        body: JSON.stringify({ phone: normalizePhone(c.telefone), message: mensagem }),
      });
      const ok = resp.ok;
      const texto = await resp.text();
      await supabase.from("birthday_greetings_log").insert({
        client_name: c.nome, client_phone: c.telefone, sent_date: hojeISO,
        status: ok ? "enviado" : "erro", sent_type: "colaborador",
        error_message: ok ? null : texto.slice(0, 300),
      });
      if (ok) enviados++; else { falhas++; detalhes.push({ nome: c.nome, erro: texto.slice(0, 120) }); }
    } catch (e) {
      falhas++;
      await supabase.from("birthday_greetings_log").insert({
        client_name: c.nome, client_phone: c.telefone, sent_date: hojeISO,
        status: "erro", sent_type: "colaborador", error_message: (e as Error).message,
      });
      detalhes.push({ nome: c.nome, erro: (e as Error).message });
    }
  }

  console.log(`[rh-aniversarios] hoje=${hojeISO} aniversariantes=${aniversariantes.length} enviados=${enviados} falhas=${falhas}`);
  return json({ ok: true, data: hojeISO, aniversariantes: aniversariantes.length, enviados, ignorados, falhas, detalhes });
});
