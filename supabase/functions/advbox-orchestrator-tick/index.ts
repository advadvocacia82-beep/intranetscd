// Orquestrador das sincronizações do ADVBox — chamado por agendamento a cada 15 minutos.
// O ADVBox aceita ~30 requisições/minuto: as coletas completas são espalhadas ao longo da
// hora (uma por quarto de hora) em vez de rodarem todas juntas, e cada uma só dispara se
// não houver outra igual em andamento. As chamadas são disparadas em paralelo, sem esperar
// uma terminar para começar a outra (antes o orquestrador estourava o tempo e pulava as últimas).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, syncEmAndamento } from '../_shared/advbox.ts';
import { autorizarSyncAdvbox } from '../_shared/advbox-auth.ts';

// nome da função → nome gravado em advbox_sync_runs
const RUN_NAME: Record<string, string> = {
  'advbox-movements-sync': 'advbox-movements-sync',
  'advbox-lawsuits-sync': 'advbox-lawsuits-sync',
  'advbox-clients-sync': 'advbox-clients-sync',
  'advbox-sync-history': 'advbox-tarefas-cache-sync',
  'advbox-tasks-sync': 'advbox-tasks-sync',
  'advbox-backfill-movements': 'advbox-backfill-movements',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  const negado = await autorizarSyncAdvbox(req);
  if (negado) return negado;

  const url = Deno.env.get('SUPABASE_URL')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(url, service);

  const now = new Date();
  const hour = now.getUTCHours();
  const minute = now.getUTCMinutes();
  const quarto = Math.floor(minute / 15); // 0..3

  const alvo: string[] = ['advbox-movements-sync']; // toda chamada (leve: só últimas movimentações)
  if (quarto === 0) alvo.push('advbox-sync-history', 'advbox-tasks-sync'); // tarefas: de hora em hora
  if (quarto === 1) alvo.push('advbox-lawsuits-sync');                     // processos: de hora em hora
  if (quarto === 2) alvo.push('advbox-clients-sync');                      // clientes: de hora em hora
  if (quarto === 3 && hour % 6 === 0) alvo.push('advbox-backfill-movements'); // histórico antigo: a cada 6 h
  if (hour === 13 && quarto === 0) alvo.push('check-mensalidade-atrasada');   // 10h de Fortaleza

  const disparadas: string[] = [];
  const puladas: string[] = [];
  const chamadas: Promise<void>[] = [];
  for (const nome of alvo) {
    const run = RUN_NAME[nome];
    if (run && await syncEmAndamento(supabase, run)) { puladas.push(nome); continue; }
    disparadas.push(nome);
    chamadas.push(
      fetch(`${url}/functions/v1/${nome}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${service}`,
          'x-service-role-key': service,
        },
        body: JSON.stringify({ scheduled: true }),
      })
        .then(async (r) => {
          if (!r.ok) console.error(`[orchestrator] ${nome} respondeu ${r.status}: ${(await r.text()).slice(0, 200)}`);
          else console.log(`[orchestrator] ${nome} ok`);
        })
        .catch((e) => console.error(`[orchestrator] erro chamando ${nome}`, e)),
    );
  }

  // Responde já; as sincronizações seguem em segundo plano.
  const espera = Promise.allSettled(chamadas);
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(espera);
  else await espera;

  return new Response(JSON.stringify({ ok: true, disparadas, puladas, time: now.toISOString() }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
