// Pós-processamento da transcrição (correção, ata, resumo, destaques...).
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { callAI, aiErrorStatus } from "../_shared/ai-client.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const ACOES: Record<string, string> = {
  limpar:
    "Limpe a transcrição bruta: corrija erros óbvios de reconhecimento de fala, ortografia e pontuação, remova hesitações e repetições involuntárias. NÃO resuma, NÃO invente conteúdo e preserve integralmente o que foi dito.",
  corrigir_portugues:
    "Corrija a gramática, ortografia e concordância do texto, preservando o conteúdo e o estilo de fala.",
  pontuacao: "Melhore apenas a pontuação e a divisão em parágrafos, sem alterar as palavras.",
  remover_repeticoes: "Remova repetições, vícios de linguagem e trechos redundantes, mantendo todo o conteúdo relevante.",
  organizar_interlocutor:
    "Reorganize o texto por interlocutor, no formato 'Juiz:', 'Advogado:', 'Advogado da parte contrária:', 'Autor:', 'Réu:', 'Testemunha:', 'Perito:', 'Servidor:'. Quando não for possível identificar com segurança, use 'Pessoa 1', 'Pessoa 2', 'Pessoa 3'. Nunca invente falas.",
  resumo: "Crie um resumo objetivo em tópicos dos principais pontos tratados.",
  ata: "Redija uma ata de audiência formal, com cabeçalho, presentes identificados, síntese dos depoimentos, requerimentos das partes e deliberações do juízo.",
  decisoes: "Liste e destaque todas as decisões e determinações do juiz, citando o trecho correspondente.",
  depoimentos: "Extraia e destaque os depoimentos, separados por depoente.",
  perguntas: "Liste todas as perguntas feitas, indicando quem perguntou.",
  respostas: "Liste as respostas dadas, indicando quem respondeu e a pergunta correspondente.",
  relatorio: "Produza um relatório jurídico estruturado: objeto da audiência, partes, síntese fática, pontos controvertidos, prova produzida, decisões e recomendações práticas.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const body = await req.json();
    const texto = String(body?.texto ?? "").slice(0, 400000);
    const acao = String(body?.acao ?? "limpar");
    const instrucoes = String(body?.instrucoes ?? "").slice(0, 4000);
    const timestamps = String(body?.timestamps ?? "nenhum");

    if (!texto.trim()) return json({ error: "Texto obrigatório" }, 400);
    const tarefa = ACOES[acao];
    if (!tarefa) return json({ error: "Ação inválida" }, 400);

    let tsRegra = "";
    if (timestamps === "fala")
      tsRegra =
        "Mantenha/insira marcações de tempo aproximadas [hh:mm:ss] no início de cada fala, usando as marcações de parte já existentes como referência.";
    else if (timestamps === "minuto")
      tsRegra = "Mantenha/insira marcações de tempo aproximadas [hh:mm] a cada minuto de conteúdo.";
    else tsRegra = "Não inclua marcações de tempo.";

    const system = `Você é um especialista em transcrição forense e redação jurídica brasileira.
Tarefa: ${tarefa}
${tsRegra}
Regras: responda em português do Brasil, sem comentários seus, sem markdown de bloco de código, entregando apenas o texto final.
${instrucoes ? `Instruções adicionais do usuário: ${instrucoes}` : ""}`;

    const { text, model } = await callAI({
      system,
      prompt: texto,
      maxTokens: 8000,
    });

    return json({ resultado: text, modelo: model });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[transcricao-pos-processar]", msg);
    return json({ error: msg }, aiErrorStatus(msg));
  }
});
