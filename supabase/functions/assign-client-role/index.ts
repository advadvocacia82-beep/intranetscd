import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Onda 1 — exige JWT válido (cliente não precisa estar 'approved' no staff flow)
  let ctx;
  try {
    ctx = await requireUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const userId = ctx.userId;

    // Onda 1 — só aceita auto-promoção a cliente se já existir vínculo em crm_clientes (por e-mail)
    // (a tabela crm_clientes ainda não tem coluna user_id; matching por e-mail evita auto-promoção)
    const email = ctx.email?.toLowerCase();
    if (!email) {
      return new Response(JSON.stringify({ error: "Forbidden: e-mail ausente no token" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: clienteVinculo, error: vincErr } = await supabase
      .from("crm_clientes")
      .select("id")
      .ilike("email", email)
      .maybeSingle();

    if (vincErr) {
      console.error("crm_clientes lookup error:", vincErr);
      return new Response(JSON.stringify({ error: "Erro ao validar vínculo de cliente" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!clienteVinculo) {
      return new Response(
        JSON.stringify({ error: "Forbidden: usuário não está vinculado a um cliente cadastrado" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if user already has cliente role
    const { data: existingRole } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", userId)
      .eq("role", "cliente")
      .maybeSingle();

    if (!existingRole) {
      const { error: insertError } = await supabase
        .from("user_roles")
        .insert({ user_id: userId, role: "cliente" });

      if (insertError) {
        console.error("Error assigning role:", insertError);
        return new Response(JSON.stringify({ error: insertError.message }), { status: 500, headers: corsHeaders });
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
