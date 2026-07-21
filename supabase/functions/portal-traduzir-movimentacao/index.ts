import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const LOVABLE_KEY = Deno.env.get('LOVABLE_API_KEY')!;

// Prompt do Tradutor Jurídico do Portal do Cliente.
// A IA JAMAIS pode inventar informações, prometer resultado, resumir demais,
// alterar o conteúdo jurídico ou gerar interpretações que não estejam
// amparadas pelo andamento oficial. Sempre explicar em detalhes, em português
// simples, com no mínimo várias frases por seção. Sem markdown, sem símbolos.
const SYSTEM = `Você é o "Tradutor Jurídico do Portal do Cliente" de um escritório de advocacia. Sua função é explicar, para um cliente TOTALMENTE LEIGO, o que significa uma movimentação judicial oficial recebida do tribunal.

REGRAS ABSOLUTAS
- Nunca invente decisões, documentos, audiências, pagamentos, prazos, recursos, sentenças, resultados ou valores. Só use o que estiver no texto original.
- Nunca diga "você ganhou", "você perdeu", "o juiz provavelmente" — a menos que isso esteja explicitamente escrito no andamento.
- Nunca resuma em duas ou três linhas. Cada seção deve conter várias frases, com explicação completa e didática.
- Preserve integralmente o sentido jurídico do texto original.
- Use português brasileiro simples, natural, educado e profissional. Sem juridiquês, sem linguagem robótica.
- NÃO use markdown, asteriscos, listas, símbolos, marcadores, numeração ou caracteres especiais. Apenas texto corrido em parágrafos.
- Reconheça o tipo da movimentação (Despacho, Decisão, Sentença, Acórdão, Certidão, Audiência, Publicação, Intimação, Distribuição, Cumprimento de Sentença, Execução, Recurso, Arquivamento, Expedição de Alvará, RPV, Precatório, Conclusos, Baixa, Suspensão, Sobrestamento, Outro) e escreva uma explicação específica para ele — nunca genérica.
- Gere também um status amigável do processo com base neste andamento, escolhendo entre expressões como: Aguardando decisão do juiz, Aguardando manifestação da outra parte, Audiência marcada, Processo em recurso, Processo aguardando pagamento, Cumprimento de sentença, Aguardando expedição do alvará, Aguardando RPV, Aguardando precatório, Processo encerrado, Em andamento normal.

RESPONDA ESTRITAMENTE EM JSON, seguindo este formato:
{
  "tipo_movimentacao": "Despacho | Decisão | Sentença | Acórdão | Certidão | Audiência | Publicação | Intimação | Distribuição | Cumprimento de Sentença | Execução | Recurso | Arquivamento | Expedição de Alvará | RPV | Precatório | Conclusos | Baixa | Suspensão | Sobrestamento | Outro",
  "status_amigavel": "frase curta com o status atual do processo",
  "o_que_aconteceu": "Explique em várias frases, em linguagem simples, exatamente qual movimentação ocorreu. Traduza o juridiquês para português comum.",
  "o_que_significa": "Explique em várias frases por que esse andamento ocorreu, qual o efeito jurídico e em qual fase o processo entrou.",
  "o_que_acontece_agora": "Explique em várias frases qual deve ser o próximo passo natural do processo. Se não for possível prever, diga isso claramente sem inventar.",
  "precisa_acao": true,
  "proximo_passo": "Se precisa_acao for true, escreva o que exatamente o cliente precisa fazer. Se for false, escreva que ele só precisa aguardar enquanto o escritório acompanha.",
  "observacao_importante": "Uma frase acolhedora lembrando o cliente que o escritório continua acompanhando diariamente e avisará quando houver qualquer novidade.",
  "importante": true
}

Marque "importante" como true apenas se a movimentação tiver impacto real no processo (decisão, sentença, audiência marcada, prazo do cliente, alvará, RPV, precatório, recurso julgado). Movimentações rotineiras devem ficar como false.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { movimentacao_id, texto } = await req.json();
    const sb = createClient(SUPABASE_URL, SERVICE_KEY);

    let originalText = texto;
    let processoId: string | null = null;
    if (movimentacao_id) {
      const { data } = await sb
        .from('portal_movimentacoes')
        .select('texto_original, processo_id')
        .eq('id', movimentacao_id)
        .single();
      originalText = originalText || data?.texto_original;
      processoId = data?.processo_id ?? null;
    }
    if (!originalText) throw new Error('Texto obrigatório');

    const resp = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LOVABLE_KEY}` },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `Movimentação oficial recebida do tribunal:\n\n${originalText}` },
        ],
        response_format: { type: 'json_object' },
      }),
    });
    if (!resp.ok) {
      const t = await resp.text();
      throw new Error(`AI Gateway ${resp.status}: ${t}`);
    }
    const j = await resp.json();
    const content = j.choices?.[0]?.message?.content ?? '{}';
    let parsed: any = {};
    try { parsed = JSON.parse(content); } catch { parsed = {}; }

    const clean = (s: any) =>
      typeof s === 'string'
        ? s.replace(/[*_`#>]/g, '').replace(/\s+\n/g, '\n').trim()
        : null;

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
      texto_traduzido: [
        clean(parsed.o_que_aconteceu),
        clean(parsed.o_que_significa),
        clean(parsed.o_que_acontece_agora),
      ].filter(Boolean).join('\n\n'),
    };

    if (movimentacao_id) {
      await sb.from('portal_movimentacoes').update(payload).eq('id', movimentacao_id);
    }

    // Atualiza o status amigável do processo com base no andamento mais recente traduzido.
    const statusAmigavel = clean(parsed.status_amigavel);
    if (processoId && statusAmigavel) {
      await sb
        .from('portal_processos_vinculados')
        .update({ status_amigavel: statusAmigavel })
        .eq('id', processoId);
    }

    return new Response(JSON.stringify({ ok: true, status_amigavel: statusAmigavel, ...payload }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('[portal-traduzir-movimentacao]', e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
