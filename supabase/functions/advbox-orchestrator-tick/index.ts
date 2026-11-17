// Orquestrador chamado periodicamente. Decide qual sync rodar com base no minuto/hora atual.
// Pode ser configurado via Supabase Scheduled Functions (UI) com período de 15min.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/advbox.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const now = new Date();
  const hour = now.getUTCHours();
  const minute = now.getUTCMinutes();

  const triggered: string[] = [];
  const invoke = async (name: string) => {
    triggered.push(name);
    try {
      await supabase.functions.invoke(name, { body: { scheduled: true } });
    } catch (e) {
      console.error(`[orchestrator] erro invocando ${name}`, e);
    }
  };

  // A cada chamada (~15min): movements-sync
  await invoke('advbox-movements-sync');

  // A cada 1h (minuto < 15): lawsuits + tasks + clients
  if (minute < 15) {
    await invoke('advbox-lawsuits-sync');
    await invoke('advbox-tasks-sync');
    await invoke('advbox-sync-history'); // cache usado em Jurídico > Tarefas
    await invoke('advbox-clients-sync');
  }

  // A cada 6h (00, 06, 12, 18 UTC, minuto < 15): backfill 1 janela
  if (minute < 15 && hour % 6 === 0) {
    await invoke('advbox-backfill-movements');
  }

  // 1x/dia (hora 13 UTC, minuto < 15): verifica mensalidade atrasada
  if (hour === 13 && minute < 15) {
    await invoke('check-mensalidade-atrasada');
  }

  return new Response(JSON.stringify({ ok: true, triggered, time: now.toISOString() }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
