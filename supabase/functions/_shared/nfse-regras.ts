// Regras puras do módulo NFS-e (sem dependências: testadas no Vitest).
import { ehErroDeEndereco } from "./nfse-endereco-regras.ts";

/** Status em que a nota ainda "ocupa" a cobrança (não pode emitir outra). */
/** "REMOVIDA_DA_FILA": nota de baixa manual que saiu da fila antes do envio (baixa desfeita). Mesma lista do índice único do banco. */
export const NF_STATUS_INATIVOS = ["CANCELED", "ERROR", "FALHA_ENVIO", "REMOVIDA_DA_FILA"];
/** Em andamento na tela. A varredura do servidor NÃO usa esta lista: "AGENDADA_BAIXA" ainda não foi ao Asaas e não pode ser conferida lá. */
export const NF_STATUS_EM_ANDAMENTO = ["AGENDADA_BAIXA", "PENDENTE_ENVIO", "SCHEDULED", "SYNCHRONIZED", "PROCESSING_CANCELLATION"];
export const PAGAMENTO_PAGO = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];

export function notaAtiva(status: string | null | undefined): boolean {
  return !!status && !NF_STATUS_INATIVOS.includes(status);
}

/** Pode emitir nova nota para a cobrança, dadas as notas já registradas para ela? */
export function podeEmitirParaCobranca(notasExistentes: { status: string }[]): boolean {
  return !notasExistentes.some((n) => notaAtiva(n.status));
}

/**
 * Faixas da série da DPS no padrão nacional, conforme a recusa devolvida pela prefeitura
 * ("utilize uma série nova entre 00001 e 49999 se usar Certificado Digital, ou entre
 * 80000 e 89999 se emitir sem certificado"). Quem usa certificado A1 NÃO pode usar 8xxxx.
 */
export function faixaSerieDps(comCertificado: boolean): { min: number; max: number; rotulo: string } {
  return comCertificado
    ? { min: 1, max: 49999, rotulo: "00001 e 49999" }
    : { min: 80000, max: 89999, rotulo: "80000 e 89999" };
}

export function serieDpsValida(serie: unknown, comCertificado: boolean): boolean {
  const s = String(serie ?? "").trim();
  if (!/^\d{1,5}$/.test(s)) return false;
  const n = Number(s);
  const f = faixaSerieDps(comCertificado);
  return n >= f.min && n <= f.max;
}

export function avisoSerieDps(comCertificado: boolean): string {
  return comCertificado
    ? `Série da DPS entre ${faixaSerieDps(true).rotulo} (emissão com certificado digital A1)`
    : `Série da DPS entre ${faixaSerieDps(false).rotulo} (emissão sem certificado, com CNPJ e senha do Portal Nacional)`;
}

/**
 * Nota com erro que continua presa à cobrança no Asaas. Enquanto ela existir, o Asaas recusa
 * uma nota nova ("Já existe uma nota fiscal agendada para essa cobrança"); por isso ela deve
 * ser reenviada (ou cancelada) em vez de criar outra. Devolve a mais recente.
 */
export function notaComErroDaCobranca<T extends { status?: string | null; dateCreated?: string | null; effectiveDate?: string | null }>(
  invoices: T[],
): T | null {
  const comErro = invoices.filter((i) => i.status === "ERROR");
  if (!comErro.length) return null;
  const quando = (i: T) => String(i.dateCreated ?? i.effectiveDate ?? "");
  return [...comErro].sort((a, b) => quando(b).localeCompare(quando(a)))[0];
}

export function erroDeNotaJaVinculada(msg: string | null | undefined): boolean {
  return /j[aá] existe (uma )?nota fiscal/i.test(String(msg ?? ""));
}

export interface ConfigAuto {
  emissao_automatica: boolean;
  incluir_baixas_manuais?: boolean | null;
  descricao_padrao: string | null;
  municipal_service_code: string | null;
  municipal_service_id: string | null;
}

/** Decide se a confirmação de pagamento deve gerar nota automática. */
export function deveEmitirAutomatico(
  cfg: ConfigAuto | null,
  statusPagamento: string,
  notasExistentes: { status: string }[],
): { emitir: boolean; motivo: string } {
  if (!cfg?.emissao_automatica) return { emitir: false, motivo: "emissão automática desligada" };
  if (!PAGAMENTO_PAGO.includes(statusPagamento)) return { emitir: false, motivo: "pagamento não confirmado" };
  if (!cfg.descricao_padrao?.trim()) return { emitir: false, motivo: "descrição padrão do serviço não configurada" };
  if (!cfg.municipal_service_code?.trim() && !cfg.municipal_service_id?.trim())
    return { emitir: false, motivo: "código de serviço não configurado" };
  if (!podeEmitirParaCobranca(notasExistentes)) return { emitir: false, motivo: "cobrança já possui nota" };
  return { emitir: true, motivo: "ok" };
}

/** Status do evento de webhook INVOICE_* → status da nota. */
export function statusDoEvento(evento: string, statusPayload?: string | null): string | null {
  const m: Record<string, string> = {
    INVOICE_AUTHORIZED: "AUTHORIZED",
    INVOICE_ERROR: "ERROR",
    INVOICE_CANCELED: "CANCELED",
    INVOICE_PROCESSING_CANCELLATION: "PROCESSING_CANCELLATION",
    INVOICE_CANCELLATION_DENIED: "CANCELLATION_DENIED",
    INVOICE_SYNCHRONIZED: "SYNCHRONIZED",
  };
  return m[evento] ?? statusPayload ?? null;
}

/* ═════════════ Tela, histórico, cancelamento/substituição e envio ao cliente ═════════════ */

export const NF_STATUS_FALHA = ["ERROR", "FALHA_ENVIO"];
export const NF_STATUS_ATENCAO = ["ERROR", "FALHA_ENVIO", "CANCELLATION_DENIED"];
export const ENVIO_STATUS = ["nao_enviar", "aguardando_liberacao", "na_fila", "enviada", "falhou", "sem_telefone"] as const;
export type EnvioStatus = (typeof ENVIO_STATUS)[number];

export type CorStatus = "verde" | "amarelo" | "cinza" | "vermelho";
const STATUS_INFO: Record<string, { rotulo: string; cor: CorStatus }> = {
  AUTHORIZED: { rotulo: "Autorizada", cor: "verde" },
  AGENDADA_BAIXA: { rotulo: "Emitindo", cor: "amarelo" },
  REMOVIDA_DA_FILA: { rotulo: "Saiu da fila", cor: "cinza" },
  PENDENTE_ENVIO: { rotulo: "Enviando", cor: "amarelo" },
  SCHEDULED: { rotulo: "Agendada", cor: "amarelo" },
  SYNCHRONIZED: { rotulo: "Na prefeitura", cor: "amarelo" },
  PROCESSING_CANCELLATION: { rotulo: "Cancelando", cor: "amarelo" },
  CANCELED: { rotulo: "Cancelada", cor: "cinza" },
  ERROR: { rotulo: "Erro", cor: "vermelho" },
  FALHA_ENVIO: { rotulo: "Falha no envio", cor: "vermelho" },
  CANCELLATION_DENIED: { rotulo: "Cancelamento negado", cor: "vermelho" },
};
export const NF_STATUS_ROTULOS: Record<string, string> = Object.fromEntries(Object.entries(STATUS_INFO).map(([k, v]) => [k, v.rotulo]));
export function rotuloStatus(s: string | null | undefined): string { return STATUS_INFO[String(s)]?.rotulo ?? String(s ?? "—"); }
export function corDoStatus(s: string | null | undefined): CorStatus { return STATUS_INFO[String(s)]?.cor ?? "cinza"; }

export interface NotaResumo {
  id: string; status: string; asaas_payment_id?: string | null; created_at?: string | null;
  envio_status?: string | null; impressa_em?: string | null; na_fila_impressao?: boolean | null;
  baixa_desfeita_em?: string | null;
}
export interface GrupoNotas<T> { chave: string; principal: T; falhas: T[]; anteriores: T[] }

const maisRecentePrimeiro = <T extends NotaResumo>(a: T, b: T) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""));

/**
 * Uma linha por cobrança: a nota principal é a autorizada; sem ela, a que ainda está ativa;
 * sem ela, a mais recente. As tentativas com falha da mesma cobrança ficam recolhidas.
 * Notas avulsas (sem cobrança) aparecem cada uma na sua linha.
 */
export function agruparPorCobranca<T extends NotaResumo>(notas: T[]): GrupoNotas<T>[] {
  const porCobranca = new Map<string, T[]>();
  const grupos: GrupoNotas<T>[] = [];
  for (const n of notas) {
    if (!n.asaas_payment_id) { grupos.push({ chave: n.id, principal: n, falhas: [], anteriores: [] }); continue; }
    const l = porCobranca.get(n.asaas_payment_id) ?? [];
    l.push(n); porCobranca.set(n.asaas_payment_id, l);
  }
  for (const [chave, lista] of porCobranca) {
    const ord = [...lista].sort(maisRecentePrimeiro);
    const principal = ord.find((n) => n.status === "AUTHORIZED") ?? ord.find((n) => notaAtiva(n.status)) ?? ord[0];
    const resto = ord.filter((n) => n !== principal);
    grupos.push({
      chave, principal,
      falhas: resto.filter((n) => NF_STATUS_FALHA.includes(n.status)),
      anteriores: resto.filter((n) => !NF_STATUS_FALHA.includes(n.status)),
    });
  }
  return grupos.sort((a, b) => maisRecentePrimeiro(a.principal, b.principal));
}

/** A baixa foi desfeita DEPOIS de a nota sair: a intranet só avisa (para alguém avaliar o cancelamento); nunca cancela sozinha. */
export function baixaDesfeitaAposEmissao(n: { status?: string | null; baixa_desfeita_em?: string | null }): boolean {
  return !!n.baixa_desfeita_em && !["CANCELED", "PROCESSING_CANCELLATION", "REMOVIDA_DA_FILA", "FALHA_ENVIO", "ERROR"].includes(String(n.status));
}
export const AVISO_BAIXA_DESFEITA = "A baixa deste recebimento foi desfeita depois da emissão. Avalie cancelar a nota — a intranet não cancela sozinha.";
/** Precisa de atenção: erro/falha SEM nota válida depois na mesma cobrança, cancelamento negado, sem telefone, envio que falhou ou baixa desfeita depois da emissão. */
export function precisaDeAtencao<T extends NotaResumo>(g: GrupoNotas<T>): boolean {
  const p = g.principal;
  if (NF_STATUS_ATENCAO.includes(p.status) || baixaDesfeitaAposEmissao(p)) return true;
  // Problema de envio só importa enquanto a nota vale: nota cancelada não é enviada nem cobra atenção.
  return p.status === "AUTHORIZED" && (p.envio_status === "sem_telefone" || p.envio_status === "falhou");
}
export function paraImprimir(n: NotaResumo): boolean { return n.status === "AUTHORIZED" && !!n.na_fila_impressao && !n.impressa_em; }
export function aguardandoLiberacao(n: NotaResumo): boolean { return n.status === "AUTHORIZED" && n.envio_status === "aguardando_liberacao"; }

const ENVIO_ROTULOS: Record<string, string> = {
  aguardando_liberacao: "Aguardando liberação", na_fila: "Na fila", enviada: "Enviada", falhou: "Falhou", sem_telefone: "Sem telefone",
};
export function rotuloEnvio(s: string | null | undefined): string { return ENVIO_ROTULOS[String(s)] ?? "—"; }

/** Nome do cliente: o da nota; vazio (nota importada do Asaas) → cadastro de clientes do Asaas. */
export function nomeDoCliente(
  nota: { customer_name?: string | null; asaas_customer_id?: string | null; payload?: any },
  clientes: Record<string, string | null | undefined>,
): string | null {
  const proprio = String(nota.customer_name ?? "").trim();
  if (proprio) return proprio;
  const id = nota.asaas_customer_id ?? nota.payload?.customer ?? null;
  const doCadastro = id ? String(clientes[id] ?? "").trim() : "";
  return doCadastro || null;
}

const EVENTOS_PT: Record<string, string> = {
  ENVIO_SOLICITADO: "Enviada ao Asaas", ENVIO_RECUSADO: "Asaas recusou o envio", ENVIO_SEM_RESPOSTA: "Asaas não respondeu",
  AGENDADA: "Agendada", EMISSAO_IMEDIATA_SOLICITADA: "Enviada à prefeitura", EMISSAO_IMEDIATA_RECUSADA: "Prefeitura recusou",
  EMISSAO_IMEDIATA_SEM_RESPOSTA: "Prefeitura não respondeu", VARREDURA: "Status conferido", CONSULTA: "Status conferido",
  CONSULTA_FALHOU: "Não foi possível conferir o status", CANCELAMENTO_SOLICITADO: "Cancelamento pedido",
  CANCELAMENTO_RECUSADO: "Cancelamento recusado", MOTIVO_CANCELAMENTO: "Motivo do cancelamento",
  REENVIO_SOLICITADO: "Reenviada à prefeitura", REENVIO_RECUSADO: "Reenvio recusado", REENVIO_ATUALIZACAO_RECUSADA: "Atualização da nota recusada",
  REENVIO_SEM_RESPOSTA: "Reenvio sem resposta", IMPORTADA_DO_ASAAS: "Importada do Asaas", CONFIG_ALTERADA: "Configuração alterada",
  INVOICE_CREATED: "Criada no Asaas", INVOICE_UPDATED: "Atualizada no Asaas", INVOICE_SYNCHRONIZED: "Recebida pela prefeitura",
  INVOICE_AUTHORIZED: "Autorizada pela prefeitura", INVOICE_ERROR: "Prefeitura apontou erro", INVOICE_CANCELED: "Cancelada",
  INVOICE_PROCESSING_CANCELLATION: "Cancelamento em análise", INVOICE_CANCELLATION_DENIED: "Prefeitura negou o cancelamento",
  NOTA_SUBSTITUTA: "Emitida como substituta", PDF_GUARDADO: "PDF guardado", PDF_INDISPONIVEL: "PDF ainda indisponível",
  ENVIO_CLIENTE_ENFILEIRADO: "Envio ao cliente na fila", ENVIO_CLIENTE_OK: "Enviada ao cliente", ENVIO_CLIENTE_FALHOU: "Envio ao cliente falhou",
  ENVIO_LIBERADO: "Envio liberado", ENVIO_CLIENTE_CANCELADO: "Envio ao cliente cancelado", ENVIO_SEM_TELEFONE: "Cliente sem telefone válido",
  ENVIO_AGUARDANDO_LIBERACAO: "Aguardando liberação do envio", IMPRESSA: "Impressa", CLIENTE_ENVIO_BLOQUEADO: "Envio automático bloqueado para o cliente",
  CLIENTE_ENVIO_LIBERADO: "Envio automático liberado para o cliente",
  BAIXA_MANUAL_REGISTRADA: "Baixa manual registrada", BAIXA_DESFEITA: "Saiu da fila de emissão",
  BAIXA_RECEBIDA_NO_ASAAS: "Cobrança marcada como recebida em dinheiro no Asaas", CLIENTE_CRIADO_NO_ASAAS: "Cliente cadastrado no Asaas",
  ENDERECO_DO_ADVBOX: "Endereço do cliente completado com dados do ADVBox", ENDERECO_DIGITADO: "Endereço do cliente digitado na intranet",
  ENDERECO_PENDENTE: "Emissão parada: endereço do cliente incompleto",
  BAIXA_DESFEITA_APOS_EMISSAO: "Baixa desfeita depois da emissão — avaliar o cancelamento da nota",
  TELEFONE_DO_ADVBOX: "Telefone do cliente buscado no ADVBox e gravado no Asaas",
  NOVA_TENTATIVA: "Nova tentativa pedida", EMISSAO_NAO_CONCLUIDA: "Emissão não concluída",
};
export function traduzirEvento(tipo: string | null | undefined): string {
  const t = String(tipo ?? "");
  return EVENTOS_PT[t] ?? (t ? t.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) : "Registro");
}

/** Mensagem do histórico: quando for JSON do Asaas, só o(s) "description". */
export function mensagemDoEvento(msg: string | null | undefined): string | null {
  const m = String(msg ?? "").trim();
  if (!m) return null;
  if (m.startsWith("{") || m.startsWith("[")) {
    try {
      const j = JSON.parse(m);
      const lista = Array.isArray(j) ? j : Array.isArray(j?.errors) ? j.errors : [j];
      const d = lista.map((e: any) => e?.description ?? e?.message).filter(Boolean);
      if (d.length) return d.join("; ");
    } catch { /* texto comum */ }
  }
  return m;
}

/** Tira do histórico as conferências repetidas que não mudaram o status. */
export function filtrarHistorico<T extends { tipo: string; status_anterior?: string | null; status_novo?: string | null }>(eventos: T[]): T[] {
  return eventos.filter((e) => !(["CONSULTA", "VARREDURA"].includes(e.tipo) && (!e.status_novo || e.status_anterior === e.status_novo)));
}

/** Orientação em linguagem simples para a nota com problema. */
export function orientacaoDoErro(status: string): string | null {
  if (status === "REMOVIDA_DA_FILA") return "Esta nota saiu da fila e não foi enviada à prefeitura.";
  if (status === "FALHA_ENVIO") return "A nota não chegou ao Asaas, então nada foi emitido. Confira os dados e emita novamente.";
  if (status === "ERROR") return "A prefeitura recusou esta nota. Corrija o que ela aponta abaixo e use \"Reenviar à prefeitura\".";
  if (status === "CANCELLATION_DENIED") return "Fale com a contabilidade; pode ser necessário fazer a substituição direto no Portal Nacional da NFS-e";
  return null;
}

/** A nota substituta só pode ser emitida depois que a prefeitura confirmar o cancelamento da antiga. */
export function podeEmitirSubstituta(statusDaAntiga: string | null | undefined): { pode: boolean; motivo: string | null } {
  if (statusDaAntiga === "CANCELED") return { pode: true, motivo: null };
  if (statusDaAntiga === "PROCESSING_CANCELLATION") return { pode: false, motivo: "Aguardando a prefeitura confirmar o cancelamento" };
  if (statusDaAntiga === "CANCELLATION_DENIED") return { pode: false, motivo: "A prefeitura negou o cancelamento; a nota nova não pode ser emitida." };
  return { pode: false, motivo: "A nota anterior ainda não foi cancelada." };
}

/* ───────────── permissões do agente ───────────── */
export const podeConfigurarAgente = (papel: string) => papel === "manager";
export const podeLiberarEnvio = (papel: string) => papel === "manager";
export const podeEnviarAoCliente = (papel: string) => papel === "operator" || papel === "manager";

/* ───────────── mensagem ao cliente ───────────── */
export const MENSAGEM_PADRAO_NFSE =
  "Olá, {nome}! Recebemos o seu pagamento de {valor}. Segue a Nota Fiscal de Serviço nº {numero_nota}. Qualquer dúvida, estamos à disposição. ScD Advocacia & Consultoria Jurídica.";
export const VARIAVEIS_MENSAGEM = ["{nome}", "{numero_nota}", "{valor}", "{valor_extenso}", "{data}", "{descricao}"];

const UNID = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENT = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
function ate999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const p: string[] = [];
  if (n >= 100) p.push(CENT[Math.floor(n / 100)]);
  const r = n % 100;
  if (r > 0) p.push(r < 20 ? UNID[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? " e " + UNID[r % 10] : ""));
  return p.join(" e ");
}
function inteiroPorExtenso(n: number): string {
  if (n === 0) return "zero";
  const mi = Math.floor(n / 1_000_000), mil = Math.floor((n % 1_000_000) / 1000), r = n % 1000;
  const p: string[] = [];
  if (mi) p.push(mi === 1 ? "um milhão" : `${ate999(mi)} milhões`);
  if (mil) p.push(mil === 1 ? "mil" : `${ate999(mil)} mil`);
  if (r) p.push(ate999(r));
  if (p.length > 1 && r && (r < 100 || r % 100 === 0)) return p.slice(0, -1).join(", ") + " e " + p[p.length - 1];
  return p.join(mi && mil && !r ? " e " : ", ").replace(/, (?=[^,]*$)/, r ? " " : ", ").trim();
}
export function valorPorExtenso(valor: number): string {
  const c = Math.round(Number(valor || 0) * 100);
  const reais = Math.floor(c / 100), cent = c % 100;
  const pr = reais ? `${inteiroPorExtenso(reais)} ${reais === 1 ? "real" : reais % 1_000_000 === 0 ? "de reais" : "reais"}` : "";
  const pc = cent ? `${inteiroPorExtenso(cent)} ${cent === 1 ? "centavo" : "centavos"}` : "";
  return [pr, pc].filter(Boolean).join(" e ") || "zero real";
}
const moedaBR = (v: number) => "R$ " + Number(v || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const dataBR = (iso: string | null | undefined) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "");

export interface DadosMensagem { nome: string | null; numero: string | null; valor: number; data: string | null; descricao: string | null }

/**
 * Saudação escrita pela IA só é aceita se for curta e sem números, valores ou links:
 * número da nota, valor e datas vêm SEMPRE do banco, nunca da IA.
 */
export function saudacaoSegura(texto: string | null | undefined): string | null {
  const t = String(texto ?? "").replace(/\s+/g, " ").trim();
  if (!t || t.length > 140 || /\d|R\$|https?:|www\.|[{}]/i.test(t)) return null;
  return t;
}

/** Variáveis escritas no modelo que não existem (a tela e o servidor recusam salvar o modelo com elas). */
export function variaveisDesconhecidas(modelo: string | null | undefined): string[] {
  const achadas = String(modelo ?? "").match(/\{[^{}\n]*\}/g) ?? [];
  return [...new Set(achadas.filter((v) => !VARIAVEIS_MENSAGEM.includes(v)))];
}

/** Monta o texto com os dados do banco. A saudação da IA (se válida) troca apenas a primeira frase. */
export function montarMensagem(modelo: string | null | undefined, d: DadosMensagem, opc: { saudacaoIA?: string | null; substituiNumero?: string | null } = {}): string {
  const primeiro = String(d.nome ?? "").trim() || "cliente";
  let txt = String(modelo ?? "").trim() || MENSAGEM_PADRAO_NFSE;
  const saud = saudacaoSegura(opc.saudacaoIA);
  if (saud) {
    const m = /^(Olá|Oi|Bom dia|Boa tarde|Boa noite|Prezad[oa](\(a\))?)[^!.\n]*[!.]\s*/i.exec(txt);
    txt = m ? saud + " " + txt.slice(m[0].length) : saud + " " + txt;
  }
  const troca = (t: string, de: string, para: string) => t.split(de).join(para);
  for (const [de, para] of [
    ["{nome}", primeiro], ["{numero_nota}", String(d.numero ?? "").trim() || "—"], ["{valor_extenso}", valorPorExtenso(d.valor)],
    ["{valor}", moedaBR(d.valor)], ["{data}", dataBR(d.data)], ["{descricao}", String(d.descricao ?? "").trim()],
  ] as [string, string][]) txt = troca(txt, de, para);
  // Variável que não existe (ex.: "{desconto}") nunca vai crua ao cliente: é removida.
  txt = txt.replace(/\{[^{}\n]*\}/g, "").replace(/[ \t]{2,}/g, " ").replace(/ +([,.!;:])/g, "$1").trim();
  if (opc.substituiNumero) txt += `\n\nEsta nota substitui a NFS-e nº ${opc.substituiNumero}, que foi cancelada.`;
  return txt;
}

/* ───────────── decisão e horário do envio ───────────── */
export interface EntradaEnvio {
  status: string; envioStatusAtual: string | null | undefined; clienteBloqueado: boolean;
  agenteLigado: boolean; modo: string | null | undefined; telefoneValido: boolean;
}
export type AcaoEnvio = "parar" | "nao_enviar" | "sem_telefone" | "aguardando_liberacao" | "enfileirar";
/**
 * Com a emissão automática ligada, o agente de envio vale como ligado e no modo "Automático" (sem aprovação).
 * Com ela desligada, vale o que o gestor escolheu no cartão do agente.
 */
export function agenteEfetivo(cfg: { emissao_automatica?: boolean | null; envio_whatsapp_automatico?: boolean | null; envio_modo?: string | null } | null | undefined): { ligado: boolean; modo: "automatico" | "aprovacao" } {
  if (cfg?.emissao_automatica) return { ligado: true, modo: "automatico" };
  return { ligado: !!cfg?.envio_whatsapp_automatico, modo: cfg?.envio_modo === "automatico" ? "automatico" : "aprovacao" };
}
/** O que fazer com a nota recém-autorizada. Nunca envia nota cancelada, repetida ou com o agente desligado. */
export function decidirEnvio(e: EntradaEnvio): { acao: AcaoEnvio; motivo: string } {
  if (e.status !== "AUTHORIZED") return { acao: "parar", motivo: "nota não está autorizada" };
  if (e.envioStatusAtual) return { acao: "parar", motivo: "envio já tratado" };
  if (e.clienteBloqueado) return { acao: "nao_enviar", motivo: "Cliente marcado para não receber notas automaticamente." };
  if (!e.agenteLigado) return { acao: "nao_enviar", motivo: "agente de envio desligado" };
  if (!e.telefoneValido) return { acao: "sem_telefone", motivo: "Cliente sem telefone válido no WhatsApp." };
  return e.modo === "automatico" ? { acao: "enfileirar", motivo: "ok" } : { acao: "aguardando_liberacao", motivo: "ok" };
}

/** Telefone com DDI 55, só dígitos; null se não parecer um número brasileiro. */
export function normalizarTelefone(raw: string | null | undefined): string | null {
  let p = String(raw ?? "").replace(/\D/g, "");
  if (!p) return null;
  if (p.startsWith("55") && p.length >= 12) p = p.slice(2);
  p = p.replace(/^0+/, ""); // "085 3222-1234" → DDD 85 (o zero de discagem não faz parte do número)
  if (p.length !== 10 && p.length !== 11) return null;
  if (Number(p.slice(0, 2)) < 11) return null; // não existe DDD abaixo de 11
  return "55" + p;
}

const FUSO_FORTALEZA_MS = 3 * 3600_000; // UTC-3, sem horário de verão
const minutos = (hhmm: string | null | undefined, padrao: number) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : padrao;
};
/**
 * Quando a mensagem pode sair: agora, se estiver dentro do horário (e em dia útil, se exigido);
 * senão, no início do próximo dia/horário permitido. Tudo no fuso de Fortaleza.
 */
export function proximoHorarioDeEnvio(agora: Date, cfg: { inicio?: string | null; fim?: string | null; diasUteis?: boolean | null }): Date {
  const ini = minutos(cfg.inicio, 8 * 60), fim = minutos(cfg.fim, 18 * 60);
  const local = new Date(agora.getTime() - FUSO_FORTALEZA_MS); // campos UTC = relógio de Fortaleza
  const util = (d: Date) => !cfg.diasUteis || (d.getUTCDay() >= 1 && d.getUTCDay() <= 5);
  const atual = local.getUTCHours() * 60 + local.getUTCMinutes();
  if (util(local) && atual >= ini && atual < fim) return agora;
  const alvo = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 0, ini));
  if (!(util(local) && atual < ini)) alvo.setUTCDate(alvo.getUTCDate() + 1);
  while (!util(alvo)) alvo.setUTCDate(alvo.getUTCDate() + 1);
  return new Date(alvo.getTime() + FUSO_FORTALEZA_MS);
}

const limpaNome = (s: string | null | undefined) =>
  String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "cliente";
export function nomeArquivoNota(numero: string | null | undefined, cliente: string | null | undefined, data?: string | null): string {
  const d = data ? `_${String(data).slice(0, 10)}` : "";
  return `NFSe_${String(numero ?? "").replace(/\D/g, "") || "sem_numero"}_${limpaNome(cliente)}${d}.pdf`;
}
export function caminhoDoPdf(numero: string | null | undefined, cliente: string | null | undefined, data: string | null | undefined, id: string): string {
  const d = String(data ?? "").slice(0, 10);
  const [ano, mes] = /^\d{4}-\d{2}/.test(d) ? [d.slice(0, 4), d.slice(5, 7)] : ["sem_data", "00"];
  // o início do id evita que duas notas sem número (ou de homônimos) caiam no mesmo arquivo
  return `${ano}/${mes}/${nomeArquivoNota(numero, cliente).replace(/\.pdf$/, "")}_${id.slice(0, 8)}.pdf`;
}

/* ═════════════ Nota por baixa manual da intranet (pagamento fora do Asaas) ═════════════ */

export const LANCAMENTO_PAGO = ["pago", "recebido"];
/** Cobrança cancelada, estornada ou em contestação no Asaas: não gera nota. */
export const PAGAMENTO_SEM_NOTA = ["DELETED", "REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS", "CHARGEBACK", "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL", "REPROVED", "CANCELED", "CANCELLED"];

/** Só operador ou gestor financeiro dá baixa que gera nota. */
export const podeDarBaixaComNota = (papel: string) => papel === "operator" || papel === "manager";
/** A segunda chave só vale com a principal ligada. */
export function baixasManuaisLigadas(cfg: { emissao_automatica?: boolean | null; incluir_baixas_manuais?: boolean | null } | null | undefined): boolean {
  return !!cfg?.emissao_automatica && !!cfg?.incluir_baixas_manuais;
}
export function rotuloOrigem(origem: string | null | undefined): "Baixa manual" | "Asaas" {
  return origem === "baixa_manual" ? "Baixa manual" : "Asaas";
}
/** "Tentar de novo" vale para nota de baixa manual que falhou no Asaas ou foi recusada pela prefeitura. */
export function podeTentarDeNovo(n: { origem?: string | null; status?: string | null; erro?: string | null; asaas_invoice_id?: string | null; asaas_payment_id?: string | null }): boolean {
  if (n.origem === "baixa_manual") return n.status === "FALHA_ENVIO" || n.status === "ERROR";
  // Nota automática que parou por falta de endereço do cliente: depois de completar o endereço, dá para tentar de novo.
  return n.origem === "automatica" && n.status === "FALHA_ENVIO" && !n.asaas_invoice_id && !!n.asaas_payment_id && ehErroDeEndereco(n.erro);
}
/** A nota parou por causa do endereço do cliente? Mostra o botão "Completar endereço". */
export function pendenciaDeEndereco(n: { status?: string | null; erro?: string | null }): boolean {
  return (n.status === "FALHA_ENVIO" || n.status === "ERROR") && ehErroDeEndereco(n.erro);
}

export interface LancamentoDaBaixa { tipo?: string | null; status?: string | null; deleted_at?: string | null }
/** Conferência feita na hora do envio: a baixa ainda vale? Cancelado, estornado ou reaberto não gera nota. */
export function conferirBaixa(l: LancamentoDaBaixa | null | undefined): { ok: boolean; motivo: string } {
  if (!l || l.deleted_at) return { ok: false, motivo: "O lançamento foi excluído antes do envio da nota." };
  if (l.tipo !== "receita") return { ok: false, motivo: "O lançamento deixou de ser um recebimento." };
  if (!LANCAMENTO_PAGO.includes(String(l.status))) return { ok: false, motivo: "A baixa foi desfeita antes do envio da nota." };
  return { ok: true, motivo: "ok" };
}

/** Mensagens técnicas viram texto em português; as recusas do Asaas/prefeitura já vêm em português e são mantidas. */
export function traduzirErroNota(msg: string | null | undefined): string {
  const m = (mensagemDoEvento(msg) ?? "").trim();
  if (!m) return "O Asaas não informou o motivo. Tente de novo em alguns minutos.";
  if (/failed to fetch|fetch failed|network|timed? ?out|ECONN|socket|aborted|sending request/i.test(m)) return "O Asaas não respondeu. Tente de novo em alguns minutos.";
  if (/429|rate.?limit|too many requests|limite tempor/i.test(m)) return "O Asaas está limitando as consultas neste momento. Tente de novo em alguns minutos.";
  if (/unauthorized|invalid.?access.?token|access_token|\b401\b/i.test(m)) return "O Asaas recusou o acesso da intranet. Avise o administrador.";
  if (/not.?found|\b404\b/i.test(m)) return "O registro não foi encontrado no Asaas.";
  if (/internal server error|\b50\d\b|bad gateway|service unavailable/i.test(m)) return "O Asaas está fora do ar neste momento. Tente de novo em alguns minutos.";
  return m;
}
