// Edge function: modelo-importar-ia
//
// Recebe o HTML de um documento importado (DOCX/PDF/TXT já convertido no
// navegador) e devolve o MESMO HTML transformado em modelo: dados pessoais
// substituídos por {{variaveis}} do catálogo do escritório.
//
// IA direta: OpenAI (principal) com fallback Anthropic/Claude. Sem gateway.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";
import { marcadoresDoHtml, protegerImagens, restaurarImagens } from "../_shared/modelo-html.ts";

const MAX_HTML = 90_000;

interface Corpo {
  html: string;
  instrucao?: string;
  modo?: "converter" | "conversar";
  historico?: Array<{ role: "user" | "assistant"; content: string }>;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function catalogoVariaveis() {
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const [{ data: vars, error: e1 }, { data: aliases, error: e2 }] = await Promise.all([
    admin.from("doc_variaveis").select("id, grupo, chave, rotulo"),
    admin.from("doc_variavel_aliases").select("variavel_id, rotulo"),
  ]);
  if (e1 || e2 || !vars?.length) throw new Error("Catálogo de variáveis indisponível.");
  const porId = new Map<string, { chave: string; grupo: string; rotulo: string; apelidos: string[] }>();
  for (const v of vars ?? []) {
    porId.set(v.id as string, {
      chave: v.chave as string,
      grupo: (v.grupo as string) ?? "",
      rotulo: v.rotulo as string,
      apelidos: [],
    });
  }
  for (const a of aliases ?? []) {
    const alvo = porId.get(a.variavel_id as string);
    if (alvo && /^[a-z_]+\.[a-z_]+$/i.test(String(a.rotulo))) alvo.apelidos.push(String(a.rotulo));
  }
  const linhas: string[] = [];
  const permitidas = new Set<string>();
  for (const v of porId.values()) {
    const preferida = v.apelidos[0] ?? v.chave;
    permitidas.add(preferida);
    v.apelidos.forEach((a) => permitidas.add(a));
    permitidas.add(v.chave);
    linhas.push(`{{${preferida}}} — ${v.rotulo} (grupo ${v.grupo})`);
  }
  return { lista: linhas.sort().join("\n"), permitidas };
}

const REGRAS = `Você é o Assistente de Modelos de um escritório de advocacia brasileiro.
Trabalha SEMPRE sobre HTML de documento jurídico.

REGRA MAIOR: você NÃO reescreve o documento. Você apenas TROCA os dados
variáveis pelos marcadores {{variavel}}, no mesmo lugar, dentro das MESMAS tags.
Fora dessa troca, o HTML devolvido deve ser byte a byte igual ao recebido.

REGRAS ABSOLUTAS
1. Devolva o HTML COMPLETO alterado. Nunca devolva explicação no lugar do HTML.
2. NÃO destrua a formatação: preserve exatamente as tags, atributos style, class,
   <strong>, <em>, <u>, <s>, <table>, <tr>, <td>, <ul>, <ol>, <li>, <img> (mantenha
   o src inteiro, inclusive data URI), alinhamentos, recuos e quebras de página.
3. NEGRITO NO LUGAR CERTO: se o dado original está dentro de <strong> (ou <b>),
   o marcador entra DENTRO do mesmo <strong>, nunca fora e nunca solto.
   Exemplo: <strong>JOÃO DA SILVA</strong> → <strong>{{cliente.nome}}</strong>.
   Se o dado NÃO estava em negrito, não crie negrito novo.
4. Não altere uma vírgula do texto jurídico: nada de reescrever, resumir,
   reordenar parágrafos, corrigir estilo ou mexer em títulos — salvo pedido
   explícito e específico do usuário.
5. Substitua APENAS dados variáveis (nome, CPF, RG, CNPJ, estado civil, profissão,
   endereço, telefone, e-mail, processo, vara, comarca, tribunal, parte contrária,
   advogado, OAB, dados do escritório, datas, valores, benefícios, contratos) por
   marcadores {{variavel}} do catálogo abaixo.
6. Use SOMENTE variáveis do catálogo. Nunca invente nomes novos de variável.
   Se não existir equivalente, deixe o texto original inalterado.
7. Não invente fatos, cláusulas, leis ou jurisprudência.
8. Não inclua avisos genéricos, ressalvas éticas ou "consulte um advogado".
9. QUALIFICAÇÃO DO CLIENTE: sempre que aparecer o bloco de qualificação da parte
   contratante/outorgante (nome + nacionalidade + estado civil + profissão + CPF +
   RG + endereço escritos em sequência), troque TODO o bloco por
   {{cliente.qualificacao}} — não fatie em várias variáveis. Se só o nome aparece
   isolado, use {{cliente.nome}}.
10. DADOS DA PRÓPRIA ADVOGADA/ESCRITÓRIO FICAM LITERAIS: nunca crie parâmetro
   para dados de SUELI PEREIRA DIAS, "SUELI PEREIRA DIAS SOCIEDADE INDIVIDUAL DE
   ADVOCACIA", CNPJ 58.386.869/0001-04, OAB/MA 6.834, endereço, telefone, e-mail
   ou site do escritório, nem para a parte identificada como CONTRATADA/
   OUTORGADA. Esse texto deve sair EXATAMENTE igual ao original.
11. CAMPOS EM BRANCO: linha ou trecho com rótulo seguido de espaço para preencher
   (ex.: "Parentesco: ______", "Idade: ____") é um parâmetro. Se houver variável
   equivalente no catálogo, troque os traços por {{variavel}}. Se NÃO houver
   equivalente exato, troque os traços por [[Rótulo]] usando o próprio rótulo
   do documento (ex.: "Idade: [[Idade]]"). O rótulo continua escrito antes.
   Em lista de documentos, "Requerente" só vira dado do cliente quando o
   documento indicar que o requerente é o cliente; na dúvida use [[Requerente]].
   A mesma regra vale para pessoa a ser curatelada, curador, responsável e idade:
   campos vazios de pessoas diferentes NÃO comprovam quem é o cliente.
   Use [[Pessoa a ser curatelada]] e [[Idade]] quando essa relação não for explícita.
12. Imagens chegam como src="__IMG_0__": mantenha essas referências intactas.

FORMATO DE RESPOSTA: JSON puro, sem cercas de código:
{"html":"<html do modelo>","variaveis":["cliente.nome","Idade"],"resumo":"o que foi feito, 1-3 frases"}`;


function extrairJson(txt: string): { html?: string; variaveis?: string[]; resumo?: string } | null {
  const limpo = txt.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  try {
    return JSON.parse(limpo);
  } catch { /* tenta recortar */ }
  const i = limpo.indexOf("{");
  const f = limpo.lastIndexOf("}");
  if (i >= 0 && f > i) {
    try {
      return JSON.parse(limpo.slice(i, f + 1));
    } catch { /* falhou */ }
  }
  return null;
}

async function chamarOpenai(system: string, user: string, erros: string[]): Promise<string | null> {
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) {
    erros.push("OPENAI_API_KEY ausente");
    return null;
  }
  const candidatos = [
    Deno.env.get("OPENAI_MODEL_TOP") || "gpt-5.6-sol",
    Deno.env.get("OPENAI_MODEL_MID") || "gpt-5.6-terra",
    "gpt-4o",
  ];
  for (const model of candidatos) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          ...(/^gpt-5/i.test(model)
            ? { max_completion_tokens: 32000, reasoning_effort: "none" }
            : { max_tokens: 16000, temperature: 0.2 }),
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (!r.ok) {
        erros.push(`openai ${model} ${r.status}: ${(await r.text()).slice(0, 200)}`);
        continue;
      }
      const data = await r.json();
      const txt = data?.choices?.[0]?.message?.content;
      if (txt) return txt as string;
      erros.push(`openai ${model}: resposta vazia`);
    } catch (e) {
      erros.push(`openai ${model}: ${(e as Error).message}`);
    }
  }
  return null;
}

async function chamarClaude(system: string, user: string, erros: string[]): Promise<string | null> {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) {
    erros.push("ANTHROPIC_API_KEY ausente");
    return null;
  }
  const modelos = [Deno.env.get("DOCAI_CLAUDE_MODEL") || "claude-sonnet-4-6", "claude-3-5-sonnet-latest"];
  for (const model of modelos) {
    try {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: 16000,
          system: `${system}\n\nResponda APENAS com o objeto JSON.`,
          messages: [{ role: "user", content: user }],
        }),
      });
      if (!r.ok) {
        erros.push(`claude ${model} ${r.status}: ${(await r.text()).slice(0, 200)}`);
        continue;
      }
      const data = await r.json();
      const txt = (data?.content ?? []).map((b: any) => b?.text ?? "").join("");
      if (txt.trim()) return txt;
      erros.push(`claude ${model}: resposta vazia`);
    } catch (e) {
      erros.push(`claude ${model}: ${(e as Error).message}`);
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  let corpo: Corpo;
  try {
    corpo = await req.json();
  } catch {
    return json({ error: "Corpo inválido." }, 400);
  }

  const htmlOriginal = (corpo.html ?? "").trim();
  if (!htmlOriginal) return json({ error: "Envie o conteúdo do documento." }, 400);
  // Logos e imagens embutidas não vão para a IA: só ocupam espaço e podiam ser corrompidos.
  const { html, imagens } = protegerImagens(htmlOriginal);
  if (html.length > MAX_HTML) {
    return json(
      { error: `Documento muito grande (${html.length} caracteres). Divida o arquivo e importe por partes.` },
      400,
    );
  }

  let catalogo: Awaited<ReturnType<typeof catalogoVariaveis>>;
  try {
    catalogo = await catalogoVariaveis();
  } catch (e) {
    return json({ error: (e as Error).message }, 503);
  }
  const { lista, permitidas } = catalogo;
  const instrucao = (corpo.instrucao ?? "").trim();
  const tarefa =
    corpo.modo === "conversar" && instrucao
      ? instrucao
      : "Transforme este documento em modelo: identifique todos os dados variáveis e substitua pelos marcadores do catálogo.";

  const system = `${REGRAS}\n\nCATÁLOGO DE VARIÁVEIS DISPONÍVEIS:\n${lista}`;
  const historico = (corpo.historico ?? [])
    .slice(-6)
    .map((m) => `${m.role === "user" ? "Usuário" : "Assistente"}: ${m.content}`)
    .join("\n");

  const user = [
    historico ? `CONVERSA ANTERIOR:\n${historico}\n` : "",
    `PEDIDO DO USUÁRIO:\n${tarefa}\n`,
    `HTML ATUAL DO DOCUMENTO:\n${html}`,
  ].join("\n");

  const erros: string[] = [];
  let bruto = await chamarOpenai(system, user, erros);
  let provedor = "openai";
  if (!bruto) {
    bruto = await chamarClaude(system, user, erros);
    provedor = "claude";
  }
  if (!bruto) return json({ error: "IA indisponível.", detalhes: erros.slice(0, 3) }, 502);

  const parsed = extrairJson(bruto);
  if (!parsed?.html) {
    return json({ error: "A IA não devolveu o documento transformado. Tente novamente." }, 502);
  }

  // O navegador já pode ter trocado as imagens por __IMG_n__ (para não enviar MBs de base64): nesse caso
  // o servidor não tem imagens próprias e devolve as referências para o navegador restaurar.
  const htmlFinal = imagens.length ? restaurarImagens(String(parsed.html), imagens) : String(parsed.html);
  const { catalogo: detectadas, manuais } = marcadoresDoHtml(htmlFinal);
  const validas = detectadas.filter((v) => permitidas.has(v));
  const desconhecidas = detectadas.filter((v) => !permitidas.has(v));

  return json({
    html: htmlFinal,
    variaveis: [...validas, ...manuais],
    desconhecidas,
    resumo: parsed.resumo ?? "Documento processado.",
    provedor,
  });
});
