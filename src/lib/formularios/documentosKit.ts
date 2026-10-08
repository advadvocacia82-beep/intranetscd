// Documentos automáticos (Procuração, Hipossuficiência, Contrato) gerados a partir
// de uma resposta de formulário. Texto fixo copiado fielmente dos modelos oficiais
// do escritório; campos ausentes ficam em branco ("____________"), nunca inventados.
//
// Formato do conteúdo (editável pelo usuário):
//   parágrafos separados por linha em branco;
//   "# " no início = título centralizado em negrito;
//   ">> " no início = parágrafo centralizado;
//   **texto** = negrito.

export type TipoDocumento = "procuracao" | "hipossuficiencia" | "contrato";

export const TIPOS_DOCUMENTO: { tipo: TipoDocumento; titulo: string; arquivo: string }[] = [
  { tipo: "procuracao", titulo: "Procuração Ad Judicia", arquivo: "PROCURACAO" },
  { tipo: "hipossuficiencia", titulo: "Declaração de Hipossuficiência", arquivo: "DECLARACAO_HIPOSSUFICIENCIA" },
  { tipo: "contrato", titulo: "Contrato de Honorários Advocatícios", arquivo: "CONTRATO_HONORARIOS" },
];

export const BRANCO = "____________";

export interface Qualificacao {
  nome: string;
  nacionalidade: string;
  estado_civil: string;
  profissao: string;
  email: string;
  cpf: string;
  rg: string;
  endereco: string;
  numero: string;
  complemento: string;
  bairro: string;
  cep: string;
  cidade: string;
  uf: string;
}

export interface CondicoesContrato {
  objeto: string;
  honorarios: string;
  forma_pagamento: string;
  instancia: string;
  foro: string;
}

export const CAMPOS_QUALIFICACAO: { chave: keyof Qualificacao; rotulo: string }[] = [
  { chave: "nome", rotulo: "Nome completo" },
  { chave: "nacionalidade", rotulo: "Nacionalidade" },
  { chave: "estado_civil", rotulo: "Estado civil" },
  { chave: "profissao", rotulo: "Profissão" },
  { chave: "cpf", rotulo: "CPF" },
  { chave: "rg", rotulo: "RG" },
  { chave: "email", rotulo: "E-mail" },
  { chave: "endereco", rotulo: "Endereço (rua)" },
  { chave: "numero", rotulo: "Número" },
  { chave: "complemento", rotulo: "Complemento" },
  { chave: "bairro", rotulo: "Bairro" },
  { chave: "cep", rotulo: "CEP" },
  { chave: "cidade", rotulo: "Cidade" },
  { chave: "uf", rotulo: "UF" },
];

const ALIASES: Record<keyof Qualificacao, string[]> = {
  nome: ["nome", "nome_completo"],
  nacionalidade: ["nacionalidade"],
  estado_civil: ["estado_civil"],
  profissao: ["profissao", "ocupacao"],
  email: ["email", "e_mail"],
  cpf: ["cpf"],
  rg: ["rg", "documento_identidade"],
  endereco: ["endereco", "logradouro", "rua"],
  numero: ["numero", "numero_residencia"],
  complemento: ["complemento"],
  bairro: ["bairro"],
  cep: ["cep"],
  cidade: ["cidade", "municipio"],
  uf: ["uf", "estado"],
};

function texto(v: unknown): string {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(texto).filter(Boolean).join(", ");
  return String(v).trim();
}

/** Extrai a qualificação das respostas. Nunca preenche com valores inventados. */
export function extrairQualificacao(
  dados: Record<string, unknown> | null | undefined,
  extra: { nome?: string | null; cpf?: string | null } = {},
): Qualificacao {
  const d = dados ?? {};
  const q = {} as Qualificacao;
  (Object.keys(ALIASES) as (keyof Qualificacao)[]).forEach((k) => {
    const achado = ALIASES[k].map((a) => texto(d[a])).find(Boolean);
    q[k] = achado ?? "";
  });
  if (!q.nome && extra.nome) q.nome = extra.nome.trim();
  if (!q.cpf && extra.cpf) q.cpf = extra.cpf.trim();
  return q;
}

export function condicoesVazias(): CondicoesContrato {
  return { objeto: "", honorarios: "", forma_pagamento: "", instancia: "1º Grau", foro: "Carutapera/MA" };
}

const v = (s: string) => (s && s.trim() ? s.trim() : BRANCO);

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Data por extenso no fuso America/Fortaleza, como nos modelos ("08 de Outubro de 2026"). */
export function dataExtenso(data: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(data).split("-");
  const [ano, mes, dia] = partes;
  return `${dia} de ${MESES[Number(mes) - 1]} de ${ano}`;
}

function enderecoCompleto(q: Qualificacao): string {
  const rua = q.endereco ? q.endereco : BRANCO;
  const num = q.numero ? `, Nº ${q.numero}` : `, Nº ${BRANCO}`;
  const comp = q.complemento ? `, ${q.complemento}` : "";
  const bairro = `, bairro ${v(q.bairro)}`;
  const cep = `, CEP ${v(q.cep)}`;
  const cidade = `, cidade de ${v(q.cidade)}/${v(q.uf)}`;
  return `${rua}${num}${comp}${bairro}${cep}${cidade}`;
}

/** Qualificação no padrão do contrato oficial. */
export function qualificacaoTexto(q: Qualificacao): string {
  const partes = [
    `**${v(q.nome).toUpperCase()}**`,
    q.nacionalidade || null,
    v(q.estado_civil).toLowerCase(),
    v(q.profissao).toLowerCase(),
    q.email ? `e-mail ${q.email}` : null,
    `inscrito(a) no CPF sob nº ${v(q.cpf)}`,
    `portador(a) do RG ${v(q.rg)}`,
    `residente e domiciliado(a) na ${enderecoCompleto(q)}.`,
  ].filter(Boolean);
  return partes.join(", ").replace(/,\s*residente/, ", residente");
}

const OUTORGADA =
  "**SUELI PEREIRA DIAS SOCIEDADE INDIVIDUAL DE ADVOCACIA**, pessoa jurídica de direito privado, inscrita no CNPJ sob nº 58.386.869/0001-04, com sede na Rua Deputado Manoel Ribeiro, nº 1112, Bairro Santa Luzia, Município de Carutapera, Estado do Maranhão, CEP: 65295-000, telefone: (98) 98594-6924 e endereço eletrônico Advadvocacia82@gmail.com, neste ato representada por sua titular **SUELI PEREIRA DIAS**, brasileira, casada, advogada inscrita na OAB/MA sob o nº 6.834, com escritório profissional sito à Rua Deputado Manoel Ribeiro, nº 1112, Bairro Santa Luzia, Município de Carutapera, Estado do Maranhão, onde recebe intimações, notificações e demais atos de praxe e estilo, nomeia e constitui como sua bastante procuradora a pessoa jurídica supracitada, para representar os interesses do outorgante junto a órgãos judiciais e extrajudiciais.";

export function gerarProcuracao(q: Qualificacao, data = new Date()): string {
  return [
    "# PROCURAÇÃO AD JUDICIA",
    "**OUTORGANTE:**",
    qualificacaoTexto(q),
    "**OUTORGADA:**",
    OUTORGADA,
    "**PODERES:** Por este instrumento particular de procuração, constituo meu bastante procurador o outorgado, concedendo-lhe os poderes da cláusula ad judicia et extra, para o foro em geral, podendo, portanto, promover quaisquer medidas judiciais ou administrativas, em qualquer instância, assinar termo, substabelecer com ou sem reserva de poderes, e praticar ainda, todos e quaisquer atos necessários e convenientes ao bom e fiel desempenho deste mandato.",
    "**PODERES ESPECÍFICOS:** A presente procuração outorga ao (à) Advogado (a) acima descrito, os poderes para, em nome do (a) outorgante, receber citação, confessar, reconhecer a procedência do pedido, transigir, firmar compromissos ou acordos, proceder a levantamento de alvarás judiciais, gerar senha de acesso do e-mail e do MEU INSS, desistir, renunciar ao direito sobre o qual se funda a ação, renunciar créditos e levantar alvará judicial decorrente ou não de RPV e Precatório, junto a qualquer agência bancária, receber valores na conta do(a) outorgao (a) créditos decorrentes de valores efetuados por meio de depósitos judiciais, devendo firmar recibos e dar quitação dos valores recebidos, ao direito sobre qual se funda a ação, dar quitação, bem como requer documentos perante qualquer órgão (privado ou público), pedir a justiça gratuita e assinar declaração de hipossuficiência econômica, em conformidade com a norma do art. 105 do CPC.",
    "Os poderes específicos acima outorgados poderão (ou não poderão) ser substabelecidos.",
    `>> Carutapera/MA, ${dataExtenso(data)}.`,
    ">> Ass.: ______________________________________________",
    `>> ${v(q.nome).toUpperCase()}`,
  ].join("\n\n");
}

export function gerarHipossuficiencia(q: Qualificacao, data = new Date()): string {
  return [
    "# DECLARAÇÃO DE HIPOSSUFICIÊNCIA",
    `Eu, **${v(q.nome).toUpperCase()}**, ${q.nacionalidade || "brasileiro(a)"}, ${v(q.estado_civil).toLowerCase()}, ${v(q.profissao).toLowerCase()}, portador(a) do documento de identidade RG nº ${v(q.rg)}, inscrito(a) no CPF sob o nº ${v(q.cpf)}, residente e domiciliado(a) na cidade de ${v(q.cidade)} - ${v(q.uf)}, declaro, para fins de pleito de concessão dos benefícios da gratuidade da justiça, ser pessoa pobre, nos termos da legislação vigente, e não possuir condições financeiras para arcar com as despesas processuais.`,
    "Com fundamento no inciso LXXIV, do art. 5º da Constituição Federal, e no artigo 98 do Código de Processo Civil (Lei nº 13.105/2015), solicito, assim, a concessão dos BENEFÍCIOS DA GRATUIDADE DA JUSTIÇA, por entender que preencho os requisitos legais.",
    "Declaro, ainda, estar ciente de que a presente declaração é prestada sob as penas da Lei nº 13.105/2015 (Código de Processo Civil) e da Lei nº 7.115/1983, e que, em caso de falsidade, estarei sujeito(a) às sanções criminais, civis e administrativas previstas na legislação aplicável.",
    `Carutapera, ${dataExtenso(data)}.`,
    "Assinatura: _______________________________",
    v(q.nome).toUpperCase(),
  ].join("\n\n");
}

export function gerarContrato(q: Qualificacao, c: CondicoesContrato, data = new Date()): string {
  const honor = c.honorarios.trim()
    ? c.honorarios.trim().replace(/[.;]\s*$/, "")
    : BRANCO;
  const pagamento = c.forma_pagamento.trim() ? ` ${c.forma_pagamento.trim().replace(/[.;]\s*$/, "")},` : "";
  return [
    "# CONTRATO DE PRESTAÇÃO DE SERVIÇOS E HONORÁRIOS ADVOCATÍCIOS",
    "CONTRATANTE (A):",
    qualificacaoTexto(q),
    "CONTRATADO (A)",
    OUTORGADA,
    "CLÁUSULAS E CONDIÇÕES:",
    `OBJETO\nO objeto deste contrato é ${v(c.objeto)}, pelo qual a CONTRATADA, obriga-se a oferecer a mais ampla defesa cabível, na instância de ${v(c.instancia)}.`,
    "INFORMAÇÕES DE ANDAMENTOS\nA CONTRATADA informará ao CONTRATANTE, verbalmente ou por escrito, o andamento de processos de interesse deste, sempre que solicitado.",
    "PODERES\nO CONTRATANTE outorgará poderes à CONTRATADA, mediante procuração, a fim de que possa representá-lo perante as repartições públicas competentes.",
    `HONORÁRIOS\nO CONTRATANTE obriga-se a pagar, a título de prestação de serviços, os honorários líquidos e certos de ${honor},${pagamento} cujo valor será efetuado em espécie no escritório de advocacia ou descontado do crédito a receber na ação promovida pelo CONTRATANTE, em que a CONTRATADA figura como patrona.`,
    "Depósitos poderão ser realizados mediante recibo ou mediante a **Chave PIX/CNPJ 58.386.869/0001-04, SUELI PEREIRA DIAS SOCIEDADE INDIVIDUAL DE ADVOCACIA, conta corrente nº 19954-0, agência nº 1049-9, Banco Bradesco, de titularidade da contratada.**",
    "Ou, alternativamente, pela **Chave PIX/e-mail: suelip.dias123@gmail.com, conta corrente nº 415754089, agência nº 0001, Banco Inter (077), igualmente de titularidade da SUELI PEREIRA DIAS SOCIEDADE INDIVIDUAL DE ADVOCACIA.**",
    "Parágrafo Único: A transação, mediante conciliação ou arbitragem, ou qualquer outra forma de solução extrajudicial do litígio entre o CONTRATANTE e a parte adversa, não prejudicará o direito da CONTRATADA ao recebimento dos honorários previstos neste instrumento.",
    "HONORÁRIOS DE SUCUMBÊNCIA\nOs honorários de sucumbência pertencem à advogada ora CONTRATADA. Caso haja morte ou incapacidade civil da mesma, seus sucessores ou representante legal receberão os honorários na proporção do trabalho realizado.",
    "PAGAMENTO\nO CONTRATANTE obriga-se a realizar o pagamento dos honorários referidos na cláusula 4 diretamente à CONTRATADA ou à conta judicial a ser ofertada em momento oportuno, em qualquer escritório desta ou diretamente à mesma.",
    "RECIBO\nA CONTRATADA emitirá recibo correspondente ao crédito que lhe fizerem o CONTRATANTE em pagamento de honorários advocatícios, caso estes sejam pagos pessoalmente em espécie.",
    "RESSARCIMENTO\nO CONTRATANTE custeará as despesas realizadas em seu interesse pela CONTRATADA, tais como emolumentos, custas, fotocópias, peças de agravos, honorários de perito, transporte, hospedagem, dentre outras que se fizerem necessárias ao fiel cumprimento do contrato, inclusive diárias e passagens para realização de atos processuais fora da Cidade de Carutapera/MA, quando necessário, sob pena de não realização do ato.",
    "ATRASO DE PAGAMENTO\nNo caso da CONTRATANTE atrasar o pagamento dos honorários ora convencionados, incorrerá em multa de 10% (dez por cento) do valor em atraso, juros de mora de 1% (um por cento) ao mês e correção monetária mensal pelo Índice Geral de Preços ao Mercado - medido pela Fundação Getúlio Vargas (IGPM/FGV) ou por outro índice que o venha a substituir.",
    "ACORDO, DESISTÊNCIA E RESCISÃO\nOs honorários também serão devidos integralmente sobre o valor do pedido ou do acordo, se, em qualquer fase processual, houver acordo entre os litigantes, rescisão deste contrato ou desistência da ação, sem a concordância expressa da CONTRATADA.",
    `FORO\nAs partes elegem como foro único e privilegiado a comarca de ${v(c.foro)}, para a solução de eventuais controvérsias decorrentes deste contrato, renunciando a qualquer outro.`,
    "Assim avençados., assinam o presente em duas vias de igual teor e forma, para os devidos fins de direito, juntamente com as testemunhas abaixo firmadas.",
    `Carutapera/MA, ${dataExtenso(data)}`,
    `Assinatura do CONTRATANTE:\n\n_______________________________________\n${v(q.nome).toUpperCase()}`,
    "Assinatura da CONTRATADA:\n\n_______________________________________\nSUELI PEREIRA DIAS SOCIEDADE INDIVIDUAL DE ADVOCACIA",
    "Testemunhas:",
    "Nome:________________________________________________\nCPF: ________________________________________________",
    "Nome:________________________________________________\nCPF: ________________________________________________",
  ].join("\n\n");
}

export function gerarDocumento(
  tipo: TipoDocumento,
  q: Qualificacao,
  c: CondicoesContrato,
  data = new Date(),
): string {
  if (tipo === "procuracao") return gerarProcuracao(q, data);
  if (tipo === "hipossuficiencia") return gerarHipossuficiencia(q, data);
  return gerarContrato(q, c, data);
}

/** Lista o que ainda está em branco (para avisar antes da geração definitiva). */
export function camposFaltantes(tipo: TipoDocumento, q: Qualificacao, c: CondicoesContrato): string[] {
  const base: (keyof Qualificacao)[] =
    tipo === "hipossuficiencia"
      ? ["nome", "estado_civil", "profissao", "rg", "cpf", "cidade", "uf"]
      : ["nome", "estado_civil", "profissao", "cpf", "rg", "endereco", "numero", "bairro", "cep", "cidade", "uf"];
  const faltam = base.filter((k) => !q[k]?.trim()).map((k) => CAMPOS_QUALIFICACAO.find((x) => x.chave === k)!.rotulo);
  if (tipo === "contrato") {
    if (!c.objeto.trim()) faltam.push("Objeto da contratação");
    if (!c.honorarios.trim()) faltam.push("Honorários");
  }
  return faltam;
}

// ---------- Estrutura para renderização ----------
export interface Trecho { texto: string; negrito: boolean }
export interface Bloco { tipo: "titulo" | "centro" | "paragrafo"; linhas: Trecho[][] }

export function trechos(linha: string): Trecho[] {
  const out: Trecho[] = [];
  linha.split(/(\*\*[^*]+\*\*)/g).forEach((p) => {
    if (!p) return;
    if (p.startsWith("**") && p.endsWith("**")) out.push({ texto: p.slice(2, -2), negrito: true });
    else out.push({ texto: p, negrito: false });
  });
  return out;
}

export function parseConteudo(conteudo: string): Bloco[] {
  return conteudo
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((b) => b.trimEnd())
    .filter((b) => b.trim())
    .map((b) => {
      if (b.startsWith("# ")) return { tipo: "titulo" as const, linhas: [[{ texto: b.slice(2).trim(), negrito: true }]] };
      if (b.startsWith(">> ")) return { tipo: "centro" as const, linhas: b.slice(3).split("\n").map(trechos) };
      return { tipo: "paragrafo" as const, linhas: b.split("\n").map(trechos) };
    });
}
