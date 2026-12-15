// Regras de exibição do módulo Notas Fiscais (puras: testadas no Vitest).
// As regras de emissão/duplicidade continuam em supabase/functions/_shared/nfse-regras.ts.

export type Tom = "verde" | "amarelo" | "cinza" | "vermelho";

export const STATUS_NOTA: Record<string, { label: string; tom: Tom }> = {
  AUTHORIZED: { label: "Autorizada", tom: "verde" },
  PENDENTE_ENVIO: { label: "Enviando", tom: "amarelo" },
  SCHEDULED: { label: "Agendada", tom: "amarelo" },
  SYNCHRONIZED: { label: "Na prefeitura", tom: "amarelo" },
  PROCESSING_CANCELLATION: { label: "Cancelando", tom: "amarelo" },
  CANCELED: { label: "Cancelada", tom: "cinza" },
  ERROR: { label: "Erro", tom: "vermelho" },
  FALHA_ENVIO: { label: "Falha no envio", tom: "vermelho" },
  CANCELLATION_DENIED: { label: "Cancelamento negado", tom: "vermelho" },
};
export const rotuloStatus = (s: string | null | undefined) => STATUS_NOTA[String(s)]?.label ?? String(s ?? "—");

export const STATUS_EM_ANDAMENTO = ["PENDENTE_ENVIO", "SCHEDULED", "SYNCHRONIZED", "PROCESSING_CANCELLATION"];
export const STATUS_FALHA = ["ERROR", "FALHA_ENVIO"];
export const STATUS_PROBLEMA = [...STATUS_FALHA, "CANCELLATION_DENIED"];

export interface NotaLike {
  id: string;
  status: string;
  asaas_payment_id?: string | null;
  asaas_customer_id?: string | null;
  customer_name?: string | null;
  numero?: string | null;
  valor?: number | string | null;
  data_efetiva?: string | null;
  created_at?: string | null;
  descricao_servico?: string | null;
  envio_status?: string | null;
  enviada_em?: string | null;
  erro?: string | null;
  pdf_storage_path?: string | null;
  substitui_nota_id?: string | null;
  impressa_em?: string | null;
  payload?: any;
  [k: string]: any;
}

/** Data da nota: a efetiva; sem ela, a de criação NO FUSO DE FORTALEZA. */
export function dataDaNota(n: Pick<NotaLike, "data_efetiva" | "created_at"> | null | undefined): string {
  if (n?.data_efetiva) return String(n.data_efetiva).slice(0, 10);
  if (!n?.created_at) return "";
  const d = new Date(n.created_at);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
}

/**
 * Nome do cliente da nota. Notas importadas do Asaas chegam sem nome: usa o cadastro
 * (asaas_customers) pelo asaas_customer_id ou pelo `customer` do payload.
 */
export function nomeDoCliente(n: NotaLike | null | undefined, nomesPorCliente: Map<string, string> | Record<string, string> | null | undefined): string | null {
  const proprio = String(n?.customer_name ?? "").trim();
  if (proprio) return proprio;
  const id = n?.asaas_customer_id || n?.payload?.customer || null;
  if (!id || !nomesPorCliente) return null;
  const achado = nomesPorCliente instanceof Map ? nomesPorCliente.get(String(id)) : nomesPorCliente[String(id)];
  return String(achado ?? "").trim() || null;
}

const criadaEm = (n: NotaLike) => String(n.created_at ?? "");
const maisRecentePrimeiro = (a: NotaLike, b: NotaLike) => criadaEm(b).localeCompare(criadaEm(a)) || String(b.id).localeCompare(String(a.id));

/** Falha (ERROR/FALHA_ENVIO) já resolvida: existe nota AUTORIZADA depois dela na mesma cobrança. */
export function falhaResolvida(n: NotaLike, todas: NotaLike[]): boolean {
  if (!STATUS_FALHA.includes(n.status) || !n.asaas_payment_id) return false;
  return todas.some((o) => o.id !== n.id && o.asaas_payment_id === n.asaas_payment_id && o.status === "AUTHORIZED" && criadaEm(o) >= criadaEm(n));
}

export interface GrupoNotas {
  chave: string;
  principal: NotaLike;
  /** tentativas com falha da mesma cobrança, recolhidas sob a principal */
  falhas: NotaLike[];
}

/**
 * Uma linha por cobrança: a nota principal é a autorizada (ou outra ativa); sem nota ativa, a mais recente.
 * As tentativas com FALHA_ENVIO/ERROR da mesma cobrança ficam recolhidas na principal.
 * Notas canceladas (documentos fiscais reais) e notas avulsas continuam com linha própria.
 */
export function agruparPorCobranca(notas: NotaLike[]): GrupoNotas[] {
  const porCobranca = new Map<string, NotaLike[]>();
  const ordem: { tipo: "cobranca" | "avulsa"; chave: string; nota?: NotaLike }[] = [];
  for (const n of notas) {
    if (!n.asaas_payment_id) { ordem.push({ tipo: "avulsa", chave: `nota:${n.id}`, nota: n }); continue; }
    const k = String(n.asaas_payment_id);
    if (!porCobranca.has(k)) { porCobranca.set(k, []); ordem.push({ tipo: "cobranca", chave: k }); }
    porCobranca.get(k)!.push(n);
  }
  const grupos: GrupoNotas[] = [];
  for (const item of ordem) {
    if (item.tipo === "avulsa") { grupos.push({ chave: item.chave, principal: item.nota!, falhas: [] }); continue; }
    const lista = [...porCobranca.get(item.chave)!].sort(maisRecentePrimeiro);
    const ativas = lista.filter((n) => !["CANCELED", ...STATUS_FALHA].includes(n.status));
    const principal = ativas.find((n) => n.status === "AUTHORIZED") ?? ativas[0] ?? lista[0];
    const falhas = lista.filter((n) => n.id !== principal.id && STATUS_FALHA.includes(n.status));
    grupos.push({ chave: `cobranca:${item.chave}`, principal, falhas });
    for (const n of lista) {
      if (n.id === principal.id || STATUS_FALHA.includes(n.status)) continue;
      grupos.push({ chave: `nota:${n.id}`, principal: n, falhas: [] });
    }
  }
  return grupos;
}

/**
 * "Precisam de atenção": erro/falha/cancelamento negado ainda NÃO resolvido, nota autorizada sem telefone
 * do cliente e envio ao cliente que falhou. Tentativa antiga já resolvida não conta.
 */
export function precisaDeAtencao(n: NotaLike, todas: NotaLike[]): boolean {
  if (STATUS_PROBLEMA.includes(n.status)) return !falhaResolvida(n, todas);
  if (n.status === "AUTHORIZED") return n.envio_status === "sem_telefone" || n.envio_status === "falhou";
  return false;
}

/** Fila "Para imprimir": nota autorizada, com o PDF oficial já guardado e ainda não impressa. */
export const paraImprimir = (n: NotaLike) => n.status === "AUTHORIZED" && !n.impressa_em && !!n.pdf_storage_path;
export const aguardandoLiberacao = (n: NotaLike) => n.status === "AUTHORIZED" && n.envio_status === "aguardando_liberacao";

/* ───────────── Envio ao cliente ───────────── */
export const ENVIO_ROTULO: Record<string, { label: string; tom: Tom }> = {
  aguardando_liberacao: { label: "Aguardando liberação", tom: "amarelo" },
  na_fila: { label: "Na fila", tom: "amarelo" },
  enviada: { label: "Enviada", tom: "verde" },
  falhou: { label: "Falhou", tom: "vermelho" },
  sem_telefone: { label: "Sem telefone", tom: "vermelho" },
};

export function situacaoEnvio(n: Pick<NotaLike, "status" | "envio_status" | "enviada_em">): { label: string; tom: Tom | null; quando: string | null } {
  const r = n.status === "AUTHORIZED" ? ENVIO_ROTULO[String(n.envio_status)] : null;
  if (!r) return { label: "—", tom: null, quando: null };
  return { ...r, quando: n.envio_status === "enviada" ? n.enviada_em ?? null : null };
}

/* ───────────── Histórico ───────────── */
const EVENTOS: Record<string, string> = {
  ENVIO_SOLICITADO: "Enviada ao Asaas",
  ENVIO_SEM_RESPOSTA: "Asaas não respondeu ao envio",
  ENVIO_RECUSADO: "Asaas recusou o envio",
  AGENDADA: "Agendada",
  EMISSAO_IMEDIATA_SOLICITADA: "Enviada à prefeitura",
  EMISSAO_IMEDIATA_RECUSADA: "Prefeitura recusou",
  EMISSAO_IMEDIATA_SEM_RESPOSTA: "Sem resposta ao enviar à prefeitura",
  REENVIO_SOLICITADO: "Reenviada à prefeitura",
  REENVIO_RECUSADO: "Reenvio recusado",
  REENVIO_ATUALIZACAO_RECUSADA: "Atualização da nota recusada",
  REENVIO_SEM_RESPOSTA: "Asaas não respondeu ao reenvio",
  VARREDURA: "Status conferido",
  CONSULTA: "Status conferido",
  CONSULTA_FALHOU: "Não foi possível conferir o status",
  IMPORTADA_DO_ASAAS: "Importada do Asaas",
  CANCELAMENTO_MOTIVO: "Motivo do cancelamento",
  CANCELAMENTO_SOLICITADO: "Cancelamento pedido",
  CANCELAMENTO_RECUSADO: "Cancelamento recusado",
  INVOICE_CREATED: "Criada no Asaas",
  INVOICE_UPDATED: "Atualizada no Asaas",
  INVOICE_SYNCHRONIZED: "Recebida pela prefeitura",
  INVOICE_AUTHORIZED: "Autorizada pela prefeitura",
  INVOICE_ERROR: "Prefeitura apontou erro",
  INVOICE_PROCESSING_CANCELLATION: "Prefeitura analisando o cancelamento",
  INVOICE_CANCELED: "Cancelada pela prefeitura",
  INVOICE_CANCELLATION_DENIED: "Prefeitura negou o cancelamento",
  SUBSTITUI_NOTA: "Emitida em substituição",
  SUBSTITUIDA_POR: "Substituída por outra nota",
  ENVIO_CLIENTE_AGUARDANDO: "Envio ao cliente aguardando liberação",
  ENVIO_LIBERADO: "Envio ao cliente liberado",
  ENVIO_CLIENTE_ENFILEIRADO: "Envio ao cliente na fila",
  ENVIO_CLIENTE_OK: "Enviada ao cliente pelo WhatsApp",
  ENVIO_CLIENTE_FALHOU: "Envio ao cliente falhou",
  ENVIO_CLIENTE_SEM_TELEFONE: "Cliente sem telefone para envio",
  ENVIO_CLIENTE_CANCELADO: "Envio ao cliente cancelado",
  IMPRESSA: "Impressa",
  IMPRESSAO_DIRETA_OK: "Impressa automaticamente",
  IMPRESSAO_DIRETA_FALHOU: "Impressão automática falhou",
  CONFIG_ALTERADA: "Configuração alterada",
};

/** Código do evento → texto em português. Código desconhecido vira texto legível, nunca o código cru. */
export function traduzirEvento(tipo: string | null | undefined): string {
  const t = String(tipo ?? "").trim();
  if (!t) return "Registro";
  if (EVENTOS[t]) return EVENTOS[t];
  const s = t.replace(/^INVOICE_/, "").replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Quando a mensagem é o JSON de erro do Asaas, mostra só o(s) "description". */
export function mensagemLegivel(msg: unknown): string | null {
  if (msg == null) return null;
  const texto = typeof msg === "string" ? msg.trim() : JSON.stringify(msg);
  if (!texto) return null;
  if (!/^[[{]/.test(texto)) return texto;
  try {
    const j = JSON.parse(texto);
    const lista = Array.isArray(j) ? j : Array.isArray(j?.errors) ? j.errors : [j];
    const descricoes = lista.map((e: any) => e?.description ?? e?.message ?? null).filter((x: any) => typeof x === "string" && x.trim());
    return descricoes.length ? [...new Set(descricoes)].join(" ") : null;
  } catch {
    return texto;
  }
}

export interface EventoLike { id: string; tipo: string; status_anterior?: string | null; status_novo?: string | null; mensagem?: string | null; created_at: string; [k: string]: any }

/** Tira do histórico as conferências de status repetidas que não mudaram nada. */
export function eventosRelevantes<T extends EventoLike>(eventos: T[]): T[] {
  return eventos.filter((e) => {
    if (e.tipo !== "CONSULTA" && e.tipo !== "VARREDURA") return true;
    return !!e.status_novo && e.status_novo !== e.status_anterior;
  });
}

/* ───────────── Erros em linguagem simples ───────────── */
export function explicarErro(n: Pick<NotaLike, "status" | "erro">): { titulo: string; oQueFazer: string; detalhe: string | null } | null {
  const detalhe = mensagemLegivel(n.erro);
  switch (n.status) {
    case "FALHA_ENVIO":
      return { titulo: "A nota não chegou ao Asaas.", oQueFazer: "Nada foi emitido. Confira o motivo abaixo e emita de novo.", detalhe };
    case "ERROR":
      return { titulo: "A prefeitura recusou esta nota.", oQueFazer: "Corrija o que a prefeitura apontou e use “Reenviar à prefeitura”. Se não souber corrigir, fale com a contabilidade.", detalhe };
    case "CANCELLATION_DENIED":
      return { titulo: "A prefeitura não aceitou o cancelamento.", oQueFazer: "Fale com a contabilidade; pode ser necessário fazer a substituição direto no Portal Nacional da NFS-e.", detalhe };
    default:
      return detalhe ? { titulo: "Atenção", oQueFazer: "", detalhe } : null;
  }
}

/* ───────────── Nota substituta ───────────── */
export type SituacaoSubstituta = "liberada" | "aguardando" | "negada" | "bloqueada";

/** A nota substituta só pode ser emitida depois que a antiga estiver CANCELADA. */
export function situacaoSubstituta(statusDaAntiga: string | null | undefined): SituacaoSubstituta {
  if (statusDaAntiga === "CANCELED") return "liberada";
  if (statusDaAntiga === "PROCESSING_CANCELLATION") return "aguardando";
  if (statusDaAntiga === "CANCELLATION_DENIED") return "negada";
  return "bloqueada";
}
export const podeEmitirSubstituta = (statusDaAntiga: string | null | undefined) => situacaoSubstituta(statusDaAntiga) === "liberada";

/* ───────────── Período ───────────── */
export function periodoAtalho(atalho: "este_mes" | "mes_passado", hojeISO: string): { de: string; ate: string } {
  const [a, m] = hojeISO.slice(0, 7).split("-").map(Number);
  const total = a * 12 + (m - 1) - (atalho === "mes_passado" ? 1 : 0);
  const ano = Math.floor(total / 12), mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const mm = String(mes).padStart(2, "0");
  return { de: `${ano}-${mm}-01`, ate: `${ano}-${mm}-${String(ultimo).padStart(2, "0")}` };
}

/* ───────────── Tomador e impostos (detalhe) ───────────── */
export function enderecoCompleto(c: any): string | null {
  if (!c) return null;
  const rua = [c.address, c.addressNumber].filter(Boolean).join(", ");
  const partes = [rua, c.complement, c.province, [c.cityName ?? c.city?.name ?? null, c.state].filter(Boolean).join("/"), c.postalCode].filter((x) => x && String(x).trim());
  return partes.length ? partes.join(" · ") : null;
}

const NOME_IMPOSTO: Record<string, string> = { iss: "ISS", pis: "PIS", cofins: "COFINS", csll: "CSLL", ir: "IR", inss: "INSS" };
/** Só as alíquotas maiores que zero. */
export function impostosComValor(impostos: any): { nome: string; aliquota: number }[] {
  if (!impostos || typeof impostos !== "object") return [];
  return Object.keys(NOME_IMPOSTO)
    .map((k) => ({ nome: NOME_IMPOSTO[k], aliquota: Number(impostos[k]) || 0 }))
    .filter((i) => i.aliquota > 0);
}
