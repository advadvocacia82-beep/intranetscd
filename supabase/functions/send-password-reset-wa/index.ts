import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Normaliza telefone BR para o formato aceito pela Z-API (55 + DDD + numero)
function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

function onlyDigits(v: string) {
  return (v || "").replace(/\D/g, "");
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json().catch(() => ({}));
    const identifier = String(body?.identifier || body?.email || "").trim();
    const redirectTo = String(
      body?.redirectTo || `${req.headers.get("origin") || ""}/auth/reset-password`,
    );

    if (!identifier) {
      return new Response(
        JSON.stringify({ error: "Informe seu e-mail ou CPF." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 1) Localizar usuário — por email (auth.users) ou por CPF (profiles)
    let targetEmail: string | null = null;
    let targetUserId: string | null = null;
    let phone: string | null = null;
    let fullName: string | null = null;

    const isEmail = identifier.includes("@");
    if (isEmail) {
      // A API administrativa é paginada. Percorre todas as páginas para não
      // limitar a recuperação aos primeiros 200 colaboradores cadastrados.
      let found: any = null;
      for (let page = 1; page <= 100 && !found; page++) {
        const { data: usersList, error: usersError } = await (supabase.auth.admin as any).listUsers({
          page,
          perPage: 200,
        });
        if (usersError) throw usersError;
        const users = usersList?.users || [];
        found = users.find(
          (u: any) => (u.email || "").toLowerCase() === identifier.toLowerCase(),
        );
        if (users.length < 200) break;
      }
      if (found) {
        targetEmail = found.email;
        targetUserId = found.id;
      }
    } else {
      // buscar por CPF
      const cpfDigits = onlyDigits(identifier);
      if (cpfDigits.length === 11) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("user_id, full_name, phone, cpf")
          .or(`cpf.eq.${cpfDigits},cpf.eq.${identifier}`)
          .maybeSingle();
        if (prof?.user_id) {
          targetUserId = prof.user_id as string;
          const { data: authUser } = await (supabase.auth.admin as any).getUserById(
            targetUserId,
          );
          targetEmail = authUser?.user?.email ?? null;
        }
      }
    }

    // Resposta neutra por segurança (não vazar existência de conta)
    const neutral = () =>
      new Response(
        JSON.stringify({
          success: true,
          message:
            "Se a conta existir, um link de recuperação foi enviado pelo WhatsApp do escritório.",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );

    if (!targetEmail || !targetUserId) return neutral();

    // 2) Buscar telefone no profile
    const { data: prof } = await supabase
      .from("profiles")
      .select("phone, full_name")
      .eq("user_id", targetUserId)
      .maybeSingle();

    phone = normalizePhone(prof?.phone);
    fullName = (prof?.full_name as string | null) || null;

    if (!phone) {
      return new Response(
        JSON.stringify({
          error:
            "Não localizamos um WhatsApp válido no seu cadastro. Peça ao administrador para atualizar seu telefone.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 3) Gerar link oficial de recuperação
    const { data: linkData, error: linkErr } = await (supabase.auth.admin as any).generateLink({
      type: "recovery",
      email: targetEmail,
      options: { redirectTo },
    });

    if (linkErr) {
      console.error("[send-password-reset-wa] generateLink error", linkErr);
      return new Response(
        JSON.stringify({ error: "Não foi possível gerar o link. Tente novamente." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const actionLink: string =
      linkData?.properties?.action_link ||
      linkData?.action_link ||
      "";

    if (!actionLink) return neutral();

    // 4) Enviar via Z-API — instância "escritório" (setor atendimento)
    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      console.error("[send-password-reset-wa] Z-API secrets missing");
      return new Response(
        JSON.stringify({
          error:
            "Serviço de WhatsApp indisponível no momento. Contate o administrador.",
        }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const primeiroNome = (fullName || "").split(" ")[0] || "Olá";
    const message =
      `🔐 *ScD Advocacia — Recuperação de senha*\n\n` +
      `Olá, *${primeiroNome}*! Recebemos um pedido para redefinir sua senha da intranet.\n\n` +
      `Clique no link abaixo para criar uma nova senha (válido por 1 hora):\n\n` +
      `${actionLink}\n\n` +
      `Se você não solicitou, ignore esta mensagem.`;

    const zapiUrl = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}/send-text`;
    const zapiRes = await fetch(zapiUrl, {
      method: "POST",
      headers: {
        "Client-Token": CLIENT_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ phone, message }),
    });

    const zapiData = await zapiRes.json().catch(() => ({}));
    const ok =
      zapiRes.ok && !zapiData?.error && Boolean(zapiData?.messageId || zapiData?.id || zapiData?.zaapId);

    if (!ok) {
      console.error("[send-password-reset-wa] Z-API failed", zapiRes.status, zapiData);
      return new Response(
        JSON.stringify({
          error: "Falha ao enviar WhatsApp. Tente novamente em instantes.",
          details: zapiData,
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Link de recuperação enviado pelo WhatsApp do escritório.",
        maskedPhone: phone.replace(/^(\d{4})(\d+)(\d{2})$/, "$1****$3"),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("[send-password-reset-wa] erro", e);
    return new Response(
      JSON.stringify({ error: String(e?.message || e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
