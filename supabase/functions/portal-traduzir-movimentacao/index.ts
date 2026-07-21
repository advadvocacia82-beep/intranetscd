import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const LOVABLE_KEY = Deno.env.get('LOVABLE_API_KEY')!;

const SYSTEM = `Você é o "Tradutor Jurídico do Portal do Cliente". Traduza a movimentação jurídica abaixo para linguagem simples, acolhedora, sem juridiquês, sem citar artigos, sem prometer resultado e sem inventar informações. Frases curtas. Responda estritamente em JSON com este formato:

{
  "o_que_aconteceu": "1-2 frases simples",
  "o_que_significa": "1-2 frases simples",
  "precisa_acao": true|false,
  "proximo_passo": "1 frase objetiva",
  "importante": true|false
}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { movimentacao_id, texto } = await req.json();
    const sb = createClient(SUPABASE_URL, SERVICE_KEY);

    let originalText = texto;
    if (!originalText && movimentacao_id) {
      const { data } = await sb.from('portal_movimentacoes').select('texto_original').eq('id', movimentacao_id).single();
      originalText = data?.texto_original;
    }
    if (!originalText) throw new Error('Texto obrigatório');

    const resp = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${LOVABLE_KEY}` },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `Movimentação:\n${originalText}` },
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

    if (movimentacao_id) {
      await sb.from('portal_movimentacoes').update({
        o_que_aconteceu: parsed.o_que_aconteceu ?? null,
        o_que_significa: parsed.o_que_significa ?? null,
        precisa_acao: !!parsed.precisa_acao,
        proximo_passo: parsed.proximo_passo ?? null,
        importante: !!parsed.importante,
        texto_traduzido: [parsed.o_que_aconteceu, parsed.o_que_significa].filter(Boolean).join(' '),
      }).eq('id', movimentacao_id);
    }

    return new Response(JSON.stringify({ ok: true, ...parsed }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
