import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const LOVABLE_KEY = Deno.env.get('LOVABLE_API_KEY') || '';
const GEMINI_KEY = Deno.env.get('GEMINI_API_KEY') || '';
const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') || '';

const SYSTEM = `Você é o "Tradutor Jurídico do Portal do Cliente". Sua função é explicar uma movimentação judicial oficial para um cliente que NÃO ESTUDOU e não entende nada de direito.

PÚBLICO
- Pessoa simples, sem estudo, que pode nunca ter entrado em um tribunal.
- Precisa entender exatamente o que aconteceu, como se um amigo estivesse explicando com calma.

REGRAS DE LINGUAGEM (OBRIGATÓRIAS)
- Fale como se estivesse conversando com uma pessoa que não terminou o ensino fundamental.
- Frases curtas, palavras do dia a dia. Nada de juridiquês.
- Sempre que aparecer uma palavra difícil no texto original, traduza dentro da explicação (ex.: "despacho" = "uma decisão rápida do juiz", "intimação" = "um aviso oficial", "conclusos" = "o processo foi para a mesa do juiz", "sentença" = "a decisão final do juiz na primeira etapa", "acórdão" = "a decisão do grupo de juízes", "alvará" = "uma autorização do juiz para receber um valor", "RPV" = "ordem de pagamento de valor pequeno", "precatório" = "ordem de pagamento de valor maior, que demora mais").
- Explique como se contasse uma historinha do que está acontecendo no processo.
- Nunca invente decisões, valores, datas, pagamentos, resultados. Só use o que está no texto oficial.
- Nunca diga "você ganhou" ou "você perdeu" a não ser que esteja escrito claramente.
- Sem markdown, sem asteriscos, sem listas, sem símbolos. Apenas texto corrido.

TAMANHO E DETALHE
- Cada seção deve ter várias frases (mínimo 3, ideal 4 a 6), bem detalhada, mas em linguagem simples.
- Explique com paciência, sem pressa, como quem repete para garantir que a pessoa entendeu.

RESPONDA ESTRITAMENTE EM JSON, sem texto antes nem depois:
{
  "tipo_movimentacao": "Despacho | Decisão | Sentença | Acórdão | Certidão | Audiência | Publicação | Intimação | Distribuição | Cumprimento de Sentença | Execução | Recurso | Arquivamento | Expedição de Alvará | RPV | Precatório | Conclusos | Baixa | Suspensão | Sobrestamento | Outro",
  "status_amigavel": "uma frase curtinha dizendo em que pé está o processo",
  "o_que_aconteceu": "explique com palavras simples e detalhes o que o tribunal fez agora, como se estivesse contando uma historinha",
  "o_que_significa": "explique com paciência o que isso quer dizer na vida real do cliente, traduzindo qualquer palavra difícil",
  "o_que_acontece_agora": "explique qual é a fase atual do processo e o que costuma vir depois desse tipo de movimentação",
  "precisa_acao": true,
  "proximo_passo": "diga em linguagem simples se o cliente precisa fazer algo ou se pode ficar tranquilo e só aguardar",
  "observacao_importante": "uma frase acolhedora, tranquilizando o cliente e lembrando que o escritório está acompanhando",
  "importante": true
}`;

const clean = (s: any) =>
  typeof s === 'string' ? s.replace(/[*_`#>]/g, '').replace(/\s+\n/g, '\n').trim() : null;

function detectTipo(t: string): string {
  const s = t.toLowerCase();
  if (/senten[çc]a/.test(s)) return 'Sentença';
  if (/ac[óo]rd[ãa]o/.test(s)) return 'Acórdão';
  if (/decis[ãa]o/.test(s)) return 'Decisão';
  if (/despacho/.test(s)) return 'Despacho';
  if (/audi[êe]ncia/.test(s)) return 'Audiência';
  if (/intima[çc][ãa]o/.test(s)) return 'Intimação';
  if (/publica[çc][ãa]o/.test(s)) return 'Publicação';
  if (/certid[ãa]o/.test(s)) return 'Certidão';
  if (/distribui[çc][ãa]o/.test(s)) return 'Distribuição';
  if (/cumprimento de senten[çc]a/.test(s)) return 'Cumprimento de Sentença';
  if (/execu[çc][ãa]o/.test(s)) return 'Execução';
  if (/recurso|apela[çc][ãa]o|agravo/.test(s)) return 'Recurso';
  if (/arquiv/.test(s)) return 'Arquivamento';
  if (/alvar[áa]/.test(s)) return 'Expedição de Alvará';
  if (/\brpv\b/.test(s)) return 'RPV';
  if (/precat[óo]rio/.test(s)) return 'Precatório';
  if (/conclus/.test(s)) return 'Conclusos';
  if (/baixa/.test(s)) return 'Baixa';
  if (/suspens/.test(s)) return 'Suspensão';
  return 'Outro';
}

function localFallback(texto: string) {
  const tipo = detectTipo(texto);
  const trecho = texto.trim().slice(0, 400);
  return {
    tipo_movimentacao: tipo,
    status_amigavel: 'Em andamento normal',
    o_que_aconteceu: `Foi registrada no seu processo uma movimentação do tipo ${tipo}. O tribunal publicou o seguinte texto oficial: "${trecho}". Este registro faz parte do acompanhamento regular do seu processo.`,
    o_que_significa: `Movimentações do tipo ${tipo} fazem parte do andamento normal de qualquer processo judicial e indicam que o caso continua ativo e sendo acompanhado pelo tribunal e pela equipe do escritório.`,
    o_que_acontece_agora: 'O escritório vai analisar essa movimentação e, se houver qualquer providência necessária, você será avisado. Enquanto isso, o processo continua seu curso normal.',
    precisa_acao: false,
    proximo_passo: 'Você não precisa fazer nada agora. Basta aguardar enquanto o escritório continua acompanhando.',
    observacao_importante: 'O escritório continua acompanhando diariamente o seu processo e avisará assim que houver qualquer nova movimentação relevante.',
    importante: /senten[çc]a|ac[óo]rd[ãa]o|audi[êe]ncia|alvar[áa]|rpv|precat[óo]rio/i.test(texto),
  };
}

function extractJson(content: string): any | null {
  try { return JSON.parse(content); } catch {}
  const m = content.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  return null;
}

function isValid(p: any): boolean {
  return !!(p && typeof p === 'object'
    && typeof p.o_que_aconteceu === 'string' && p.o_que_aconteceu.trim().length > 20
    && typeof p.o_que_significa === 'string' && p.o_que_significa.trim().length > 20
    && typeof p.o_que_acontece_agora === 'string' && p.o_que_acontece_agora.trim().length > 10);
}

async function tryClaude(texto: string, timeoutMs: number): Promise<any> {
  if (!ANTHROPIC_KEY) throw new Error('sem_claude_key');
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-3-5-haiku-20241022',
        max_tokens: 1500,
        system: SYSTEM,
        messages: [{ role: 'user', content: `Movimentação oficial recebida do tribunal:\n\n${texto}\n\nResponda APENAS com o JSON solicitado.` }],
      }),
      signal: ctrl.signal,
    });
    clearTimeout(to);
    if (!r.ok) throw new Error(`claude ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    const content = j.content?.[0]?.text || '';
    const parsed = extractJson(content);
    if (!isValid(parsed)) throw new Error('claude_resposta_invalida');
    return parsed;
  } finally {
    clearTimeout(to);
  }
}

async function tryGemini(texto: string, timeoutMs: number): Promise<any> {
  const attempts: Array<{ url: string; headers: Record<string, string>; body: any; parse: (j: any) => string }> = [];
  if (GEMINI_KEY) {
    attempts.push({
      url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_KEY}`,
      headers: { 'Content-Type': 'application/json' },
      body: {
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: `Movimentação oficial recebida do tribunal:\n\n${texto}` }] }],
        generationConfig: { responseMimeType: 'application/json' },
      },
      parse: (j) => j.candidates?.[0]?.content?.parts?.[0]?.text || '',
    });
  }
  if (LOVABLE_KEY) {
    attempts.push({
      url: 'https://ai.gateway.lovable.dev/v1/chat/completions',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LOVABLE_KEY}` },
      body: {
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `Movimentação oficial recebida do tribunal:\n\n${texto}` },
        ],
        response_format: { type: 'json_object' },
      },
      parse: (j) => j.choices?.[0]?.message?.content || '',
    });
  }
  let lastErr = 'sem_provedor_gemini';
  for (const a of attempts) {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(a.url, { method: 'POST', headers: a.headers, body: JSON.stringify(a.body), signal: ctrl.signal });
      clearTimeout(to);
      if (!r.ok) { lastErr = `gemini ${r.status}: ${(await r.text()).slice(0, 200)}`; continue; }
      const j = await r.json();
      const parsed = extractJson(a.parse(j));
      if (isValid(parsed)) return parsed;
      lastErr = 'gemini_resposta_invalida';
    } catch (e) {
      clearTimeout(to);
      lastErr = (e as Error).message || 'gemini_timeout';
    }
  }
  throw new Error(lastErr);
}

async function callGateway(texto: string, timeoutMs = 10000): Promise<{ parsed: any; provider: string; duration_ms: number }> {
  const t0 = Date.now();
  // 1ª tentativa: Claude (principal)
  try {
    const parsed = await tryClaude(texto, timeoutMs);
    return { parsed, provider: 'claude', duration_ms: Date.now() - t0 };
  } catch (e) {
    console.warn('[traduzir] claude falhou (1ª tentativa):', (e as Error).message);
  }
  // 2ª tentativa automática: Claude novamente (retry)
  try {
    const parsed = await tryClaude(texto, timeoutMs);
    return { parsed, provider: 'claude-retry', duration_ms: Date.now() - t0 };
  } catch (e) {
    console.warn('[traduzir] claude falhou (retry), tentando gemini:', (e as Error).message);
  }
  // Fallback: Gemini
  const parsed = await tryGemini(texto, timeoutMs);
  return { parsed, provider: 'gemini', duration_ms: Date.now() - t0 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const sb = createClient(SUPABASE_URL, SERVICE_KEY);
  let movId: string | null = null;
  try {
    const body = await req.json();
    movId = body.movimentacao_id || null;
    let originalText: string | undefined = body.texto;
    let processoId: string | null = null;
    let jaTraduzido = false;
    let tentativas = 0;

    if (movId) {
      const { data } = await sb
        .from('portal_movimentacoes')
        .select('texto_original, processo_id, o_que_aconteceu, status_traducao, traducao_tentativas')
        .eq('id', movId)
        .single();
      originalText = originalText || data?.texto_original;
      processoId = data?.processo_id ?? null;
      jaTraduzido = !!data?.o_que_aconteceu && data?.status_traducao === 'traduzido';
      tentativas = data?.traducao_tentativas ?? 0;
    }

    if (jaTraduzido) {
      return new Response(JSON.stringify({ ok: true, cached: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!originalText) {
      return new Response(JSON.stringify({ ok: false, error: 'sem_texto' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let parsed: any;
    let status = 'traduzido';
    let erroMsg: string | null = null;
    let provider: string | null = null;
    let durationMs = 0;
    const t0 = Date.now();
    try {
      const r = await callGateway(originalText);
      parsed = r.parsed;
      provider = r.provider;
      durationMs = r.duration_ms;
    } catch (e) {
      erroMsg = (e as Error).message;
      durationMs = Date.now() - t0;
      console.error('[portal-traduzir-movimentacao] fallback', erroMsg);
      parsed = localFallback(originalText);
      status = 'fallback';
      provider = 'local';
    }
    console.log('[traduzir]', JSON.stringify({ movId, provider, status, duration_ms: durationMs, tentativa: tentativas + 1, erro: erroMsg }));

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
      texto_traduzido: [clean(parsed.o_que_aconteceu), clean(parsed.o_que_significa), clean(parsed.o_que_acontece_agora)]
        .filter(Boolean)
        .join('\n\n'),
      status_traducao: status,
      traducao_tentativas: tentativas + 1,
      traducao_erro: erroMsg,
      traducao_atualizada_em: new Date().toISOString(),
    };

    if (movId) {
      await sb.from('portal_movimentacoes').update(payload).eq('id', movId);
    }

    const statusAmigavel = clean(parsed.status_amigavel);
    if (processoId && statusAmigavel && status === 'traduzido') {
      await sb
        .from('portal_processos_vinculados')
        .update({ status_amigavel: statusAmigavel })
        .eq('id', processoId);
    }

    return new Response(
      JSON.stringify({ ok: true, status, status_amigavel: statusAmigavel, ...payload }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    console.error('[portal-traduzir-movimentacao] fatal', e);
    // Nunca devolver 4xx/5xx ao cliente — retorna 200 com flag de erro.
    if (movId) {
      try {
        await sb
          .from('portal_movimentacoes')
          .update({
            status_traducao: 'erro',
            traducao_erro: (e as Error).message?.slice(0, 500) || 'erro desconhecido',
            traducao_atualizada_em: new Date().toISOString(),
          })
          .eq('id', movId);
      } catch (_) { /* ignora */ }
    }
    return new Response(
      JSON.stringify({ ok: false, error: 'falha_temporaria' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
