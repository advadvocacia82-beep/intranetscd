// Modelos iniciais de formulários de captação.
// O modelo Geral é a base; as áreas herdam o Geral e acrescentam perguntas próprias.

import type { CampoFormulario, TipoCampo } from "./tipos";

type CampoModelo = Omit<CampoFormulario, "ordem" | "opcoes" | "condicao_valores"> & {
  opcoes?: string[];
  condicao_valores?: string[];
};

export const AREAS = [
  { valor: "geral", label: "Geral" },
  { valor: "previdenciario", label: "Previdenciário" },
  { valor: "bancario", label: "Bancário" },
  { valor: "familia", label: "Família" },
  { valor: "trabalhista", label: "Trabalhista" },
] as const;

export type AreaFormulario = (typeof AREAS)[number]["valor"];

export function rotuloArea(valor?: string | null): string {
  return AREAS.find((a) => a.valor === valor)?.label ?? "Geral";
}

const ASSUNTOS = ["Previdenciário", "Bancário", "Família", "Trabalhista", "Outro"];

function campo(
  chave: string,
  rotulo: string,
  tipo: TipoCampo,
  obrigatorio = false,
  extra: Partial<CampoModelo> = {}
): CampoModelo {
  return { chave, rotulo, tipo, obrigatorio, opcoes: [], condicao_valores: [], ...extra };
}

/** Perguntas do modelo Geral (base de todos). */
export const CAMPOS_GERAL: CampoModelo[] = [
  campo("nome", "Nome completo", "texto", true),
  campo("cpf", "CPF", "cpf", true),
  campo("nascimento", "Data de nascimento", "data", true),
  campo("telefone", "Telefone (WhatsApp)", "telefone", true),
  campo("cidade", "Cidade", "cidade", true),
  campo("assunto", "Assunto do caso", "escolha_unica", true, { opcoes: ASSUNTOS }),
  campo("resumo", "Resumo do caso", "texto_longo", true, {
    ajuda: "Conte com suas palavras o que aconteceu.",
  }),
  campo("parte_contraria", "Parte contrária (empresa, banco, órgão ou pessoa)", "texto", false),
  campo("tem_processo", "Já existe processo em andamento?", "sim_nao", true),
  campo("processo_numero", "Número do processo (se souber)", "texto", false, {
    condicao_chave: "tem_processo",
    condicao_valores: ["sim"],
  }),
  campo("prazo_audiencia", "Existe prazo ou audiência marcada? Quando?", "texto", false),
  campo("documentos", "Documentos", "anexo", false, {
    ajuda: "Fotografe pelo celular ou anexe imagens e PDFs (RG, CPF, comprovantes, contratos).",
  }),
];

const ESPECIFICOS: Record<Exclude<AreaFormulario, "geral">, CampoModelo[]> = {
  previdenciario: [
    campo("prev_beneficio", "Benefício pretendido", "escolha_unica", true, {
      opcoes: [
        "Aposentadoria por idade",
        "Aposentadoria rural",
        "BPC/LOAS deficiência",
        "BPC/LOAS idoso",
        "Auxílio por incapacidade",
        "Pensão por morte",
        "Outro",
      ],
    }),
    campo("prev_nit", "NIT / número do benefício", "texto", false),
    campo("prev_tempo_contribuicao", "Tempo de contribuição aproximado", "texto", false),
    campo("prev_pedido_inss", "Já pediu no INSS? Houve negativa?", "texto_longo", false),
    campo("prev_laudos", "Laudos e exames médicos", "anexo", false, {
      ajuda: "Envie laudos, exames e receitas, se houver.",
    }),
  ],
  bancario: [
    campo("banc_banco", "Banco ou financeira", "texto", true),
    campo("banc_contrato", "Número do contrato", "texto", false),
    campo("banc_tipo", "Tipo de problema", "escolha_unica", true, {
      opcoes: [
        "Empréstimo não reconhecido",
        "Descontos indevidos no benefício",
        "Juros abusivos / revisional",
        "Negativação indevida",
        "Superendividamento",
        "Outro",
      ],
    }),
    campo("banc_valor_parcela", "Valor da parcela", "texto", false),
    campo("banc_extratos", "Extratos e contratos", "anexo", false),
  ],
  familia: [
    campo("fam_tipo", "Assunto de família", "escolha_unica", true, {
      opcoes: ["Divórcio", "Guarda", "Alimentos", "Investigação de paternidade", "Inventário", "Outro"],
    }),
    campo("fam_conjuge", "Nome do cônjuge ou da outra parte", "texto", false),
    campo("fam_filhos", "Quantidade e idade dos filhos", "texto", false),
    campo("fam_acordo", "Existe acordo entre as partes?", "sim_nao", false),
    campo("fam_documentos", "Certidões (casamento, nascimento)", "anexo", false),
  ],
  trabalhista: [
    campo("trab_empregador", "Empresa empregadora", "texto", true),
    campo("trab_funcao", "Função exercida", "texto", false),
    campo("trab_periodo", "Período trabalhado (início e fim)", "texto", true),
    campo("trab_registro", "Trabalhou com registro em carteira?", "sim_nao", true),
    campo("trab_verbas", "O que está sendo cobrado", "escolha_multipla", false, {
      opcoes: [
        "Verbas rescisórias",
        "Horas extras",
        "Insalubridade / periculosidade",
        "Reconhecimento de vínculo",
        "Acidente de trabalho",
        "Outro",
      ],
    }),
    campo("trab_documentos", "Carteira de trabalho, contracheques e rescisão", "anexo", false),
  ],
};

export interface ModeloFormulario {
  nome: string;
  slug: string;
  area: AreaFormulario;
  descricao: string;
  campos: CampoFormulario[];
}

function montar(area: AreaFormulario): CampoFormulario[] {
  const base = [...CAMPOS_GERAL];
  const extras = area === "geral" ? [] : ESPECIFICOS[area];
  // Perguntas específicas entram antes dos anexos gerais.
  const anexoGeral = base.pop()!;
  const lista = [...base, ...extras, anexoGeral];
  return lista.map((c, i) => ({
    ...c,
    ordem: i,
    opcoes: c.opcoes ?? [],
    condicao_valores: c.condicao_valores ?? [],
    ajuda: c.ajuda ?? null,
    condicao_chave: c.condicao_chave ?? null,
  }));
}

export const MODELOS_INICIAIS: ModeloFormulario[] = [
  {
    nome: "Formulário Geral",
    slug: "geral",
    area: "geral",
    descricao: "Captação de clientes novos de qualquer área.",
    campos: montar("geral"),
  },
  {
    nome: "Formulário Previdenciário",
    slug: "previdenciario",
    area: "previdenciario",
    descricao: "Aposentadorias, BPC/LOAS, auxílios e pensões.",
    campos: montar("previdenciario"),
  },
  {
    nome: "Formulário Bancário",
    slug: "bancario",
    area: "bancario",
    descricao: "Empréstimos, descontos indevidos e revisionais.",
    campos: montar("bancario"),
  },
  {
    nome: "Formulário Família",
    slug: "familia",
    area: "familia",
    descricao: "Divórcio, guarda, alimentos e paternidade.",
    campos: montar("familia"),
  },
  {
    nome: "Formulário Trabalhista",
    slug: "trabalhista",
    area: "trabalhista",
    descricao: "Verbas, vínculo, horas extras e acidentes.",
    campos: montar("trabalhista"),
  },
];
