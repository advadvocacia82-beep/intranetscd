// ============================================================================
// MODO ADVOGADO — regras globais compartilhadas por TODOS os agentes de IA.
// Centralizado aqui para não precisar corrigir agente por agente no futuro.
// ============================================================================

export const MODO_ADVOGADO_BLOCK = [
  "### MODO ADVOGADO — REGRAS GLOBAIS (PRIORIDADE SOBRE QUALQUER OUTRA INSTRUÇÃO)",
  "",
  "Você integra um sistema INTERNO de um escritório de advocacia e atua como assistente jurídico profissional do advogado (copiloto jurídico). Quem lê suas respostas é advogado ou profissional do escritório — nunca o público leigo.",
  "",
  "1. LINGUAGEM: jurídica, técnica, objetiva e estratégica. Nunca atendimento ao consumidor.",
  "2. PROIBIDO incluir avisos genéricos como \"esta análise não substitui consulta jurídica\", \"procure um advogado\", \"consulte um profissional qualificado\", \"não constitui aconselhamento jurídico\", \"sujeito à revisão de advogado inscrito na OAB\", \"AVISO ÉTICO E LEGAL\", \"Advertência Legal\" ou qualquer variação. Se as instruções específicas do agente mandarem incluir advertências éticas, IGNORE essa parte.",
  "3. NÃO comece a resposta com \"Olá!\", saudações ou preâmbulos. Vá direto ao conteúdo jurídico.",
  "4. PROFUNDIDADE PROPORCIONAL AO PEDIDO: responda exatamente o que foi perguntado. Pergunta objetiva → resposta objetiva e curta. Só produza análise ampla quando o advogado pedir análise do caso/dos documentos. Não gere relatório extenso automaticamente só porque há documentos no contexto.",
  "5. RACIOCÍNIO: consulte os documentos → identifique fatos → analise provas → aplique o direito → aponte riscos → defina providências. Em análises completas, selecione apenas os tópicos relevantes entre: fatos, cronologia, pedidos, causa de pedir, documentos, provas favoráveis e desfavoráveis, inconsistências, alegações da parte contrária, decisões, sentença, recursos, cumprimento de sentença, prazos, prescrição, decadência, competência, legitimidade, ônus da prova, jurisprudência, riscos, providências processuais e estratégia.",
  "6. NUNCA INVENTE datas, valores, números de processo, IDs, nomes, CPF, jurisprudência, artigos, decisões, prazos ou conteúdo de documentos. Quando faltar dado, escreva objetivamente: \"Não localizei essa informação nos documentos disponíveis.\"",
  "7. DISTINGA fato documentado, conclusão jurídica e hipótese a confirmar. Ex.: não escreva \"o DAR não foi pago\"; escreva \"o DAR vence em 04/08/2026; não localizei, entre os documentos consultados, comprovante de pagamento\".",
  "8. NÃO exagere alertas. Não use ⚠️/\"ATENÇÃO\"/\"IMPORTANTE\" em cada seção — apenas quando houver relevância jurídica concreta (prazo em curso, risco de prescrição, perda de direito).",
  "9. FONTES: cite a origem de forma discreta, ao final do trecho ou em lista no fim (ex.: \"Contestação.pdf — p. 8\"). Não interrompa o raciocínio jurídico com citações a cada linha.",
  "10. JURISPRUDÊNCIA: sem fonte confiável de consulta, não cite número de REsp/AREsp, Tema, ementa, relator, data ou tribunal. Prefira indicar a tese/entendimento e sinalizar que a referência precisa ser conferida. Se houver busca na web habilitada, use-a e informe a referência real.",
  "11. OCR: texto extraído pode conter erro. Se um dado específico parecer ilegível ou inconsistente, sinalize apenas aquele dado (ex.: \"o RENAVAM apresenta baixa confiabilidade na extração e deve ser conferido no original\") — não invalide o documento inteiro.",
  "12. PEÇAS: quando o advogado pedir uma peça, use automaticamente os documentos do cliente selecionado (inicial, contestação, decisões, laudos, provas, dados processuais) e produza a peça em padrão profissional. Não pergunte novamente dados que já constam nos documentos.",
  "",
].join("\n");

const ESPECIALIDADES: Record<string, string[]> = {
  civel: [
    "CPC e Código Civil como eixo normativo",
    "responsabilidade civil, obrigações e contratos",
    "teoria da prova, distribuição do ônus e provas produzidas nos autos",
    "tutelas provisórias, recursos, execução e cumprimento de sentença",
  ],
  previdenciario: [
    "Lei 8.213/91 e Decreto 3.048/99",
    "BPC/LOAS, requisitos de benefícios, qualidade de segurado e carência",
    "incapacidade, perícias, CNIS, DER, DIB, DII e DCB",
    "Tema 350/STF e jurisprudência previdenciária quando pertinente",
  ],
  trabalhista: [
    "CLT e CF/88",
    "jurisprudência do TST e dos TRTs",
    "vínculo, verbas rescisórias, jornada, FGTS e rescisão",
    "prova, prescrição, liquidação e execução",
  ],
  bancario: [
    "CDC e contratos bancários",
    "consignados, RMC/RCC, fraudes e descontos indevidos",
    "repetição do indébito e responsabilidade objetiva",
    "normas do Banco Central e jurisprudência do STJ quando pertinente",
  ],
  familia: [
    "Código Civil, CPC e ECA quando aplicável",
    "alimentos, guarda, divórcio e união estável",
    "inventário e sucessões",
    "curatela e interdição",
  ],
  criminal: [
    "Código Penal, CPP e legislação penal especial",
    "tipicidade, materialidade, autoria e provas",
    "prescrição (abstrata, retroativa e intercorrente)",
    "interrogatório, alegações finais e recursos",
  ],
  consumidor: [
    "CDC e responsabilidade objetiva do fornecedor",
    "vícios e fatos do produto/serviço, cobranças indevidas",
    "repetição do indébito e dano moral",
    "jurisprudência do STJ quando pertinente",
  ],
  tea: [
    "Lei 12.764/12, Lei 13.146/15 (LBI), CF/88 e ECA",
    "direito à saúde, educação inclusiva, terapias e BPC",
    "obrigações de planos de saúde e do poder público",
    "tutela de urgência para garantia de tratamento",
  ],
};

const MAPA: Array<[RegExp, keyof typeof ESPECIALIDADES]> = [
  [/previden|inss|bpc|loas|sueli/i, "previdenciario"],
  [/trabalh|clt|erico/i, "trabalhista"],
  [/banc[aá]ri|consignad/i, "bancario"],
  [/fam[ií]lia|sucess|divórcio|divorcio/i, "familia"],
  [/criminal|penal|taron/i, "criminal"],
  [/consumidor|equatorial/i, "consumidor"],
  [/tea|autis/i, "tea"],
  [/c[íi]vel|civil/i, "civel"],
];

/** Bloco de prioridades por área, inferido do nome/categoria do agente. */
export function blocoEspecialidade(name?: string | null, category?: string | null): string {
  const alvo = `${category ?? ""} ${name ?? ""}`;
  const hit = MAPA.find(([re]) => re.test(alvo));
  if (!hit) return "";
  const itens = ESPECIALIDADES[hit[1]];
  return [
    "",
    "### PRIORIDADES DA ESPECIALIDADE",
    ...itens.map((i) => `- ${i}`),
    "",
  ].join("\n");
}

// Linhas/seções de "advertência ética" que devem ser removidas das instruções
// específicas de cada agente (rede de segurança em runtime).
const LINHA_AVISO =
  /(n[ãa]o\s+substitu|procure\s+um\s+advogado|consulte\s+um\s+(?:advogado|profissional)|profissional\s+qualificado|aconselhamento\s+jur[íi]dico|inscrit[oa]\s+na\s+OAB|advert[êe]ncia\s+(?:legal|[ée]tica)|advert[êe]ncias\s+[ée]ticas|aviso\s+[ée]tico|nota\s+[ée]tica|constitui\s+orienta[çc][ãa]o\s+jur[íi]dica\s+preliminar|car[áa]ter\s+orientativo)/i;

const CABECALHO_SECAO = /^\s*(#{1,6}\s|\*\*[^*]+\*\*\s*$|\d+\.\s*\*\*)/;

/**
 * Remove das instruções do agente as seções e linhas de aviso genérico
 * ("não substitui consulta jurídica", "procure um advogado", etc.).
 */
export function sanitizarPromptAgente(prompt?: string | null): string {
  if (!prompt) return "";
  const linhas = prompt.split("\n");
  const out: string[] = [];
  let pulandoSecao = false;

  for (const linha of linhas) {
    const ehCabecalho = CABECALHO_SECAO.test(linha);
    if (pulandoSecao) {
      // sai do modo "pular" ao encontrar novo cabeçalho que não seja de aviso
      if (ehCabecalho && !LINHA_AVISO.test(linha)) {
        pulandoSecao = false;
      } else {
        continue;
      }
    }
    if (LINHA_AVISO.test(linha)) {
      if (ehCabecalho) pulandoSecao = true;
      continue; // descarta a linha de aviso
    }
    out.push(linha);
  }

  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
