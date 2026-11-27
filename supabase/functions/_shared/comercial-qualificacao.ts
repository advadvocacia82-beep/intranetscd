// Protocolo de QUALIFICAÇÃO de leads do WhatsApp Comercial.
// Lógica PURA (sem imports Deno-only) — testável em vitest e usada por
// comercial-auto-agent e comercial-auto-qualify.
//
// Estado persistido em whatsapp_conversations.conversation_state.qualificacao
// (JSONB, sem migration): { campos, completude, proximo_campo, etapa, atualizado_em, ... }.
//
// Princípios:
// - Nunca inventar valores: o que não foi dito fica ausente.
// - Uma única pergunta por mensagem, sempre a PRÓXIMA campo faltante.
// - CPF completo nunca entra em prompt, resumo, CRM ou log.
import { PROMPT_PADRAO_QUALIFICACAO } from "./comercial-prompt-padrao.ts";

export { PROMPT_PADRAO_QUALIFICACAO };

export const TZ_FORTALEZA = "America/Fortaleza";
export const LIMIAR_HANDOFF = 80;
export const LIMITE_AUDIO_CHARS = 900;
export const MAX_PERGUNTAS_POR_CAMPO = 2;

// ───────────────────────── Tipos ─────────────────────────

export type CampoId =
  | "assunto"
  | "nome"
  | "situacao"
  | "cidade"
  | "urgencia"
  | "documentos"
  | "advogado_anterior"
  | "contato_preferencia";

export type AssuntoId =
  | "bpc_loas"
  | "autismo_tea"
  | "aposentadoria"
  | "incapacidade"
  | "inss_negado"
  | "pensao_morte"
  | "desconto_indevido"
  | "trabalhista"
  | "familia"
  | "outro";

export type SituacaoId =
  | "nao_deu_entrada"
  | "em_analise"
  | "negado"
  | "em_recurso"
  | "processo_judicial"
  | "beneficio_cessado"
  | "ja_recebe";

export type UrgenciaId = "alta" | "media" | "baixa";
export type Etapa = "inicio" | "coletando" | "completa" | "handoff";

export interface Campos {
  nome?: string;
  cidade?: string;
  assunto?: AssuntoId;
  assunto_detalhe?: string;
  situacao?: SituacaoId;
  urgencia?: UrgenciaId;
  urgencia_detalhe?: string;
  /** true = tem, false = não tem. Chaves: laudo, cnis, indeferimento, rg_cpf, cadunico, processo, nenhum. */
  documentos?: Record<string, boolean>;
  advogado_anterior?: boolean;
  contato_preferencia?: string;
}

export interface Qualificacao {
  campos: Campos;
  completude: number;
  proximo_campo: CampoId | null;
  etapa: Etapa;
  atualizado_em: string;
  /** Quantas vezes cada campo já foi perguntado (evita insistir). */
  perguntas?: Partial<Record<CampoId, number>>;
  handoff_motivo?: string | null;
  /** Fluxo do Formulário Geral (gravado por esta função e por aplicarFormularioNoLead). */
  formulario_enviado_em?: string | null;
  formulario_lembrete_em?: string | null;
  formulario_recusado?: boolean;
  formulario_preenchido?: boolean;
  formulario?: Record<string, any> | null;
}

export const ORDEM_PERGUNTAS: CampoId[] = [
  "assunto",
  "nome",
  "situacao",
  "cidade",
  "urgencia",
  "documentos",
  "advogado_anterior",
  "contato_preferencia",
];

export const PESOS: Record<CampoId, number> = {
  assunto: 25,
  nome: 15,
  situacao: 20,
  cidade: 10,
  urgencia: 10,
  documentos: 10,
  advogado_anterior: 5,
  contato_preferencia: 5,
};

export const ASSUNTO_LABEL: Record<AssuntoId, string> = {
  bpc_loas: "BPC/LOAS",
  autismo_tea: "Autismo/TEA",
  aposentadoria: "Aposentadoria",
  incapacidade: "Auxílio por incapacidade (auxílio-doença)",
  inss_negado: "Benefício do INSS negado",
  pensao_morte: "Pensão por morte",
  desconto_indevido: "Desconto indevido / consignado",
  trabalhista: "Trabalhista",
  familia: "Família",
  outro: "Outro assunto",
};

export const SITUACAO_LABEL: Record<SituacaoId, string> = {
  nao_deu_entrada: "ainda não deu entrada",
  em_analise: "pedido em análise",
  negado: "pedido negado/indeferido",
  em_recurso: "recurso em andamento",
  processo_judicial: "já existe processo judicial",
  beneficio_cessado: "benefício cessado/cortado",
  ja_recebe: "já recebe o benefício",
};

export const DOC_LABEL: Record<string, string> = {
  laudo: "laudo médico",
  cnis: "CNIS",
  indeferimento: "carta de indeferimento",
  rg_cpf: "RG/CPF",
  cadunico: "CadÚnico",
  processo: "número do processo",
  nenhum: "nenhum documento",
};

export const PERGUNTA_SUGERIDA: Record<CampoId, string> = {
  assunto:
    "Para eu te ajudar direitinho, me conta: seu caso é sobre qual assunto? Por exemplo BPC/LOAS, aposentadoria, auxílio por doença, INSS negado, desconto no benefício ou outro.",
  nome: "Como posso te chamar?",
  situacao:
    "Você já chegou a dar entrada no pedido? Se sim, o que o INSS respondeu? (Se for outro assunto, me diga em que pé está.)",
  cidade: "Em qual cidade você mora?",
  urgencia:
    "Existe algum prazo correndo ou algo urgente, como benefício cortado, perícia ou audiência marcada?",
  documentos:
    "Você já tem em mãos algum destes documentos: laudo médico, CNIS, carta de negativa do INSS, RG e CPF? Pode só me dizer quais você tem, sem enviar agora.",
  advogado_anterior: "Você já teve algum advogado cuidando desse caso?",
  contato_preferencia:
    "Qual o melhor jeito e horário para nossa equipe falar com você: ligação ou mensagem, de manhã, à tarde ou à noite?",
};

// ───────────────────────── Utilidades ─────────────────────────

export function norm(s: string | null | undefined): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

const CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;

/** Substitui qualquer CPF completo por máscara. */
export function mascararCpf(text: string | null | undefined): string {
  return (text || "").replace(CPF_RE, "[CPF omitido]");
}

function limpar(s: string, max = 120): string {
  return mascararCpf(s).replace(/\s+/g, " ").trim().slice(0, max);
}

const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
function tituloPtBr(s: string): string {
  return s
    .trim()
    .split(/\s+/)
    .map((w, i) => {
      const lw = w.toLowerCase();
      if (i > 0 && MINUSCULAS.has(lw)) return lw;
      return lw.charAt(0).toUpperCase() + lw.slice(1);
    })
    .join(" ");
}

// ───────────────────────── Telefone ─────────────────────────

/** Telefone BR canônico: 55 + DDD + número (com 9º dígito em celulares). null se inválido. */
export function normalizarTelefoneBR(raw: string | null | undefined): string | null {
  let d = (raw || "").replace(/\D/g, "");
  if (!d) return null;
  d = d.replace(/^0+/, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length === 10) {
    const ddd = d.slice(0, 2);
    const rest = d.slice(2);
    if (/^[6-9]/.test(rest)) d = `${ddd}9${rest}`;
  }
  if (d.length !== 10 && d.length !== 11) return null;
  return `55${d}`;
}

/** Igualdade de telefones ignorando 55 e 9º dígito. NUNCA compara por sufixo. */
export function mesmoTelefone(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizarTelefoneBR(a);
  const nb = normalizarTelefoneBR(b);
  return !!na && !!nb && na === nb;
}

/** Todas as grafias plausíveis armazenadas (para .in("telefone", ...)): com/sem 55, com/sem 9º dígito. */
export function variantesTelefone(raw: string | null | undefined): string[] {
  const n = normalizarTelefoneBR(raw);
  if (!n) return [];
  const local = n.slice(2); // DDD + número
  const out = new Set<string>([n, local]);
  if (local.length === 11 && local[2] === "9") {
    const sem9 = local.slice(0, 2) + local.slice(3);
    out.add(sem9);
    out.add(`55${sem9}`);
  }
  return [...out];
}

// ───────────────────────── Sinais de intenção ─────────────────────────

const HUMANO_TRIGGERS = [
  "falar com humano", "falar com atendente", "atendente humano", "falar com advogado",
  "falar com advogada", "falar com a dra", "falar com dra", "preciso de advogado",
  "preciso de advogada", "atendimento humano", "pessoa de verdade", "falar com uma pessoa",
  "falar com alguem",
];

export interface Sinais {
  humano: boolean;
  contratar: boolean;
  agendar: boolean;
  preco: boolean;
  frio: boolean;
}

export function detectarSinais(text: string | null | undefined): Sinais {
  const n = norm(text);
  return {
    humano: HUMANO_TRIGGERS.some((k) => n.includes(k)),
    contratar:
      /\b(quero|gostaria de|vou|desejo|queria)\s+(contratar|fechar|assinar)\b|podemos comecar|vamos comecar|quero comecar|como (eu )?contrato/.test(n),
    agendar:
      /\b(agendar|marcar\s+(uma\s+)?(consulta|reuniao|horario|atendimento|conversa)|quero\s+(uma\s+)?(consulta|reuniao))\b/.test(n),
    preco: /\b(preco|valor|quanto custa|honorario|orcamento|proposta|quanto cobram|quanto e)\b/.test(n),
    frio: /depois te falo|vou pensar|deixa pra depois|agora nao|sem interesse|nao quero mais/.test(n),
  };
}

// ───────────────────────── Extração por regras ─────────────────────────

const ASSUNTOS: { id: AssuntoId; re: RegExp }[] = [
  { id: "bpc_loas", re: /\b(bpc|loas)\b|beneficio de prestacao continuada|prestacao continuada/ },
  {
    id: "desconto_indevido",
    re: /desconto(s)? indevido|descontaram|consignado|emprestimo (no|do|em) (meu )?(beneficio|inss)|cobranca indevida|\brmc\b|cartao (de credito )?consignado/,
  },
  {
    id: "incapacidade",
    re: /auxilio[- ]?(doenca|por incapacidade|acidente)|incapacidade|encostad|afastad|invalidez|pericia (do|no) inss/,
  },
  { id: "aposentadoria", re: /aposent|tempo de contribuicao|revisao da vida toda/ },
  {
    id: "pensao_morte",
    re: /pensao por morte|pensao do (meu )?(marido|esposo|pai|mae|esposa|companheiro)|faleceu|viuv/,
  },
  { id: "autismo_tea", re: /autis|\btea\b|espectro/ },
  {
    id: "trabalhista",
    re: /trabalhista|demitid|demissao|fgts|rescisao|carteira assinada|horas extras|justa causa|verbas rescisorias/,
  },
  {
    id: "familia",
    re: /divorcio|pensao alimenticia|\bguarda\b|inventario|uniao estavel|separacao|\balimentos\b/,
  },
];

const RE_NEGADO = /negad|indefer|nao aprovou|nao aprovaram|recusaram|nao concederam|nao foi concedido|rejeitad/;

function detectarAssunto(n: string): { assunto?: AssuntoId; detalhe?: string } {
  let assunto: AssuntoId | undefined;
  for (const a of ASSUNTOS) {
    if (a.re.test(n)) {
      assunto = a.id;
      break;
    }
  }
  if (!assunto && /\binss\b/.test(n) && RE_NEGADO.test(n)) assunto = "inss_negado";
  let detalhe: string | undefined;
  if (assunto && assunto !== "autismo_tea" && /autis|\btea\b|espectro/.test(n)) detalhe = "autismo/TEA";
  return { assunto, detalhe };
}

function detectarSituacao(n: string): SituacaoId | undefined {
  if (
    /(nao|nunca)\s+(dei|fiz|pedi|requeri|entrei|solicitei)\b|ainda nao (dei|fiz|pedi|entrei)|quero (dar entrada|pedir|requerer|fazer o pedido)|nao tenho nenhum pedido/.test(n)
  )
    return "nao_deu_entrada";
  if (
    /(cessou|cessaram|cortaram|cortou|suspenderam|suspendeu|cancelaram|cancelou|bloquearam|bloqueou) (o |meu |minha |a )?(beneficio|auxilio|bpc|pagamento)|beneficio (foi |esta )?(cessado|cortado|suspenso|cancelado|bloqueado)|parou de pagar|deixou de receber|parei de receber/.test(n)
  )
    return "beneficio_cessado";
  if (
    /(entrei|dei entrada|fiz|apresentei|protocolei|estou com|ja tem|esta em)\s+(com |no |um |o |de )?(um )?recurso|recurso (em andamento|protocolado|na junta|foi protocolado)/.test(n)
  )
    return "em_recurso";
  if (RE_NEGADO.test(n)) return "negado";
  if (
    /processo judicial|acao judicial|na justica|juizado|ja entrei com (uma )?acao|(tenho|tem|ja tem) (um )?processo|processo em andamento|sentenca|audiencia/.test(n)
  )
    return "processo_judicial";
  if (
    /dei entrada|fiz o pedido|requeri|protocolei|em analise|aguardando|esperando (a )?(resposta|analise)|pendente|cumprimento de exigencia|pedi (o|a|meu|minha)/.test(n)
  )
    return "em_analise";
  if (/ja recebo|estou recebendo|recebo o beneficio|ja sou aposentad/.test(n)) return "ja_recebe";
  return undefined;
}

function detectarUrgencia(n: string, situacao?: SituacaoId): { urgencia?: UrgenciaId; detalhe?: string } {
  if (/sem pressa|sem urgencia|quando puder|nao tem pressa|so quero saber|so (estou )?pesquisando/.test(n))
    return { urgencia: "baixa", detalhe: "sem pressa" };
  if (/pericia (marcada|dia|agendada|amanha|na (segunda|terca|quarta|quinta|sexta))/.test(n))
    return { urgencia: "alta", detalhe: "perícia marcada" };
  if (/audiencia (marcada|dia|amanha|agendada)/.test(n)) return { urgencia: "alta", detalhe: "audiência marcada" };
  if (
    /prazo\s+(de recurso|para recorrer|esta (acabando|vencendo|correndo)|acaba|vence|termina|final|curto)|prazo correndo|perdi o prazo|ultimo dia|vence (hoje|amanha)/.test(n)
  )
    return { urgencia: "alta", detalhe: "prazo correndo" };
  if (/sem renda|passando (necessidade|fome|dificuldade)|nao tenho como (pagar|comer|sobreviver)/.test(n))
    return { urgencia: "alta", detalhe: "sem renda / necessidade" };
  if (/urgente|urgencia/.test(n)) return { urgencia: "alta", detalhe: "lead pediu urgência" };
  if (situacao === "beneficio_cessado") return { urgencia: "alta", detalhe: "benefício cessado" };
  return {};
}

const DOCS: { id: string; re: RegExp }[] = [
  { id: "laudo", re: /\b(laudo|relatorio medico|atestado)s?\b/g },
  { id: "cnis", re: /\bcnis\b|extrato previdenciario/g },
  {
    id: "indeferimento",
    re: /carta de (indeferimento|negativa)|carta do inss|comunicado de (decisao|indeferimento)|(?:tenho|possuo|guardei)\s+(?:o|a|um|uma)?\s*(?:indeferimento|negativa)/g,
  },
  { id: "rg_cpf", re: /\b(rg|cpf|identidade|cnh|documentos? pessoais)\b/g },
  { id: "cadunico", re: /cad ?unico|cadastro unico/g },
  { id: "processo", re: /numero do processo/g },
];

function ehNegado(antes: string): boolean {
  const seg = antes.split(/\bmas\b|\bporem\b|\bso que\b|[,;.!?]|\be (?=tenho|possuo|ja tenho)/).pop() || "";
  return /\b(nao|nem|sem|nunca|falta|faltou|perdi)\b/.test(seg.slice(-40));
}

function detectarDocumentos(n: string): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (/(nenhum|nao tenho) (documento|nada)|nao tenho documentos|sem documentos/.test(n)) {
    out.nenhum = true;
  }
  for (const d of DOCS) {
    d.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = d.re.exec(n))) {
      const neg = ehNegado(n.slice(0, m.index));
      // Se qualquer menção afirmar, mantém a afirmação mais recente; negativa explícita vence só se não houver positiva.
      if (neg) {
        if (out[d.id] === undefined) out[d.id] = false;
      } else {
        out[d.id] = true;
      }
    }
  }
  return out;
}

function detectarAdvogado(n: string): boolean | undefined {
  if (/(nunca (tive|tinha|contratei)|nao tenho|nao tive|sem) advogad|nunca tive (um )?advogad/.test(n)) return false;
  if (/\b(ja tive|tive|tenho|tinha|contratei|outro|meu)\s+(um |o |a )?(outro )?advogad|escritorio anterior/.test(n)) return true;
  return undefined;
}

function detectarContato(n: string): string | undefined {
  const partes: string[] = [];
  if (/de manha|pela manha|\bmanha\b/.test(n)) partes.push("manhã");
  if (/\btarde\b/.test(n)) partes.push("tarde");
  if (/\bnoite\b/.test(n)) partes.push("noite");
  if (/ligac|ligar|\bliga\b|ligue|telefone/.test(n)) partes.push("ligação");
  if (/por mensagem|pelo zap|whatsapp|escrito|\btexto\b|mensagem/.test(n)) partes.push("mensagem");
  if (/\baudio\b/.test(n)) partes.push("áudio");
  return partes.length ? partes.join(", ") : undefined;
}

const NOME_STOP = new Set([
  "mae", "pai", "filho", "filha", "esposa", "marido", "irmao", "irma", "avo", "neta", "neto", "tio", "tia",
  "advogado", "advogada", "cliente", "autista", "aposentado", "aposentada", "casado", "casada", "viuva", "viuvo",
]);
const NAO_NOME = new Set([
  "oi", "ola", "sim", "nao", "bom", "boa", "dia", "tarde", "noite", "obrigado", "obrigada", "ok", "tudo", "bem",
  "quero", "preciso", "gostaria", "tenho", "queria", "pode", "claro", "isso",
]);
const CIDADE_CORTE = /\s+(?:e|mas|porque|pois|que|desde|ha|faz|com|onde|tenho|preciso|quero|meu|minha|estou|ja|sou|moro)\b.*$/i;

function cortarNome(s: string): string | undefined {
  const cut = s.replace(/\s+(?:e|mas|que|moro|sou|tenho|preciso|quero|estou|vim|gostaria|queria)\b.*$/i, "").trim();
  const words = cut.split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 4) return undefined;
  if (words.some((w) => !/^[\p{L}'.]+$/u.test(w))) return undefined;
  if (NOME_STOP.has(norm(words[0]))) return undefined;
  if (words.length === 1 && NAO_NOME.has(norm(words[0]))) return undefined;
  if (cut.length < 2) return undefined;
  return tituloPtBr(cut);
}

function normalizarCidade(raw: string): string | undefined {
  let c = raw.replace(CIDADE_CORTE, "").trim();
  c = c.replace(/^(?:a |o |no |na |em )/i, "").trim();
  let uf = "";
  const m = c.match(/^(.+?)\s*[-\/]\s*([A-Za-z]{2})$/);
  if (m) {
    c = m[1].trim();
    uf = m[2].toUpperCase();
  }
  const words = c.split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 4) return undefined;
  if (words.some((w) => !/^[\p{L}'.]+$/u.test(w))) return undefined;
  const first = norm(words[0]);
  if (["menor", "maior", "familia", "idade", "novo", "nova"].includes(first)) return undefined;
  if (NAO_NOME.has(first)) return undefined;
  if (c.length < 2) return undefined;
  const t = tituloPtBr(c);
  return uf ? `${t}/${uf}` : t;
}

/**
 * Extrai campos de UMA mensagem do lead. `ultimoCampo` é o campo perguntado no turno anterior
 * (permite interpretar respostas curtas como "Imperatriz" ou "não").
 */
export function extrairCamposPorRegras(
  text: string | null | undefined,
  ctx: { ultimoCampo?: CampoId | null } = {},
): Campos {
  const t = (text || "").replace(/\s+/g, " ").trim();
  const out: Campos = {};
  if (!t) return out;
  const n = norm(t);
  const ultimo = ctx.ultimoCampo || null;

  // Assunto
  const { assunto, detalhe } = detectarAssunto(n);
  if (assunto) {
    out.assunto = assunto;
    if (detalhe) out.assunto_detalhe = detalhe;
  }

  // Situação
  const situacao = detectarSituacao(n);
  if (situacao) out.situacao = situacao;

  // Urgência
  const urg = detectarUrgencia(n, situacao);
  if (urg.urgencia) {
    out.urgencia = urg.urgencia;
    if (urg.detalhe) out.urgencia_detalhe = urg.detalhe;
  }

  // Documentos
  const docs = detectarDocumentos(n);
  if (Object.keys(docs).length) out.documentos = docs;

  // Advogado
  const adv = detectarAdvogado(n);
  if (adv !== undefined) out.advogado_anterior = adv;

  // Nome explícito
  const mNome = t.match(
    /\b(?:meu nome (?:é|e|eh)|me chamo|pode me chamar de|aqui (?:é|e|eh) (?:o|a)|meu nome:)\s+([\p{L}'.]+(?:\s+[\p{L}'.]+){0,4})/iu,
  );
  if (mNome) {
    const nome = cortarNome(mNome[1]);
    if (nome) out.nome = nome;
  } else {
    const mSou = t.match(/\bsou\s+(?:o|a)\s+([A-ZÀ-Ú][\p{L}']+(?:\s+[A-ZÀ-Ú][\p{L}']+){0,2})/u);
    if (mSou) {
      const nome = cortarNome(mSou[1]);
      if (nome) out.nome = nome;
    }
  }

  // Cidade explícita
  const cidadePats = [
    /\b(?:moro|mora|morando|resido|moramos|residimos)\s+(?:em|na cidade de|no municipio de|no município de|na|no)\s+([^\n,.;!?]+)/i,
    /\b(?:sou|somos|vim|venho)\s+(?:de|da cidade de)\s+([^\n,.;!?]+)/i,
    /\b(?:cidade|municipio|município)\s*(?:de|:)\s*([^\n,.;!?]+)/i,
    /\baqui\s+(?:em|na cidade de)\s+([^\n,.;!?]+)/i,
  ];
  for (const re of cidadePats) {
    const m = t.match(re);
    if (m) {
      const c = normalizarCidade(m[1]);
      if (c) {
        out.cidade = c;
        break;
      }
    }
  }

  // Respostas curtas ao campo perguntado
  const palavras = t.split(/\s+/).filter(Boolean);
  const soLetras = /^[\p{L}'. \/-]{2,60}$/u.test(t.replace(/[!?.,]+$/g, ""));
  const curto = palavras.length <= 4 && soLetras;
  if (ultimo === "nome" && !out.nome && curto) {
    const nome = cortarNome(t.replace(/[!?.,]+$/g, ""));
    if (nome) out.nome = nome;
  }
  if (ultimo === "cidade" && !out.cidade && curto) {
    const c = normalizarCidade(t.replace(/[!?.,]+$/g, ""));
    if (c) out.cidade = c;
  }
  if (ultimo === "assunto" && !out.assunto && t.length >= 3 && t.length <= 80 && !/^(oi|ola|bom dia|boa tarde|boa noite)\b/.test(n)) {
    out.assunto = "outro";
    out.assunto_detalhe = limpar(t, 80);
  }
  if (ultimo === "advogado_anterior" && out.advogado_anterior === undefined) {
    if (/^(sim|ja|ja tive|tive|tenho)\b/.test(n)) out.advogado_anterior = true;
    else if (/^(nao|nunca|ainda nao)\b/.test(n)) out.advogado_anterior = false;
  }
  if (ultimo === "urgencia" && !out.urgencia) {
    if (/^(nao|nenhum|nao tem|sem)\b/.test(n)) out.urgencia = "baixa";
    else if (/^(sim|tem|tenho)\b/.test(n)) {
      out.urgencia = "media";
      out.urgencia_detalhe = "lead confirmou prazo/urgência (sem detalhe)";
    }
  }
  if (ultimo === "documentos" && !out.documentos && /^(nao|nenhum|nada)\b/.test(n)) {
    out.documentos = { nenhum: true };
  }
  if (ultimo === "contato_preferencia" || /prefiro|melhor (horario|forma)|pode (me )?(ligar|chamar)|me (liga|ligue)/.test(n)) {
    const c = detectarContato(n);
    if (c) out.contato_preferencia = c;
  }
  return out;
}

/** Vale a pena gastar 1 chamada de IA? Texto longo/ambíguo em que as regras acharam pouco. */
export function deveUsarIA(
  text: string | null | undefined,
  extraidos: Campos,
  atuais: Campos,
): boolean {
  const t = (text || "").trim();
  if (t.length < 25 || t.split(/\s+/).length < 5) return false;
  const achados = Object.keys(extraidos).length;
  const faltando = ORDEM_PERGUNTAS.filter((c) => !temCampo(atuais, c) && !temCampo(extraidos, c)).length;
  return achados < 2 && faltando > 0;
}

// ───────────────────────── Extração por IA (JSON estrito) ─────────────────────────

const ASSUNTO_IDS = Object.keys(ASSUNTO_LABEL) as AssuntoId[];
const SITUACAO_IDS = Object.keys(SITUACAO_LABEL) as SituacaoId[];

export function montarPromptExtracaoIA(text: string, ultimaPergunta: CampoId | null): string {
  return (
    `Extraia dados de UMA mensagem de WhatsApp de um lead de escritório de advocacia (pt-BR).\n` +
    `Responda APENAS um JSON. Inclua SOMENTE campos que estejam explícitos na mensagem; se não foi dito, omita a chave. NUNCA invente.\n` +
    `Chaves permitidas: nome (string), cidade (string), assunto (${ASSUNTO_IDS.join("|")}), assunto_detalhe (string curta), ` +
    `situacao (${SITUACAO_IDS.join("|")}), urgencia (alta|media|baixa), urgencia_detalhe (string curta), ` +
    `documentos (objeto com chaves laudo, cnis, indeferimento, rg_cpf, cadunico, processo, nenhum e valores true/false), ` +
    `advogado_anterior (true/false), contato_preferencia (string curta).\n` +
    `NÃO extraia CPF, RG, endereço completo nem números de documento.\n` +
    (ultimaPergunta ? `A atendente acabou de perguntar sobre: ${ultimaPergunta}.\n` : "") +
    `Mensagem do lead: """${mascararCpf(text).slice(0, 800)}"""`
  );
}

function jsonSolto(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  const ini = s.indexOf("{");
  const fim = s.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return null;
  try {
    const p = JSON.parse(s.slice(ini, fim + 1));
    return p && typeof p === "object" && !Array.isArray(p) ? p : null;
  } catch {
    return null;
  }
}

/** Valida a saída da IA: só enums conhecidos; nome/cidade precisam aparecer no texto do lead. */
export function validarExtracaoIA(raw: unknown, textoLead: string): Campos {
  const obj = jsonSolto(raw);
  const out: Campos = {};
  if (!obj) return out;
  const nt = norm(textoLead);
  const noTexto = (v: string) => {
    const nv = norm(v).trim();
    return nv.length >= 2 && nt.includes(nv);
  };
  const str = (v: unknown, max = 80) => (typeof v === "string" ? limpar(v, max) : "");

  const nome = str(obj.nome, 60);
  if (nome && noTexto(nome) && /^[\p{L}'. ]+$/u.test(nome) && nome.split(/\s+/).length <= 5 && !NAO_NOME.has(norm(nome))) {
    out.nome = tituloPtBr(nome);
  }
  const cidade = str(obj.cidade, 60);
  if (cidade && noTexto(cidade.replace(/\s*[-\/]\s*[A-Za-z]{2}$/, "")) && /^[\p{L}'. \/-]+$/u.test(cidade)) {
    out.cidade = cidade.length <= 3 ? cidade : tituloPtBr(cidade.replace(/\s*[-\/]\s*([A-Za-z]{2})$/, "/$1").replace(/\/([a-z]{2})$/, (_m, u) => "/" + u.toUpperCase()));
  }
  if (typeof obj.assunto === "string" && (ASSUNTO_IDS as string[]).includes(obj.assunto)) out.assunto = obj.assunto as AssuntoId;
  const ad = str(obj.assunto_detalhe);
  if (ad) out.assunto_detalhe = ad;
  if (typeof obj.situacao === "string" && (SITUACAO_IDS as string[]).includes(obj.situacao)) out.situacao = obj.situacao as SituacaoId;
  if (obj.urgencia === "alta" || obj.urgencia === "media" || obj.urgencia === "baixa") out.urgencia = obj.urgencia;
  const ud = str(obj.urgencia_detalhe);
  if (ud) out.urgencia_detalhe = ud;
  if (obj.documentos && typeof obj.documentos === "object" && !Array.isArray(obj.documentos)) {
    const docs: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(obj.documentos as Record<string, unknown>)) {
      if (k in DOC_LABEL && typeof v === "boolean") docs[k] = v;
    }
    if (Object.keys(docs).length) out.documentos = docs;
  }
  if (typeof obj.advogado_anterior === "boolean") out.advogado_anterior = obj.advogado_anterior;
  const cp = str(obj.contato_preferencia, 60);
  if (cp) out.contato_preferencia = cp;
  return out;
}

// ───────────────────────── Estado: merge, completude, próximo campo ─────────────────────────

export function temCampo(c: Campos, campo: CampoId): boolean {
  switch (campo) {
    case "documentos":
      return !!c.documentos && Object.keys(c.documentos).length > 0;
    case "advogado_anterior":
      return typeof c.advogado_anterior === "boolean";
    default:
      return !!(c as Record<string, unknown>)[campo];
  }
}

/** Mescla campos novos sobre os anteriores. Valor novo vence, exceto "outro" sobre assunto específico. */
export function mesclarCampos(prev: Campos | null | undefined, novo: Campos | null | undefined): Campos {
  const out: Campos = { ...(prev || {}) };
  const n = novo || {};
  for (const k of Object.keys(n) as (keyof Campos)[]) {
    const v = n[k];
    if (v === undefined || v === null || v === "") continue;
    if (k === "documentos") {
      out.documentos = { ...(out.documentos || {}), ...(v as Record<string, boolean>) };
      // "nenhum" some quando o lead cita documento que tem.
      if (Object.entries(out.documentos).some(([id, val]) => id !== "nenhum" && val === true)) delete out.documentos.nenhum;
      continue;
    }
    if (k === "assunto" && v === "outro" && out.assunto && out.assunto !== "outro") continue;
    if (k === "assunto_detalhe" && out.assunto_detalhe && n.assunto === undefined) continue;
    (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

export function calcularCompletude(c: Campos): number {
  let total = 0;
  for (const campo of ORDEM_PERGUNTAS) if (temCampo(c, campo)) total += PESOS[campo];
  return Math.max(0, Math.min(100, total));
}

export function proximoCampo(c: Campos, perguntas: Qualificacao["perguntas"] = {}): CampoId | null {
  for (const campo of ORDEM_PERGUNTAS) {
    if (temCampo(c, campo)) continue;
    if ((perguntas?.[campo] || 0) >= MAX_PERGUNTAS_POR_CAMPO) continue; // não insiste
    return campo;
  }
  return null;
}

export function camposFaltantes(c: Campos): CampoId[] {
  return ORDEM_PERGUNTAS.filter((campo) => !temCampo(c, campo));
}

export interface DecisaoHandoff {
  handoff: boolean;
  motivo: "pediu_humano" | "quer_contratar" | "quer_agendar" | "completa" | "campos_esgotados" | "ja_encaminhado" | null;
}

export function decidirHandoff(q: Qualificacao, leadText: string | null | undefined): DecisaoHandoff {
  if (q.etapa === "handoff") return { handoff: true, motivo: "ja_encaminhado" };
  const s = detectarSinais(leadText);
  if (s.humano) return { handoff: true, motivo: "pediu_humano" };
  if (s.contratar) return { handoff: true, motivo: "quer_contratar" };
  if (s.agendar) return { handoff: true, motivo: "quer_agendar" };
  const c = q.campos;
  if (q.completude >= LIMIAR_HANDOFF && c.assunto && c.situacao) return { handoff: true, motivo: "completa" };
  if (!q.proximo_campo && c.assunto && q.completude >= 50) return { handoff: true, motivo: "campos_esgotados" };
  return { handoff: false, motivo: null };
}

export const MOTIVO_HANDOFF_LABEL: Record<string, string> = {
  pediu_humano: "lead pediu atendimento humano",
  quer_contratar: "lead quer contratar",
  quer_agendar: "lead quer agendar atendimento",
  completa: "qualificação completa",
  campos_esgotados: "informações disponíveis já coletadas",
  ja_encaminhado: "já encaminhado à equipe",
};

/**
 * Aplica a extração de uma mensagem ao estado anterior e recalcula completude, próximo campo e etapa.
 * Não incrementa `perguntas` (use registrarPergunta ao decidir o que perguntar).
 */
export function atualizarQualificacao(
  prev: Partial<Qualificacao> | null | undefined,
  extraidos: Campos,
  agora: Date = new Date(),
): Qualificacao {
  let campos = mesclarCampos(prev?.campos, extraidos);
  // O formulário preenchido tem prioridade sobre o extraído de mensagens.
  if (prev?.formulario_preenchido && prev.formulario) {
    campos = mesclarCampos(campos, camposDoFormulario(prev.formulario));
  }
  const perguntas = { ...(prev?.perguntas || {}) };
  const completude = calcularCompletude(campos);
  const proximo = proximoCampo(campos, perguntas);
  let etapa: Etapa = completude === 0 ? "inicio" : proximo ? "coletando" : "completa";
  if (prev?.etapa === "handoff") etapa = "handoff";
  return {
    ...(prev as Partial<Qualificacao>),
    campos,
    completude,
    proximo_campo: proximo,
    etapa,
    atualizado_em: agora.toISOString(),
    perguntas,
    handoff_motivo: prev?.handoff_motivo ?? null,
  };
}

/** Converte qualificacao.formulario (gravado pelo formulário geral) em campos de qualificação. */
export function camposDoFormulario(f: Record<string, any> | null | undefined): Campos {
  const out: Campos = {};
  if (!f || typeof f !== "object") return out;
  const txt = (k: string) => (typeof f[k] === "string" ? (f[k] as string).trim() : "");
  const cidade = txt("cidade");
  if (cidade && cidade.length <= 60 && !/\d{5,}/.test(cidade)) out.cidade = limpar(cidade, 60);
  const base = norm([txt("assunto"), txt("area"), txt("descricao")].join(" . "));
  const { assunto, detalhe } = detectarAssunto(base);
  if (assunto) {
    out.assunto = assunto;
    if (detalhe) out.assunto_detalhe = detalhe;
  } else if (txt("assunto")) {
    out.assunto = "outro";
    out.assunto_detalhe = limpar(txt("assunto"), 80);
  }
  const sit = detectarSituacao(norm([txt("descricao"), txt("ja_tentou")].join(" . ")));
  if (sit) out.situacao = sit;
  if (/^(sim|s|ja|yes)\b/.test(norm(txt("foi_justica")))) out.situacao = "processo_judicial";
  else if (!out.situacao && txt("ja_tentou")) out.situacao = /^(nao|nunca)\b/.test(norm(txt("ja_tentou"))) ? "nao_deu_entrada" : "em_analise";
  if (txt("processo_advogado")) out.advogado_anterior = true;
  if (txt("melhor_horario")) out.contato_preferencia = limpar(txt("melhor_horario"), 60);
  const urg = detectarUrgencia(norm(txt("descricao")), out.situacao);
  if (urg.urgencia) {
    out.urgencia = urg.urgencia;
    if (urg.detalhe) out.urgencia_detalhe = urg.detalhe;
  }
  const docs = detectarDocumentos(norm(txt("descricao")));
  if (Object.keys(docs).length) out.documentos = docs;
  return out;
}

export function registrarPergunta(q: Qualificacao): Qualificacao {
  if (!q.proximo_campo) return q;
  const perguntas = { ...(q.perguntas || {}) };
  perguntas[q.proximo_campo] = (perguntas[q.proximo_campo] || 0) + 1;
  return { ...q, perguntas };
}

export function marcarHandoff(q: Qualificacao, motivo: string): Qualificacao {
  return { ...q, etapa: "handoff", handoff_motivo: motivo, proximo_campo: null };
}

/** Lê o estado salvo com tolerância a formatos antigos/corrompidos. */
export function lerQualificacao(conversationState: unknown): Partial<Qualificacao> | null {
  if (!conversationState || typeof conversationState !== "object") return null;
  const q = (conversationState as Record<string, unknown>).qualificacao;
  if (!q || typeof q !== "object") return null;
  const o = q as Record<string, unknown>;
  return {
    campos: o.campos && typeof o.campos === "object" ? (o.campos as Campos) : {},
    completude: typeof o.completude === "number" ? o.completude : 0,
    proximo_campo: (o.proximo_campo as CampoId) || null,
    etapa: (["inicio", "coletando", "completa", "handoff"].includes(o.etapa as string) ? o.etapa : "inicio") as Etapa,
    atualizado_em: typeof o.atualizado_em === "string" ? o.atualizado_em : undefined,
    perguntas: o.perguntas && typeof o.perguntas === "object" ? (o.perguntas as Qualificacao["perguntas"]) : {},
    handoff_motivo: typeof o.handoff_motivo === "string" ? o.handoff_motivo : null,
    formulario_enviado_em: typeof o.formulario_enviado_em === "string" ? o.formulario_enviado_em : null,
    formulario_lembrete_em: typeof o.formulario_lembrete_em === "string" ? o.formulario_lembrete_em : null,
    formulario_recusado: o.formulario_recusado === true,
    formulario_preenchido: o.formulario_preenchido === true,
    formulario: o.formulario && typeof o.formulario === "object" ? (o.formulario as Record<string, any>) : null,
  };
}

/** Merge raso em conversation_state preservando todas as outras chaves. */
export function mesclarConversationState(
  atual: unknown,
  qualificacao: Qualificacao,
  extras: Record<string, unknown> = {},
): Record<string, unknown> {
  const base = atual && typeof atual === "object" && !Array.isArray(atual) ? (atual as Record<string, unknown>) : {};
  const qBase = (base.qualificacao && typeof base.qualificacao === "object" ? base.qualificacao : {}) as Record<string, any>;
  const merged: Record<string, any> = { ...qualificacao };
  // O formulário preenchido é gravado por outra função (formulario-publico): o valor mais fresco do banco vence.
  if (qBase.formulario_preenchido === true) {
    merged.formulario_preenchido = true;
    if (qBase.formulario) merged.formulario = qBase.formulario;
  }
  for (const k of ["formulario_enviado_em", "formulario_lembrete_em"] as const) {
    if (!merged[k] && qBase[k]) merged[k] = qBase[k];
  }
  if (qBase.formulario_recusado === true) merged.formulario_recusado = true;
  return { ...base, ...extras, qualificacao: merged };
}

// ───────────────────────── Formulário Geral ─────────────────────────

export const HORAS_ATE_LEMBRETE_FORMULARIO = 24;

export type AcaoFormulario = "enviar" | "reenviar" | "lembrete" | null;

export function pedeLinkFormulario(text: string | null | undefined): boolean {
  const n = norm(text);
  return /(manda|mande|envia|envie|passa|passe|cade|qual (e )?o|reenvia|reenvie|me da).{0,25}(link|formulario)|link do formulario|nao (recebi|achei|consegui abrir) (o )?(link|formulario)/.test(n);
}

export function recusaFormulario(text: string | null | undefined): boolean {
  const n = norm(text);
  return /(nao (consigo|quero|vou|posso|sei) (preencher|mexer|abrir|usar)|prefiro (nao preencher|conversar|falar|por aqui|por audio|escrever aqui)|sem formulario|nao gosto de formulario|nao tenho (como|tempo) (preencher|abrir)|pode ser (por aqui|aqui mesmo))/.test(n);
}

/**
 * Decide se o link do Formulário Geral deve ir NESTA resposta. O link é enviado uma única vez
 * (+ no máximo 1 lembrete após 24h sem preenchimento), ou quando o lead pedir de novo.
 * Sem link configurado, sem envio (nunca inventa link).
 */
export function decidirEnvioFormulario(args: {
  qualificacao: Qualificacao;
  link: string | null | undefined;
  leadText: string | null | undefined;
  handoff: boolean;
  agora?: Date;
}): { acao: AcaoFormulario; recusou: boolean } {
  const q = args.qualificacao;
  const recusou = recusaFormulario(args.leadText);
  if (!(args.link || "").trim()) return { acao: null, recusou };
  if (q.formulario_preenchido) return { acao: null, recusou };
  if (recusou) return { acao: null, recusou: true };
  if (pedeLinkFormulario(args.leadText)) return { acao: "reenviar", recusou: false };
  if (q.formulario_recusado) return { acao: null, recusou: false };
  if (args.handoff) return { acao: null, recusou: false };
  if (!q.formulario_enviado_em) {
    // Depois do acolhimento e de entender o assunto (ou já perguntado 1x), envia uma vez.
    const jaPerguntouAssunto = (q.perguntas?.assunto || 0) >= 1;
    if (q.campos.assunto || jaPerguntouAssunto) return { acao: "enviar", recusou: false };
    return { acao: null, recusou: false };
  }
  if (!q.formulario_lembrete_em) {
    const t = Date.parse(q.formulario_enviado_em);
    const agora = (args.agora || new Date()).getTime();
    if (Number.isFinite(t) && agora - t > HORAS_ATE_LEMBRETE_FORMULARIO * 3600_000) {
      return { acao: "lembrete", recusou: false };
    }
  }
  return { acao: null, recusou: false };
}

/** Registra o envio efetivo do link (chamar só após o envio bem-sucedido). */
export function registrarEnvioFormulario(q: Qualificacao, acao: AcaoFormulario, agora: Date = new Date()): Qualificacao {
  if (!acao) return q;
  const iso = agora.toISOString();
  if (acao === "lembrete") return { ...q, formulario_lembrete_em: iso };
  return { ...q, formulario_enviado_em: q.formulario_enviado_em || iso };
}

// ───────────────────────── Formato da resposta (áudio x texto) ─────────────────────────

export interface EntradaFormato {
  tipoMensagemLead: string | null | undefined;
  resposta: string;
  voiceHabilitada: boolean;
  voiceId: string | null | undefined;
  /** Resposta precisa ir como texto (ex.: contém link clicável do formulário). */
  forcarTexto?: boolean;
}

export interface DecisaoFormato {
  formato: "audio" | "texto";
  motivo: "link_formulario" | "lead_audio" | "lead_texto" | "voz_desabilitada" | "sem_voz" | "resposta_longa" | "resposta_vazia";
}

export function decidirFormato(e: EntradaFormato): DecisaoFormato {
  const t = (e.tipoMensagemLead || "").toLowerCase();
  if (t !== "audio" && t !== "ptt") return { formato: "texto", motivo: "lead_texto" };
  if (e.forcarTexto) return { formato: "texto", motivo: "link_formulario" };
  if (!e.voiceHabilitada) return { formato: "texto", motivo: "voz_desabilitada" };
  if (!e.voiceId) return { formato: "texto", motivo: "sem_voz" };
  const r = (e.resposta || "").trim();
  if (!r) return { formato: "texto", motivo: "resposta_vazia" };
  if (r.length > LIMITE_AUDIO_CHARS) return { formato: "texto", motivo: "resposta_longa" };
  return { formato: "audio", motivo: "lead_audio" };
}

/** Texto limpo para TTS: sem emojis, markdown, links ou barras. */
export function textoParaFala(text: string): string {
  return (text || "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>~]+/g, "")
    .replace(/\p{Extended_Pictographic}|️|‍/gu, "")
    .replace(/\s*\/\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ───────────────────────── Datas (Fortaleza) ─────────────────────────

export function formatarDataHoraFortaleza(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ_FORTALEZA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value || "";
  const hh = g("hour") === "24" ? "00" : g("hour");
  return `${g("day")}/${g("month")}/${g("year")} ${hh}:${g("minute")}`;
}

export function saudacaoFortaleza(d: Date = new Date()): "Bom dia" | "Boa tarde" | "Boa noite" {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ_FORTALEZA, hour: "2-digit", hour12: false }).format(d),
  ) % 24;
  if (h >= 5 && h < 12) return "Bom dia";
  if (h >= 12 && h < 18) return "Boa tarde";
  return "Boa noite";
}

// ───────────────────────── Bloco de prompt dinâmico ─────────────────────────

export const PLACEHOLDER_LINK_FORMULARIO = "{{LINK_FORMULARIO}}";

/** Substitui o placeholder pelo link; sem link, remove as linhas que o citam (nunca vaza o placeholder). */
export function aplicarLinkFormulario(prompt: string, link: string | null | undefined): string {
  const l = (link || "").trim();
  if (l) return prompt.split(PLACEHOLDER_LINK_FORMULARIO).join(l);
  return prompt
    .split("\n")
    .filter((ln) => !ln.includes(PLACEHOLDER_LINK_FORMULARIO))
    .join("\n");
}

export interface EntradaBloco {
  /** Link resolvido do Formulário Geral (null = não configurado). */
  linkFormulario?: string | null;
  /** O que fazer com o link NESTA resposta (decidirEnvioFormulario). */
  acaoFormulario?: AcaoFormulario;
  qualificacao: Qualificacao;
  handoff: DecisaoHandoff;
  nomeContatoWhatsApp?: string | null;
  primeiraResposta: boolean;
  formatoSaida: "audio" | "texto";
  dadosEscritorio?: string | null;
  agora?: Date;
}

function listarSabidos(c: Campos): string[] {
  const l: string[] = [];
  if (c.nome) l.push(`Nome: ${c.nome}`);
  if (c.assunto) l.push(`Assunto: ${ASSUNTO_LABEL[c.assunto]}${c.assunto_detalhe ? ` (${c.assunto_detalhe})` : ""}`);
  if (c.situacao) l.push(`Situação: ${SITUACAO_LABEL[c.situacao]}`);
  if (c.cidade) l.push(`Cidade: ${c.cidade}`);
  if (c.urgencia) l.push(`Urgência: ${c.urgencia}${c.urgencia_detalhe ? ` (${c.urgencia_detalhe})` : ""}`);
  if (c.documentos && Object.keys(c.documentos).length) l.push(`Documentos: ${resumoDocs(c.documentos)}`);
  if (typeof c.advogado_anterior === "boolean") l.push(`Já teve advogado: ${c.advogado_anterior ? "sim" : "não"}`);
  if (c.contato_preferencia) l.push(`Contato preferido: ${c.contato_preferencia}`);
  return l.map((x) => `- ${mascararCpf(x)}`);
}

function resumoDocs(d: Record<string, boolean>): string {
  if (d.nenhum) return "não tem nenhum documento em mãos";
  const tem = Object.entries(d).filter(([, v]) => v).map(([k]) => DOC_LABEL[k] || k);
  const nao = Object.entries(d).filter(([, v]) => !v).map(([k]) => DOC_LABEL[k] || k);
  const partes: string[] = [];
  if (tem.length) partes.push(`tem ${tem.join(", ")}`);
  if (nao.length) partes.push(`não tem ${nao.join(", ")}`);
  return partes.join("; ");
}

export function montarBlocoQualificacao(e: EntradaBloco): string {
  const q = e.qualificacao;
  const sabidos = listarSabidos(q.campos);
  const faltam = camposFaltantes(q.campos).map((c) => c);
  const rotulo: Record<CampoId, string> = {
    assunto: "assunto do caso",
    nome: "nome",
    situacao: "situação atual do pedido/processo",
    cidade: "cidade",
    urgencia: "urgência/prazo",
    documentos: "documentos que já tem",
    advogado_anterior: "se já teve advogado",
    contato_preferencia: "preferência de contato/horário",
  };
  const linhas: string[] = [];
  linhas.push("## PROTOCOLO DE QUALIFICAÇÃO (gerado pelo sistema — tem prioridade sobre instruções de coleta acima)");
  linhas.push(`Etapa: ${q.etapa} | Completude: ${q.completude}%`);
  if (e.nomeContatoWhatsApp && !q.campos.nome) {
    linhas.push(`Nome no perfil do WhatsApp (não confirmado): ${mascararCpf(e.nomeContatoWhatsApp)}`);
  }
  linhas.push("JÁ SABEMOS (não pergunte de novo):");
  linhas.push(sabidos.length ? sabidos.join("\n") : "- (nada ainda)");
  linhas.push(`AINDA FALTA: ${faltam.length ? faltam.map((c) => rotulo[c]).join("; ") : "nada"}`);

  if (e.handoff.handoff && e.handoff.motivo === "ja_encaminhado") {
    linhas.push(
      "ENCAMINHAMENTO: o caso JÁ foi encaminhado à equipe. Não repita a frase de encaminhamento nem faça perguntas de qualificação; responda só dúvidas simples e diga que um atendente continuará em breve.",
    );
  } else if (e.handoff.handoff) {
    linhas.push(
      `ENCAMINHAMENTO AGORA (${MOTIVO_HANDOFF_LABEL[e.handoff.motivo || ""] || "encaminhar"}): ` +
        `NÃO faça nova pergunta de qualificação. Agradeça pelas informações, diga que a equipe já recebeu o resumo do caso e que um atendente vai continuar o atendimento. ` +
        `Use exatamente a frase "Encaminhei seu atendimento para a nossa equipe". Se o lead quiser agendar, diga que a equipe confirma o horário com ele.`,
    );
  } else if (q.proximo_campo) {
    linhas.push(
      `PRÓXIMA PERGUNTA (faça SOMENTE esta, uma única pergunta nesta mensagem): ${rotulo[q.proximo_campo]}. ` +
        `Sugestão (adapte ao que o lead acabou de dizer, linguagem simples): "${PERGUNTA_SUGERIDA[q.proximo_campo]}"`,
    );
  } else {
    linhas.push("Não há mais perguntas de qualificação. Responda a dúvida do lead e informe que a equipe dará continuidade.");
  }

  if (e.primeiraResposta) {
    linhas.push(
      `PRIMEIRA RESPOSTA: comece com "${saudacaoFortaleza(e.agora)}", apresente-se em uma frase como assistente do escritório, responda ao que o lead disse e então faça a pergunta indicada.`,
    );
  } else {
    linhas.push("Não repita saudação nem apresentação; responda direto à última mensagem do lead.");
  }

  linhas.push(
    "REGRAS DO PROTOCOLO:",
    "- Exatamente UMA pergunta por mensagem, no máximo 3 frases curtas, tom acolhedor, sem juridiquês.",
    "- Não prometa ganho de causa nem prazo de resultado; não dê parecer jurídico nem diga se a pessoa 'tem direito'.",
    "- Não informe valores, honorários ou condições de pagamento a menos que estejam nos DADOS DO ESCRITÓRIO abaixo; senão diga que a equipe apresenta no atendimento.",
    "- Não invente dados do escritório (endereço, horários, equipe, prazos).",
    "- Não peça documentos sensíveis por áudio; peça que enviem por mensagem/foto no chat. Peça CPF somente se indispensável e NUNCA repita um CPF completo.",
    "- Se o lead pedir para falar com humano, contratar ou agendar, encaminhe sem insistir em perguntas.",
  );

  const link = (e.linkFormulario || "").trim();
  const f = q.formulario;
  if (q.formulario_preenchido && f) {
    const resumo = (Array.isArray(f.resumo) ? f.resumo : []).map((x: unknown) => mascararCpf(String(x))).join("\n").slice(0, 1400);
    linhas.push(
      `FORMULÁRIO JÁ PREENCHIDO PELO LEAD (fonte prioritária; NÃO refaça nenhuma pergunta já respondida abaixo):\n${resumo || "(sem detalhes)"}\n` +
        `Agradeça o preenchimento, confirme em até 2 linhas o que entendeu e pergunte SOMENTE o que ainda falta; depois siga para o atendente/agendamento. Não envie o link de novo.`,
    );
  } else if (e.acaoFormulario && link) {
    const quando =
      e.acaoFormulario === "lembrete"
        ? "O lead ainda não preencheu o formulário enviado antes: faça UM lembrete gentil, curto, com o link."
        : e.acaoFormulario === "reenviar"
          ? "O lead pediu o link de novo: reenvie o link."
          : "Envie UMA VEZ o link do formulário geral do escritório.";
    linhas.push(
      `FORMULÁRIO (ação desta mensagem): ${quando} Link: ${link}\n` +
        `Explique em 1 frase curta que o formulário serve para o escritório entender o caso e agilizar o atendimento, que leva poucos minutos e que dá para enviar fotos/documentos por lá. ` +
        `Escreva o link inteiro, sem encurtar. A conversa continua por aqui; o link não substitui a pergunta indicada. Não peça CPF nem documentos pelo WhatsApp: direcione ao formulário.`,
    );
  } else if (link && q.formulario_enviado_em) {
    linhas.push(
      `FORMULÁRIO: o link JÁ foi enviado — NÃO envie novamente (só se o lead pedir). Não peça CPF nem documentos pelo WhatsApp se o lead puder enviá-los pelo formulário.`,
    );
  } else if (q.formulario_recusado) {
    linhas.push("FORMULÁRIO: o lead prefere não preencher. Não insista; continue qualificando por conversa, uma pergunta por vez.");
  } else {
    linhas.push("FORMULÁRIO: nenhum link disponível agora — NÃO mencione formulário nem invente link; qualifique por conversa.");
  }

  if (e.dadosEscritorio && e.dadosEscritorio.trim()) {
    linhas.push(`DADOS DO ESCRITÓRIO (única fonte para informações do escritório):\n${mascararCpf(e.dadosEscritorio).slice(0, 1500)}`);
  }

  if (e.formatoSaida === "audio") {
    linhas.push(
      "FORMATO: o lead enviou ÁUDIO, então sua resposta será FALADA por voz. Escreva como fala: no máximo 500 caracteres, sem emojis, sem listas, sem links, sem markdown, números por extenso quando curtos. Não peça CPF nem dados sensíveis: peça que enviem por mensagem escrita.",
    );
  } else {
    linhas.push("FORMATO: responda por texto, curto, no máximo uma pergunta.");
  }
  return "\n\n" + linhas.join("\n");
}

// ───────────────────────── CRM ─────────────────────────

const INICIO_OBS = "[QUALIFICACAO-IA]";
const FIM_OBS = "[/QUALIFICACAO-IA]";

export function montarResumoCRM(q: Qualificacao, opts: { agora?: Date; motivoHandoff?: string | null } = {}): string {
  const c = q.campos;
  const faltam = camposFaltantes(q.campos).map((x) => PERGUNTA_ROTULO_CURTO[x]);
  const linhas = [
    `${INICIO_OBS} Atualizado em ${formatarDataHoraFortaleza(opts.agora || new Date())} (Fortaleza)`,
    `Assunto: ${c.assunto ? ASSUNTO_LABEL[c.assunto] + (c.assunto_detalhe ? ` (${c.assunto_detalhe})` : "") : "não informado"}`,
    `Situação: ${c.situacao ? SITUACAO_LABEL[c.situacao] : "não informada"}`,
    `Nome informado: ${c.nome || "não informado"} | Cidade: ${c.cidade || "não informada"}`,
    `Urgência: ${c.urgencia ? c.urgencia + (c.urgencia_detalhe ? ` (${c.urgencia_detalhe})` : "") : "não informada"}`,
    `Documentos: ${c.documentos && Object.keys(c.documentos).length ? resumoDocs(c.documentos) : "não informado"}`,
    `Já teve advogado: ${typeof c.advogado_anterior === "boolean" ? (c.advogado_anterior ? "sim" : "não") : "não informado"}`,
    `Contato preferido: ${c.contato_preferencia || "não informado"}`,
    `Completude: ${q.completude}% | Etapa: ${q.etapa}`,
    `Falta coletar: ${faltam.length ? faltam.join(", ") : "nada"}`,
  ];
  const mot = opts.motivoHandoff ?? q.handoff_motivo;
  if (mot) linhas.push(`Encaminhado à equipe: ${MOTIVO_HANDOFF_LABEL[mot] || mot}`);
  linhas.push(FIM_OBS);
  return mascararCpf(linhas.join("\n"));
}

const PERGUNTA_ROTULO_CURTO: Record<CampoId, string> = {
  assunto: "assunto",
  nome: "nome",
  situacao: "situação",
  cidade: "cidade",
  urgencia: "urgência",
  documentos: "documentos",
  advogado_anterior: "advogado anterior",
  contato_preferencia: "contato preferido",
};

/** Substitui (ou acrescenta) o bloco de qualificação preservando o resto das observações. */
export function mesclarObservacoes(antigas: string | null | undefined, resumo: string): string {
  const old = antigas || "";
  const i = old.indexOf(INICIO_OBS);
  const j = old.indexOf(FIM_OBS);
  if (i >= 0 && j > i) {
    return (old.slice(0, i).trimEnd() + "\n\n" + resumo + old.slice(j + FIM_OBS.length)).trim();
  }
  return (old.trim() ? old.trim() + "\n\n" : "") + resumo;
}

/**
 * REGRA DO DONO: a IA NÃO move leads no CRM. Etapa/status do pipeline são 100% manuais.
 * Mantida como constante explícita; nenhum caminho de código deste módulo a consulta para
 * ALTERAR leads existentes (ela só existiria para uma futura reativação consciente).
 */
export const AUTO_MOVER_ETAPA = false as const;

/** Sugestão (texto) para o humano — nunca altera status/etapa. */
export function sugestaoStatus(q: Qualificacao, sinais: Sinais, handoff: boolean): string {
  if (sinais.frio) return "IA sugere: lead frio (sinal de desinteresse)";
  if (handoff || sinais.contratar || sinais.agendar || q.completude >= LIMIAR_HANDOFF) return "IA sugere: lead qualificado/quente";
  if (q.completude > 0 || sinais.preco) return "IA sugere: lead em qualificação";
  return "IA sugere: lead novo";
}

export interface LeadExistente {
  id: string;
  pontuacao?: number | null;
  observacoes?: string | null;
}

/**
 * Patch seguro para lead EXISTENTE: somente pontuação, observações (resumo/sugestão),
 * vínculo com a conversa e updated_at. Garantido sem `etapa` nem `status`.
 */
export function montarPatchLeadExistente(args: {
  lead: LeadExistente;
  qualificacao: Qualificacao;
  sinais: Sinais;
  handoff: DecisaoHandoff;
  conversationId: string;
  agora?: Date;
}): Record<string, unknown> {
  const agora = args.agora || new Date();
  const resumo = montarResumoCRM(args.qualificacao, { agora, motivoHandoff: args.handoff.handoff ? args.handoff.motivo : null }) +
    "\n" + sugestaoStatus(args.qualificacao, args.sinais, args.handoff.handoff);
  return {
    pontuacao: calcularPontuacao({
      completude: args.qualificacao.completude,
      campos: args.qualificacao.campos,
      sinais: args.sinais,
      atual: args.lead.pontuacao,
    }),
    observacoes: mesclarObservacoes(args.lead.observacoes, resumo),
    whatsapp_conversation_id: args.conversationId,
    updated_at: agora.toISOString(),
  };
}

/** Lead NOVO: sempre na etapa inicial do funil, sem avançar. */
export const ETAPA_INICIAL_LEAD = "novo_lead";
export const STATUS_INICIAL_LEAD = "novo";

export function calcularPontuacao(args: {
  completude: number;
  campos: Campos;
  sinais: Sinais;
  atual?: number | null;
}): number {
  const atual = args.atual || 0;
  if (args.sinais.frio) return atual;
  let s = Math.round(args.completude * 0.6);
  if (args.sinais.contratar) s += 25;
  if (args.sinais.agendar) s += 15;
  if (args.sinais.humano) s += 10;
  if (args.sinais.preco) s += 5;
  if (args.campos.urgencia === "alta") s += 10;
  else if (args.campos.urgencia === "media") s += 5;
  if (args.campos.situacao === "negado" || args.campos.situacao === "beneficio_cessado") s += 5;
  return Math.max(atual, Math.max(0, Math.min(100, s)));
}
