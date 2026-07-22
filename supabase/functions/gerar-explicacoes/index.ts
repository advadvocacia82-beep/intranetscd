// Gera explicações pré-geradas para portal_movimentacoes.
// Regras:
//  - Nunca é chamada pelo portal do cliente na hora de abrir a tela.
//  - Consulta explicacoes_cache pelo texto_hash antes de chamar IA.
//  - Após 3 tentativas com erro, aplica fallback por glossário.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') || '';
const MODEL = 'claude-haiku-4-5';
const TIMEOUT_MS = 9_000;
const MAX_TENTATIVAS = 3;
const BATCH_DEFAULT = 20;

const jsonHeaders = { ...corsHeaders, 'Content-Type': 'application/json' };

const SYSTEM = `Você explica movimentações de processos para clientes leigos, com pouca escolaridade.
Responda em EXATAMENTE 3 frases curtas, em texto corrido (sem títulos, sem markdown, sem listas), na ordem:
1) O que aconteceu agora, com palavras do dia a dia.
2) O que isso significa para a vida do cliente.
3) O que acontece agora / se precisa fazer algo.
Explique jargão dentro do texto (ex: "despacho é uma decisão rápida do juiz"). Nunca invente resultados, valores ou datas.`;

const GLOSSARIO: { pattern: RegExp; explicacao: string }[] = [
  { pattern: /conclus[oõ]/i, explicacao: 'O seu processo foi enviado para a mesa do juiz para análise. Isso significa que ele agora vai avaliar o que fazer na próxima etapa. Basta aguardar — o escritório acompanha e avisa quando houver decisão.' },
  { pattern: /juntada.*peti[çc][aã]o|peti[çc][aã]o.*juntada/i, explicacao: 'Um documento foi anexado ao seu processo. É apenas um passo de organização de papéis. Não precisa fazer nada agora, o escritório continua acompanhando.' },
  { pattern: /intima[çc][aã]o/i, explicacao: 'O tribunal enviou um aviso oficial sobre o seu processo. Isso significa que alguma parte precisa ser informada de um passo. O escritório vai analisar e cumprir o que for necessário, você pode aguardar tranquilo.' },
  { pattern: /despacho/i, explicacao: 'O juiz deu uma decisão rápida de andamento no seu processo. Não é a decisão final, é só um passo para continuar caminhando. O escritório acompanha e responde o que for preciso.' },
  { pattern: /senten[çc]a/i, explicacao: 'O juiz proferiu a decisão desta etapa do seu processo. Isso é importante — o escritório vai ler com calma e te avisar o que significa. Pode ser que ainda caiba recurso, então aguarde nossas orientações.' },
  { pattern: /ac[oó]rd[aã]o/i, explicacao: 'Um grupo de desembargadores tomou uma decisão sobre o seu processo. É uma decisão de segunda instância. O escritório vai analisar e te explicar o que muda daqui pra frente.' },
  { pattern: /expedi[çc][aã]o.*alvar[aá]|alvar[aá]/i, explicacao: 'Foi emitida uma autorização judicial (alvará) ligada ao seu processo, geralmente para liberação de valores. O escritório vai cuidar do próximo passo e avisar quando o dinheiro estiver disponível.' },
  { pattern: /rpv|requisi[çc][aã]o.*pequeno valor/i, explicacao: 'Foi expedida uma ordem de pagamento (RPV) referente ao seu processo. O pagamento entra na fila do órgão público. O escritório acompanha o depósito e te avisa quando cair.' },
  { pattern: /precat[oó]rio/i, explicacao: 'Foi expedido um precatório do seu processo — é uma ordem de pagamento contra o poder público. Esse tipo de pagamento costuma demorar e segue uma fila. O escritório monitora e te informa cada avanço.' },
  { pattern: /audi[eê]ncia/i, explicacao: 'Foi marcada uma audiência do seu processo. O escritório entra em contato para orientar se você precisa comparecer e o que levar. Fique tranquilo, você não vai sozinho.' },
  { pattern: /arquiv/i, explicacao: 'O processo foi arquivado nesta etapa. Isso pode ser temporário ou definitivo. O escritório vai analisar e te explicar se ainda há algo a ser feito.' },
  { pattern: /suspens|sobresta/i, explicacao: 'O processo ficou pausado (suspenso) por um tempo, aguardando alguma providência. Não é motivo de preocupação — o escritório acompanha para retomar assim que possível.' },
  { pattern: /recurso/i, explicacao: 'Foi apresentado ou julgado um recurso no seu processo. Isso é uma etapa normal de discussão da decisão. O escritório acompanha e te explica o resultado.' },
];

function fallbackGlossario(texto: string): string | null {
  for (const g of GLOSSARIO) {
    if (g.pattern.test(texto)) return g.explicacao;
  }
  return null;
}

async function callClaude(texto: string): Promise<string> {
  if (!ANTHROPIC_KEY) throw new Error('anthropic_key_ausente');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 500,
        temperature: 0.2,
        system: SYSTEM,
        messages: [{ role: 'user', content: `Movimentação oficial do tribunal:\n\n${texto.slice(0, 3500)}\n\nExplique em 3 frases curtas.` }],
      }),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`claude_http_${r.status}`);
    const j = await r.json();
    const t: string = j?.content?.find((p: any) => p?.type === 'text')?.text || j?.content?.[0]?.text || '';
    const clean = t.replace(/[*_`#>]/g, '').replace(/\s+\n/g, '\n').trim();
    if (clean.length < 40) throw new Error('resposta_curta');
    return clean;
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const sb = createClient(SUPABASE_URL, SERVICE_KEY);
  const body = await req.json().catch(() => ({} as any));

  let processed = 0, fromCache = 0, fromAI = 0, fromGlossario = 0, errors = 0;

  try {
    // Frente 2: o glossário já foi aplicado pelo trigger BEFORE INSERT.
    // A IA aqui é apenas melhoria opcional para linhas que ainda estão pendentes ou glossário e têm texto rico.
    let q = sb.from('portal_movimentacoes').select('id, texto_original, texto_hash, explicacao_tentativas, processo_id, explicacao_status').in('explicacao_status', ['pendente', 'glossario']);
    if (body.movimentacao_id) q = q.eq('id', body.movimentacao_id).limit(1);
    else if (body.portal_cliente_id) {
      const { data: vinc } = await sb.from('portal_processos_vinculados').select('id').eq('portal_cliente_id', body.portal_cliente_id);
      const ids = (vinc ?? []).map((v: any) => v.id);
      if (!ids.length) return new Response(JSON.stringify({ ok: true, processed: 0 }), { headers: jsonHeaders });
      q = q.in('processo_id', ids).order('data_movimentacao', { ascending: false }).limit(200);
    } else {
      q = q.order('data_movimentacao', { ascending: false }).limit(Number(body.limit) || BATCH_DEFAULT);
    }

    const { data: pendentes, error } = await q;
    if (error) throw error;

    for (const mov of pendentes ?? []) {
      processed++;
      const texto = (mov.texto_original || '').trim();
      if (!texto) {
        await sb.from('portal_movimentacoes').update({ explicacao_status: 'erro', traducao_erro: 'sem_texto' }).eq('id', mov.id);
        errors++;
        continue;
      }

      // 1) cache
      let explicacao: string | null = null;
      let origem: 'cache' | 'ai' | 'glossario' = 'cache';
      if (mov.texto_hash) {
        const { data: cached } = await sb.from('explicacoes_cache').select('id, explicacao, usos').eq('texto_hash', mov.texto_hash).maybeSingle();
        if (cached?.explicacao) {
          explicacao = cached.explicacao;
          await sb.from('explicacoes_cache').update({ usos: (cached.usos ?? 0) + 1 }).eq('id', cached.id);
          fromCache++;
        }
      }

      // 2) IA
      if (!explicacao) {
        try {
          explicacao = await callClaude(texto);
          origem = 'ai';
          fromAI++;
          if (mov.texto_hash) {
            await sb.from('explicacoes_cache').upsert({ texto_hash: mov.texto_hash, texto_original: texto.slice(0, 4000), explicacao }, { onConflict: 'texto_hash' });
          }
        } catch (e) {
          const tentativas = (mov.explicacao_tentativas ?? 0) + 1;
          if (tentativas >= MAX_TENTATIVAS) {
            // 3) glossário
            const fb = fallbackGlossario(texto);
            if (fb) {
              explicacao = fb;
              origem = 'glossario';
              fromGlossario++;
            } else {
              await sb.from('portal_movimentacoes').update({
                explicacao_status: 'erro',
                explicacao_tentativas: tentativas,
                traducao_erro: (e as Error).message.slice(0, 300),
              }).eq('id', mov.id);
              errors++;
              continue;
            }
          } else {
            await sb.from('portal_movimentacoes').update({
              explicacao_tentativas: tentativas,
              traducao_erro: (e as Error).message.slice(0, 300),
            }).eq('id', mov.id);
            errors++;
            continue;
          }
        }
      }

      await sb.from('portal_movimentacoes').update({
        explicacao_cliente: explicacao,
        explicacao_status: origem === 'glossario' ? 'glossario' : 'ok',
        explicacao_gerada_em: new Date().toISOString(),
        explicacao_tentativas: (mov.explicacao_tentativas ?? 0) + (origem === 'cache' ? 0 : 1),
        traducao_erro: null,
      }).eq('id', mov.id);
    }

    return new Response(JSON.stringify({ ok: true, processed, cache: fromCache, ai: fromAI, glossario: fromGlossario, errors }), { headers: jsonHeaders });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: (e as Error).message, processed, cache: fromCache, ai: fromAI, glossario: fromGlossario, errors }), { status: 500, headers: jsonHeaders });
  }
});
