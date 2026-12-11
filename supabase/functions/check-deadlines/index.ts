import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const today = new Date();
    const in3days = new Date(today);
    in3days.setDate(today.getDate() + 3);
    const in7days = new Date(today);
    in7days.setDate(today.getDate() + 7);

    const todayStr = today.toISOString().split("T")[0];
    const in3Str = in3days.toISOString().split("T")[0];
    const in7Str = in7days.toISOString().split("T")[0];

    // Fetch pending deadlines
    const { data: prazos, error } = await supabase
      .from("prazos_processuais")
      .select("*, processo:processos(titulo, numero_processo)")
      .eq("status", "pendente");

    if (error) throw error;

    const results = { notified_7d: 0, notified_3d: 0, marked_overdue: 0 };

    for (const prazo of prazos || []) {
      const dataPrazo = prazo.data_prazo;

      // Mark overdue
      if (dataPrazo < todayStr && !prazo.notificado_vencido) {
        await supabase.from("prazos_processuais").update({
          notificado_vencido: true,
          status: "perdido",
        }).eq("id", prazo.id);
        results.marked_overdue++;
        console.log(`[VENCIDO] Prazo "${prazo.titulo}" marcado como perdido`);
      }

      // 3 days notification
      if (dataPrazo <= in3Str && dataPrazo >= todayStr && !prazo.notificado_3dias) {
        await supabase.from("prazos_processuais").update({
          notificado_3dias: true,
        }).eq("id", prazo.id);
        results.notified_3d++;
        console.log(`[3 DIAS] Prazo "${prazo.titulo}" - vence em ${dataPrazo}`);
      }

      // 7 days notification
      if (dataPrazo <= in7Str && dataPrazo >= todayStr && !prazo.notificado_7dias) {
        await supabase.from("prazos_processuais").update({
          notificado_7dias: true,
        }).eq("id", prazo.id);
        results.notified_7d++;
        console.log(`[7 DIAS] Prazo "${prazo.titulo}" - vence em ${dataPrazo}`);
      }
    }

    console.log("Notification check complete:", results);

    return new Response(JSON.stringify({ success: true, ...results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Error checking deadlines:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
