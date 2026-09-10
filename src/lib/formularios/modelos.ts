// Modelos iniciais dos formulários de captação.
// Linguagem simples: nada de "requerente", "parte adversa", "demanda" etc.
// O Formulário Geral é dividido em etapas curtas; os formulários por assunto
// reaproveitam os dados básicos e já mostram as perguntas da área.

import type { CampoFormulario, TipoCampo } from "./tipos";

type CampoModelo = Partial<CampoFormulario> & {
  chave: string;
  rotulo: string;
  tipo: TipoCampo;
};

export const AREAS = [
  { valor: "geral", label: "Geral" },
  { valor: "inss", label: "INSS e benefícios" },
  { valor: "banco", label: "Banco, empréstimo ou desconto" },
  { valor: "familia", label: "Família, divórcio, filhos ou pensão" },
  { valor: "trabalho", label: "Trabalho ou emprego" },
  { valor: "outros", label: "Outros assuntos" },
] as const;

export type AreaFormulario = (typeof AREAS)[number]["valor"];

/** Áreas antigas continuam sendo exibidas com nome amigável. */
const AREAS_LEGADO: Record<string, string> = {
  previdenciario: "INSS e benefícios",
  bancario: "Banco, empréstimo ou desconto",
  trabalhista: "Trabalho ou emprego",
  familia: "Família, divórcio, filhos ou pensão",
};

export function rotuloArea(valor?: string | null): string {
  if (!valor) return "Geral";
  return AREAS.find((a) => a.valor === valor)?.label ?? AREAS_LEGADO[valor] ?? "Geral";
}

export const ASSUNTOS = [
  "INSS ou benefício",
  "Banco, empréstimo ou desconto",
  "Casamento, divórcio, filhos ou pensão",
  "Trabalho ou emprego",
  "Compra, produto ou serviço",
  "Inventário ou falecimento",
  "Processo criminal",
  "Outro assunto",
  "Não sei informar",
];

const SIM_NAO_NAOSEI = ["Sim", "Não", "Não sei"];

function c(
  chave: string,
  rotulo: string,
  tipo: TipoCampo,
  obrigatorio = false,
  extra: Partial<CampoModelo> = {}
): CampoModelo {
  return { chave, rotulo, tipo, obrigatorio, ...extra };
}

/** Aplica etapa e título a um bloco de perguntas. */
function etapa(numero: number, titulo: string, campos: CampoModelo[]): CampoModelo[] {
  return campos.map((campo) => ({ ...campo, etapa: numero, etapa_titulo: titulo }));
}

/** Perguntas que só aparecem quando o assunto escolhido casar. */
function seAssunto(valores: string[], campos: CampoModelo[]): CampoModelo[] {
  return campos.map((campo) => ({
    ...campo,
    condicao_chave: campo.condicao_chave ?? "assunto",
    condicao_valores: campo.condicao_valores ?? valores,
  }));
}

// ─── Blocos reutilizáveis ───────────────────────────────────

const CONTATO: CampoModelo[] = [
  c("nome", "Qual é o seu nome completo?", "texto", true),
  c("apelido", "Como você prefere ser chamado?", "texto"),
  c("telefone", "Qual é o seu telefone com WhatsApp?", "telefone", true),
  c("telefone2", "Você possui outro telefone?", "telefone"),
  c("email", "Qual é o seu e-mail?", "email"),
  c("cidade", "Em qual cidade e bairro você mora?", "cidade", true),
  c("melhor_horario", "Qual é o melhor horário para falarmos com você?", "escolha_unica", false, {
    opcoes: ["Manhã", "Tarde", "Noite", "Qualquer horário"],
  }),
];

const ASSUNTO: CampoModelo[] = [
  c("assunto", "Com o que você precisa de ajuda?", "escolha_unica", true, { opcoes: ASSUNTOS }),
  c("descricao", "Conte para nós, com suas palavras, o que aconteceu.", "texto_longo", true, {
    ajuda: "Conte quando começou, quem está envolvido e qual é o principal problema.",
  }),
  c("inicio_problema", "Quando esse problema começou?", "texto", false, {
    ajuda: "Pode ser aproximado, por exemplo: “março deste ano”.",
  }),
  c("outra_parte", "Quem é a outra pessoa, empresa, banco ou órgão envolvido?", "texto"),
  c("ja_tentou", "Você já tentou resolver esse problema?", "sim_nao_naosei"),
  c("ja_tentou_como", "Se tentou, o que aconteceu?", "texto_longo", false, {
    condicao_chave: "ja_tentou",
    condicao_valores: ["Sim"],
  }),
  c("expectativa", "O que você espera que o escritório ajude a resolver?", "texto_longo"),
];

const PROCESSO: CampoModelo[] = [
  c("foi_justica", "Você já procurou a Justiça sobre esse problema?", "sim_nao_naosei", false, {
    ajuda: "Justiça é quando um juiz já foi acionado, com ou sem advogado.",
  }),
  c("processo_numero", "Você sabe o número do processo?", "texto", false, {
    condicao_chave: "foi_justica",
    condicao_valores: ["Sim"],
  }),
  c("processo_cidade", "Em qual cidade o processo está?", "texto", false, {
    condicao_chave: "foi_justica",
    condicao_valores: ["Sim"],
  }),
  c("processo_advogado", "Você já possui advogado nesse processo?", "sim_nao_naosei", false, {
    condicao_chave: "foi_justica",
    condicao_valores: ["Sim"],
  }),
  c("processo_documento", "Quer enviar algum documento do processo?", "anexo", false, {
    condicao_chave: "foi_justica",
    condicao_valores: ["Sim"],
  }),
  c(
    "tem_data",
    "Você recebeu algum documento com audiência, perícia, pagamento ou outra data marcada?",
    "sim_nao_naosei"
  ),
  c("data_marcada", "Qual é a data?", "data", false, {
    condicao_chave: "tem_data",
    condicao_valores: ["Sim"],
  }),
  c("data_sabe_o_que", "Você sabe o que acontecerá nessa data?", "texto_longo", false, {
    condicao_chave: "tem_data",
    condicao_valores: ["Sim"],
  }),
  c("data_documento", "Quer enviar uma foto desse documento?", "foto", false, {
    condicao_chave: "tem_data",
    condicao_valores: ["Sim"],
  }),
];

const DADOS_PESSOAIS: CampoModelo[] = [
  c("cpf", "Qual é o seu CPF?", "cpf"),
  c("nascimento", "Qual é a sua data de nascimento?", "data"),
  c("estado_civil", "Qual é o seu estado civil?", "escolha_unica", false, {
    opcoes: ["Solteiro(a)", "Casado(a)", "União estável", "Separado(a)", "Divorciado(a)", "Viúvo(a)"],
  }),
  c("profissao", "Qual é a sua profissão?", "texto"),
  c("endereco", "Qual é o seu endereço?", "texto"),
];

const DOCUMENTOS: CampoModelo[] = [
  c("quer_enviar", "Quer enviar alguma foto ou documento para entendermos melhor?", "escolha_unica", false, {
    opcoes: ["Sim", "Agora não"],
  }),
  c("documentos", "Envie suas fotos e documentos", "anexo", false, {
    ajuda:
      "Envie somente documentos relacionados ao seu atendimento. Não envie senhas, códigos bancários ou dados de acesso.",
    condicao_chave: "quer_enviar",
    condicao_valores: ["Sim"],
  }),
];

const CONFIRMACAO: CampoModelo[] = [
  c("informacao_extra", "Deseja acrescentar alguma informação?", "texto_longo"),
  c(
    "autorizacao_dados",
    "Autorizo o escritório a utilizar estes dados somente para analisar meu atendimento.",
    "sim_nao",
    true
  ),
  c("confirma_verdade", "Confirmo que as informações enviadas são verdadeiras.", "sim_nao", true),
];

// ─── Blocos por assunto ─────────────────────────────────────

const BLOCO_INSS: CampoModelo[] = [
  c("inss_situacao", "Com qual situação você precisa de ajuda?", "escolha_unica", true, {
    opcoes: [
      "Aposentadoria",
      "Benefício por doença",
      "BPC/LOAS",
      "Pensão por morte",
      "Salário-maternidade",
      "Benefício cortado",
      "Pedido negado",
      "Outro",
      "Não sei",
    ],
  }),
  c("inss_pediu", "Você já fez um pedido no INSS?", "sim_nao_naosei"),
  c("inss_pedido_data", "Em que data você fez o pedido?", "data", false, {
    condicao_chave: "inss_pediu",
    condicao_valores: ["Sim"],
  }),
  c("inss_pedido_resposta", "Qual foi a resposta?", "texto_longo", false, {
    condicao_chave: "inss_pediu",
    condicao_valores: ["Sim"],
  }),
  c("inss_recebe", "Você recebe ou já recebeu algum benefício?", "sim_nao_naosei"),
  c("inss_doenca", "Possui alguma doença ou deficiência?", "sim_nao_naosei"),
  c("inss_dificuldade", "Essa situação dificulta seu trabalho ou sua vida diária?", "texto_longo"),
  c("inss_pericia", "Existe perícia marcada?", "sim_nao_naosei", false, {
    ajuda: "Perícia é o dia em que um médico do INSS avalia sua saúde.",
  }),
  c("inss_cadunico", "Possui CadÚnico atualizado?", "sim_nao_naosei"),
  c("inss_laudos", "Possui laudos, exames, receitas ou atestados? Pode enviar aqui.", "anexo", false, {
    ajuda: "Nunca informe a senha do Meu INSS.",
  }),
];

const BLOCO_BANCO: CampoModelo[] = [
  c("banco_nome", "Em qual banco aconteceu o problema?", "texto", true),
  c("banco_problema", "O que aconteceu?", "escolha_unica", true, {
    opcoes: [
      "Empréstimo que não reconheço",
      "Desconto no benefício",
      "Desconto no salário",
      "Cartão de crédito",
      "Pix ou transferência",
      "Golpe ou fraude",
      "Cobrança indevida",
      "Dívida ou negativação",
      "Outro",
    ],
  }),
  c("banco_quando", "Quando você percebeu o problema?", "texto"),
  c("banco_valor", "Qual é o valor aproximado?", "valor"),
  c("banco_continua", "A cobrança continua acontecendo?", "sim_nao_naosei"),
  c("banco_contratou", "Você reconhece ter contratado?", "sim_nao_naosei"),
  c("banco_contato", "Entrou em contato com o banco?", "sim_nao_naosei"),
  c("banco_resposta", "Qual foi a resposta do banco?", "texto_longo", false, {
    condicao_chave: "banco_contato",
    condicao_valores: ["Sim"],
  }),
  c("banco_documentos", "Possui extratos, contratos, faturas ou capturas de tela?", "anexo", false, {
    ajuda: "Nunca envie senha bancária, token, código de segurança ou senha do cartão.",
  }),
];

const BLOCO_FAMILIA: CampoModelo[] = [
  c("fam_situacao", "Com qual situação você precisa de ajuda?", "escolha_unica", true, {
    opcoes: [
      "Divórcio",
      "Pensão alimentícia",
      "Guarda dos filhos",
      "Visitas",
      "Reconhecimento de paternidade",
      "União estável",
      "Outro",
    ],
  }),
  c("fam_pessoas", "Quem são as pessoas envolvidas?", "texto_longo"),
  c("fam_filhos", "Existem filhos?", "sim_nao_naosei"),
  c("fam_filhos_idades", "Quantos filhos e quais são as idades?", "texto", false, {
    condicao_chave: "fam_filhos",
    condicao_valores: ["Sim"],
  }),
  c("fam_acordo", "Existe acordo entre vocês?", "sim_nao_naosei"),
  c("fam_decisao", "Já existe alguma decisão da Justiça?", "sim_nao_naosei"),
  c("fam_bens", "Existem bens para dividir?", "sim_nao_naosei"),
  c(
    "fam_urgencia",
    "Existe alguma situação urgente envolvendo criança, ameaça ou violência?",
    "sim_nao_naosei",
    false,
    {
      ajuda:
        "Se você estiver em perigo, procure imediatamente a polícia ou o serviço de emergência. Este formulário não atende situações emergenciais.",
    }
  ),
  c("fam_objetivo", "O que você deseja resolver?", "texto_longo"),
  c("fam_documentos", "Possui certidões ou documentos? Pode enviar aqui.", "anexo"),
];

const BLOCO_TRABALHO: CampoModelo[] = [
  c("trab_empresa", "Qual é o nome da empresa ou empregador?", "texto", true),
  c("trab_cidade", "Em qual cidade você trabalhava?", "texto"),
  c("trab_funcao", "Qual era o seu trabalho?", "texto"),
  c("trab_inicio", "Quando começou?", "texto"),
  c("trab_ainda", "Ainda está trabalhando lá?", "sim_nao_naosei"),
  c("trab_ultimo_dia", "Se saiu, qual foi o último dia?", "texto", false, {
    condicao_chave: "trab_ainda",
    condicao_valores: ["Não"],
  }),
  c("trab_carteira", "Sua carteira foi assinada?", "sim_nao_naosei"),
  c("trab_salario", "Qual era o salário aproximado?", "valor"),
  c("trab_problema", "O que aconteceu?", "escolha_unica", true, {
    opcoes: [
      "Demissão",
      "Salário não pago",
      "Horas extras",
      "Férias ou décimo terceiro",
      "Trabalho sem carteira assinada",
      "Acidente de trabalho",
      "Assédio",
      "Outro",
    ],
  }),
  c("trab_recebeu", "Recebeu algum valor quando saiu?", "sim_nao_naosei"),
  c("trab_jornada", "Em quais dias e horários você trabalhava?", "texto"),
  c(
    "trab_documentos",
    "Possui carteira de trabalho, contracheques, conversas ou recibos? Pode enviar aqui.",
    "anexo"
  ),
];

const BLOCO_CONSUMIDOR: CampoModelo[] = [
  c("cons_empresa", "Qual empresa ou pessoa vendeu o produto ou serviço?", "texto", true),
  c("cons_oque", "O que você comprou ou contratou?", "texto"),
  c("cons_quando", "Quando aconteceu?", "texto"),
  c("cons_valor", "Qual foi o valor?", "valor"),
  c("cons_pagamento", "Como você pagou?", "escolha_unica", false, {
    opcoes: ["Dinheiro", "Pix", "Cartão de débito", "Cartão de crédito", "Boleto", "Parcelado", "Outro"],
  }),
  c("cons_problema", "Qual foi o problema?", "texto_longo"),
  c("cons_tentou", "Tentou resolver com a empresa?", "sim_nao_naosei"),
  c("cons_resposta", "Qual foi a resposta?", "texto_longo", false, {
    condicao_chave: "cons_tentou",
    condicao_valores: ["Sim"],
  }),
  c("cons_documentos", "Possui nota fiscal, contrato, comprovante ou conversa?", "anexo"),
];

const BLOCO_INVENTARIO: CampoModelo[] = [
  c("inv_nome", "Qual é o nome da pessoa que faleceu?", "texto", true),
  c("inv_data", "Em que data ocorreu o falecimento?", "data"),
  c("inv_cidade", "Em qual cidade ela morava?", "texto"),
  c("inv_conjuge", "Deixou marido, esposa, companheiro ou companheira?", "sim_nao_naosei"),
  c("inv_filhos", "Deixou filhos?", "sim_nao_naosei"),
  c("inv_menores", "Existem filhos menores de idade?", "sim_nao_naosei"),
  c("inv_bens", "Deixou casa, terreno, veículo, dinheiro ou outros bens?", "texto_longo"),
  c("inv_dividas", "Deixou dívidas?", "sim_nao_naosei"),
  c("inv_testamento", "Existe testamento?", "sim_nao_naosei"),
  c("inv_iniciado", "Já foi iniciado inventário?", "sim_nao_naosei", false, {
    ajuda: "Inventário é o procedimento para dividir os bens de quem faleceu.",
  }),
  c("inv_documentos", "Possui certidão de óbito e documentos dos bens?", "anexo"),
];

const BLOCO_OUTRO: CampoModelo[] = [
  c("outro_relato", "Conte com suas palavras o que aconteceu.", "texto_longo", true),
  c("outro_envolvidos", "Quem está envolvido?", "texto"),
  c("outro_inicio", "Quando começou?", "texto"),
  c("outro_data", "Existe alguma data próxima?", "texto"),
  c("outro_documentos", "Quais documentos você possui? Pode enviar aqui.", "anexo"),
];

// ─── Montagem dos modelos ───────────────────────────────────

export interface ModeloFormulario {
  nome: string;
  slug: string;
  area: AreaFormulario;
  descricao: string;
  campos: CampoFormulario[];
}

function finalizar(campos: CampoModelo[]): CampoFormulario[] {
  return campos.map((campo, i) => ({
    chave: campo.chave,
    rotulo: campo.rotulo,
    tipo: campo.tipo,
    ajuda: campo.ajuda ?? null,
    obrigatorio: !!campo.obrigatorio,
    ordem: i,
    opcoes: campo.opcoes ?? [],
    condicao_chave: campo.condicao_chave ?? null,
    condicao_valores: campo.condicao_valores ?? [],
    etapa: campo.etapa ?? 1,
    etapa_titulo: campo.etapa_titulo ?? null,
    ativo: campo.ativo === undefined ? true : campo.ativo,
  }));
}

/** Formulário Geral: seis etapas + perguntas extras conforme o assunto. */
export const CAMPOS_GERAL: CampoFormulario[] = finalizar([
  ...etapa(1, "Contato", CONTATO),
  ...etapa(2, "Assunto", [
    ...ASSUNTO,
    ...seAssunto(["INSS ou benefício"], BLOCO_INSS.slice(0, 6)),
    ...seAssunto(["Banco, empréstimo ou desconto"], BLOCO_BANCO.slice(0, 5)),
    ...seAssunto(["Casamento, divórcio, filhos ou pensão"], BLOCO_FAMILIA.slice(0, 5)),
    ...seAssunto(["Trabalho ou emprego"], BLOCO_TRABALHO.slice(0, 5)),
    ...seAssunto(["Compra, produto ou serviço"], BLOCO_CONSUMIDOR.slice(0, 5)),
    ...seAssunto(["Inventário ou falecimento"], BLOCO_INVENTARIO.slice(0, 5)),
    ...seAssunto(["Processo criminal", "Outro assunto", "Não sei informar"], BLOCO_OUTRO.slice(0, 4)),
  ]),
  ...etapa(3, "Processo e datas", PROCESSO),
  ...etapa(4, "Dados pessoais", DADOS_PESSOAIS),
  ...etapa(5, "Documentos", DOCUMENTOS),
  ...etapa(6, "Confirmação", CONFIRMACAO),
]);

/** Formulário por assunto: contato, perguntas da área, documentos e confirmação. */
function porArea(bloco: CampoModelo[], tituloEtapa: string): CampoFormulario[] {
  return finalizar([
    ...etapa(1, "Contato", CONTATO),
    ...etapa(2, tituloEtapa, bloco),
    ...etapa(3, "Processo e datas", PROCESSO.filter((p) => !p.chave.startsWith("processo_documento"))),
    ...etapa(4, "Documentos", DOCUMENTOS),
    ...etapa(5, "Confirmação", CONFIRMACAO),
  ]);
}

export const MODELOS_INICIAIS: ModeloFormulario[] = [
  {
    nome: "Formulário Geral",
    slug: "geral",
    area: "geral",
    descricao: "Para qualquer assunto. As perguntas mudam conforme a escolha do cliente.",
    campos: CAMPOS_GERAL,
  },
  {
    nome: "INSS e benefícios",
    slug: "inss-beneficios",
    area: "inss",
    descricao: "Aposentadoria, benefício por doença, BPC/LOAS, pensão e benefícios cortados.",
    campos: porArea(BLOCO_INSS, "Seu benefício"),
  },
  {
    nome: "Banco, empréstimo ou desconto",
    slug: "banco-emprestimo",
    area: "banco",
    descricao: "Empréstimos não reconhecidos, descontos, cobranças, golpes e dívidas.",
    campos: porArea(BLOCO_BANCO, "O que aconteceu no banco"),
  },
  {
    nome: "Família, divórcio, filhos ou pensão",
    slug: "familia",
    area: "familia",
    descricao: "Divórcio, pensão, guarda, visitas, paternidade e união estável.",
    campos: porArea(BLOCO_FAMILIA, "Sua família"),
  },
  {
    nome: "Trabalho ou emprego",
    slug: "trabalho",
    area: "trabalho",
    descricao: "Demissão, salário, horas extras, carteira, acidente e assédio.",
    campos: porArea(BLOCO_TRABALHO, "Seu trabalho"),
  },
  {
    nome: "Outros assuntos",
    slug: "outros-assuntos",
    area: "outros",
    descricao: "Compras, serviços, inventário e demais situações.",
    campos: porArea(BLOCO_OUTRO, "Sua situação"),
  },
];

/** Perguntas usadas quando a equipe cria um formulário novo do zero. */
export const CAMPOS_NOVO: CampoFormulario[] = finalizar([
  ...etapa(1, "Contato", CONTATO.slice(0, 6)),
  ...etapa(2, "Assunto", ASSUNTO.slice(0, 3)),
  ...etapa(3, "Documentos", DOCUMENTOS),
  ...etapa(4, "Confirmação", CONFIRMACAO),
]);
