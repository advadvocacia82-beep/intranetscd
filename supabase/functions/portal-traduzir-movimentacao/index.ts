import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') || '';
const CLAUDE_MODEL = 'claude-haiku-4-5';
const CLAUDE_TIMEOUT_MS = 8_000;

const SYSTEM = `Você é o "Tradutor Jurídico do Portal do Cliente". Sua função é explicar uma movimentação judicial oficial para um cliente que NÃO ESTUDOU e não entende nada de direito.

PÚBLICO
- Pessoa simples, sem estudo, que pode nunca ter entrado em um tribunal.
- Precisa entender exatamente o que aconteceu, como se um amigo estivesse explicando com calma.

REGRAS DE LINGUAGEM OBRIGATÓRIAS
- Fale como se estivesse conversando com uma pessoa que não terminou o ensino fundamental.
- Use frases curtas, palavras do dia a dia e nada de juridiquês.
- Explique palavras difíceis dentro do texto. Exemplo: despacho = uma decisão rápida do juiz; intimação = um aviso oficial; conclusos = o processo foi para a mesa do juiz; sentença = a decisão final do juiz nessa etapa.
- Conte como uma historinha simples do que está acontecendo.
- Nunca invente decisões, valores, datas, pagamentos ou resultados. Use apenas o texto oficial.
- Nunca diga "você ganhou" ou "você perdeu" se isso não estiver escrito claramente.
- Sem markdown, sem asteriscos, sem listas, sem símbolos.

RESPONDA ESTRITAMENTE EM JSON, sem texto antes nem depois:
{
  "tipo_movimentacao": "Despacho | Decisão | Sentença | Acórdão | Certidão | Audiência | Publicação | Intimação | Distribuição | Cumprimento de Sentença | Execução | Recurso | Arquivamento | Expedição de Alvará | RPV | Precatório | Conclusos | Baixa | Suspensão | Sobrestamento | Outro",
  "status_amigavel": "uma frase curtinha dizendo em que pé está o processo",
  "o_que_aconteceu": "explique com palavras simples e detalhes o que o tribunal fez agora",
  "o_que_significa": "explique o que isso quer dizer na vida real do cliente",
  "o_que_acontece_agora": "explique a fase atual e o que costuma vir depois",
  "precisa_acao": true,
  "proximo_passo": "diga se o cliente precisa fazer algo ou se pode aguardar",
  "observacao_importante": "uma frase acolhedora, tranquilizando o cliente e lembrando que o escritório está acompanhando",
  "importante": true
}`;

const jsonHeaders = { ...corsHeaders, 'Content-Type': 'application/json' };

const clean = (s: unknown) =>
  typeof s === 'string' ? s.replace(/[*_`#>]/g, '').replace(/\s+\n/g, '\n').trim() : null;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders });
}

function extractJson(content: string): any | null {
  try {
    return JSON.parse(content);
  } catch (_) {
    const m = content.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch (_) {
      return null;
    }
  }
}

function isValid(p: any): boolean {
  return !!(
    p &&
    typeof p === 'object' &&
    typeof p.o_que_aconteceu === 'string' && p.o_que_aconteceu.trim().length > 20 &&
    typeof p.o_que_significa === 'string' && p.o_que_significa.trim().length > 20 &&
    typeof p.o_que_acontece_agora === 'string' && p.o_que_acontece_agora.trim().length > 10
  );
}

function safeError(e: unknown) {
  if (e instanceof DOMException && e.name === 'AbortError') return 'claude_timeout_8s';
  return (e as Error)?.message?.slice(0, 500) || 'erro_desconhecido';
}

async function callClaude(texto: string): Promise<{ parsed: any; duration_ms: number }> {
  if (!ANTHROPIC_KEY) throw new Error('anthropic_key_ausente');

  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CLAUDE_TIMEOUT_MS);

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: 1400,
        temperature: 0.2,
        system: SYSTEM,
        messages: [
          {
            role: 'user',
            content: `Movimentação oficial recebida do tribunal:\n\n${texto.slice(0, 4000)}\n\nResponda APENAS com o JSON solicitado.`,
          },
        ],
      }),
      signal: ctrl.signal,
    });

    if (!response.ok) {
      const msg = (await response.text()).slice(0, 500);
      throw new Error(`claude_http_${response.status}: ${msg}`);
    }

    const payload = await response.json();
    const content = payload?.content?.find((part: any) => part?.type === 'text')?.text || payload?.content?.[0]?.text || '';
    const parsed = extractJson(content);
    if (!isValid(parsed)) throw new Error('claude_resposta_invalida');

    return { parsed, duration_ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

async function markError(sb: any, movId: string | null, error: string) {
  if (!movId) return;
  const { data } = await sb
    .from('portal_movimentacoes')
    .select('traducao_tentativas')
    .eq('id', movId)
    .maybeSingle();

  await sb
    .from('portal_movimentacoes')
    .update({
      status_traducao: 'erro',
      traducao_erro: error.slice(0, 500),
      traducao_tentativas: (data?.traducao_tentativas ?? 0) + 1,
      traducao_atualizada_em: new Date().toISOString(),
    })
    .eq('id', movId);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const sb = createClient(SUPABASE_URL, SERVICE_KEY);
  let movId: string | null = null;

  try {
    const body = await req.json().catch(() => ({} as any));
    movId = body.movimentacao_id || null;

    if (!movId && !body.texto) {
      return jsonResponse({ ok: false, status: 'erro', error: 'movimentacao_id_ou_texto_obrigatorio' });
    }

    let originalText: string | null = body.texto || null;
    let processoId: string | null = null;
    let tentativas = 0;

    if (movId) {
      const { data, error } = await sb
        .from('portal_movimentacoes')
        .select('texto_original, processo_id, o_que_aconteceu, status_traducao, traducao_tentativas')
        .eq('id', movId)
        .maybeSingle();

      if (error) throw error;
      if (!data) return jsonResponse({ ok: false, status: 'erro', error: 'movimentacao_nao_encontrada' });

      originalText = originalText || data.texto_original || null;
      processoId = data.processo_id ?? null;
      tentativas = data.traducao_tentativas ?? 0;

      if (data.o_que_aconteceu && data.status_traducao === 'traduzido') {
        return jsonResponse({ ok: true, cached: true, status: 'traduzido' });
      }
    }

    if (!originalText?.trim()) {
      await markError(sb, movId, 'sem_texto_original');
      return jsonResponse({ ok: false, status: 'erro', error: 'sem_texto_original' });
    }

    const { parsed, duration_ms } = await callClaude(originalText);
    const statusAmigavel = clean(parsed.status_amigavel);
    const payload = {
      tipo_movimentacao: clean(parsed.tipo_movimentacao),
      o_que_aconteceu: clean(parsed.o_que_aconteceu),
      o_que_significa: clean(parsed.o_que_significa),
      o_que_acontece_agora: clean(parsed.o_que_acontece_agora),
      precisa_acao: !!parsed.precisa_acao,
      proximo_passo: clean(parsed.proximo_passo),
      observacao_importante:
        clean(parsed.observacao_importante) ||
        'O escritório continua acompanhando diariamente o seu processo e avisará assim que houver qualquer nova movimentação.',
      importante: !!parsed.importante,
      texto_traduzido: [clean(parsed.o_que_aconteceu), clean(parsed.o_que_significa), clean(parsed.o_que_acontece_agora)].filter(Boolean).join('\n\n'),
      status_traducao: 'traduzido',
      traducao_tentativas: tentativas + 1,
      traducao_erro: null,
      traducao_atualizada_em: new Date().toISOString(),
    };

    if (movId) {
      const { error } = await sb.from('portal_movimentacoes').update(payload).eq('id', movId);
      if (error) throw error;
    }

    if (processoId && statusAmigavel) {
      const { error } = await sb
        .from('portal_processos_vinculados')
        .update({ status_amigavel: statusAmigavel })
        .eq('id', processoId);
      if (error) console.error('[portal-traduzir-movimentacao] status_amigavel update falhou', error.message);
    }

    console.log('[portal-traduzir-movimentacao] ok', JSON.stringify({ movId, model: CLAUDE_MODEL, duration_ms, cached: false }));
    return jsonResponse({ ok: true, cached: false, status: 'traduzido', provider: 'anthropic', model: CLAUDE_MODEL, duration_ms, status_amigavel: statusAmigavel, ...payload });
  } catch (e) {
    const error = safeError(e);
    console.error('[portal-traduzir-movimentacao] erro tratado', JSON.stringify({ movId, error }));
    try {
      await markError(sb, movId, error);
    } catch (dbError) {
      console.error('[portal-traduzir-movimentacao] falha ao marcar erro', safeError(dbError));
    }
    return jsonResponse({ ok: false, status: 'erro', error });
  }
});