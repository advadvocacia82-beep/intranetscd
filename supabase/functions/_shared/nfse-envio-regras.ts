// Regras PURAS do envio da NFS-e ao cliente (sem dependências: testadas no Vitest).
// Quem lê/grava no banco e fala com Asaas/Z-API é o nfse-envio-core.ts.

export type EnvioStatus = "nao_enviar" | "aguardando_liberacao" | "na_fila" | "enviada" | "falhou" | "sem_telefone";
export const ENVIO_STATUS: EnvioStatus[] = ["nao_enviar", "aguardando_liberacao", "na_fila", "enviada", "falhou", "sem_telefone"];

export const MENSAGEM_PADRAO =
  "Olá, {nome}! Recebemos o seu pagamento de {valor}. Segue a Nota Fiscal de Serviço nº {numero_nota}. Qualquer dúvida, estamos à disposição. ScD Advocacia & Consultoria Jurídica.";

export const VARIAVEIS_MENSAGEM = ["{nome}", "{numero_nota}", "{valor}", "{valor_extenso}", "{data}", "{descricao}"] as const;

export interface ConfigEnvio {
  envio_whatsapp_automatico: boolean;
  envio_modo: "aprovacao" | "automatico";
  envio_mensagem_modelo: string | null;
  envio_horario_inicio: string | null; // HH:MM[:SS]
  envio_horario_fim: string | null;
  envio_dias_uteis: boolean;
  impressao_automatica: boolean;
  envio_ia_personalizar: boolean;
}

export const CONFIG_ENVIO_PADRAO: ConfigEnvio = {
  envio_whatsapp_automatico: false,
  envio_modo: "aprovacao",
  envio_mensagem_modelo: MENSAGEM_PADRAO,
  envio_horario_inicio: "08:00",
  envio_horario_fim: "18:00",
  envio_dias_uteis: true,
  impressao_automatica: false,
  envio_ia_personalizar: false,
};

export function configEnvio(cfg: Partial<ConfigEnvio> | null | undefined): ConfigEnvio {
  const c = { ...CONFIG_ENVIO_PADRAO, ...(cfg ?? {}) };
  return {
    envio_whatsapp_automatico: c.envio_whatsapp_automatico === true,
    envio_modo: c.envio_modo === "automatico" ? "automatico" : "aprovacao",
    envio_mensagem_modelo: c.envio_mensagem_modelo?.trim() ? c.envio_mensagem_modelo : MENSAGEM_PADRAO,
    envio_horario_inicio: c.envio_horario_inicio || "08:00",
    envio_horario_fim: c.envio_horario_fim || "18:00",
    envio_dias_uteis: c.envio_dias_uteis !== false,
    impressao_automatica: c.impressao_automatica === true,
    envio_ia_personalizar: c.envio_ia_personalizar === true,
  };
}

/* ───────────── Valor por extenso ───────────── */
const UNIDADES = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const partes: string[] = [];
  const c = Math.floor(n / 100), resto = n % 100;
  if (c) partes.push(CENTENAS[c]);
  if (resto) {
    if (resto < 20) partes.push(UNIDADES[resto]);
    else {
      const d = Math.floor(resto / 10), u = resto % 10;
      partes.push(u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]);
    }
  }
  return partes.join(" e ");
}

function inteiroExtenso(n: number): string {
  if (n === 0) return "zero";
  const grupos = [
    { valor: Math.floor(n / 1_000_000_000) % 1000, sing: "bilhão", plur: "bilhões" },
    { valor: Math.floor(n / 1_000_000) % 1000, sing: "milhão", plur: "milhões" },
    { valor: Math.floor(n / 1000) % 1000, sing: "mil", plur: "mil" },
    { valor: n % 1000, sing: "", plur: "" },
  ];
  const partes: { texto: string; valor: number }[] = [];
  for (const g of grupos) {
    if (!g.valor) continue;
    const nome = g.valor === 1 ? g.sing : g.plur;
    const texto = g.sing === "mil" && g.valor === 1 ? "mil" : [ate999(g.valor), nome].filter(Boolean).join(" ");
    partes.push({ texto, valor: g.valor });
  }
  // "e" antes do último grupo quando ele é menor que 100 ou centena exata (mil e cinquenta; mil e duzentos).
  let out = "";
  partes.forEach((p, i) => {
    if (i === 0) { out = p.texto; return; }
    const ultimo = i === partes.length - 1;
    const ligaComE = ultimo && (p.valor < 100 || p.valor % 100 === 0);
    out += (ligaComE ? " e " : ", ") + p.texto;
  });
  return out;
}

/** 1500.5 → "mil e quinhentos reais e cinquenta centavos". */
export function valorExtenso(valor: unknown): string {
  const centavosTotais = Math.round(Math.abs(Number(valor) || 0) * 100);
  const reais = Math.floor(centavosTotais / 100);
  const centavos = centavosTotais % 100;
  const partes: string[] = [];
  if (reais > 0) {
    const de = reais >= 1_000_000 && reais % 1_000_000 === 0 ? " de" : "";
    partes.push(`${inteiroExtenso(reais)}${de} ${reais === 1 ? "real" : "reais"}`);
  }
  if (centavos > 0) partes.push(`${inteiroExtenso(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`);
  return partes.length ? partes.join(" e ") : "zero real";
}

export function valorBRL(valor: unknown): string {
  const n = Number(valor) || 0;
  const [int, dec] = Math.abs(n).toFixed(2).split(".");
  return `${n < 0 ? "-" : ""}R$ ${int.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${dec}`;
}

const dataBR = (iso: string | null | undefined) => {
  const s = String(iso ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join("/") : "";
};

/** Primeiro nome com inicial maiúscula ("MARIA DAS GRAÇAS" → "Maria"); empresa mantém o nome inteiro. */
export function nomeParaSaudacao(nome: string | null | undefined, cpfCnpj?: string | null): string {
  const limpo = String(nome ?? "").trim().replace(/\s+/g, " ");
  if (!limpo) return "cliente";
  const ehEmpresa = String(cpfCnpj ?? "").replace(/\D/g, "").length === 14;
  if (ehEmpresa) return limpo;
  const p = limpo.split(" ")[0].toLowerCase();
  return p.charAt(0).toUpperCase() + p.slice(1);
}

export interface DadosMensagem {
  nome: string | null;
  cpf_cnpj?: string | null;
  numero: string | null;
  valor: number | string | null;
  data: string | null;
  descricao: string | null;
  /** nº da nota cancelada que esta substitui */
  substitui_numero?: string | null;
}

/**
 * Monta o texto do WhatsApp. TODOS os dados (nº, valor, data, descrição) vêm do banco;
 * variável desconhecida no modelo é removida, nunca enviada crua ao cliente.
 */
export function montarMensagem(modelo: string | null | undefined, d: DadosMensagem): string {
  const valores: Record<string, string> = {
    "{nome}": nomeParaSaudacao(d.nome, d.cpf_cnpj),
    "{numero_nota}": String(d.numero ?? "").trim(),
    "{valor}": valorBRL(d.valor),
    "{valor_extenso}": valorExtenso(d.valor),
    "{data}": dataBR(d.data),
    "{descricao}": String(d.descricao ?? "").trim(),
  };
  let texto = (modelo?.trim() ? modelo : MENSAGEM_PADRAO).replace(/\{[a-z_]+\}/g, (v) => valores[v] ?? "");
  texto = texto.replace(/[ \t]{2,}/g, " ").replace(/ +([,.!;])/g, "$1").trim();
  if (d.substitui_numero) texto += `\n\nEsta nota substitui a NFS-e nº ${d.substitui_numero}, que foi cancelada.`;
  return texto;
}

/* ───────────── Saudação escrita por IA (opcional) ───────────── */

/** A IA só pode escrever a saudação: curta, sem números, valores, datas, links ou quebras de linha. */
export function saudacaoIaValida(texto: string | null | undefined): boolean {
  const t = String(texto ?? "").trim();
  if (t.length < 3 || t.length > 120) return false;
  if (/\d|R\$|https?:|www\.|\n|[{}<>]/i.test(t)) return false;
  return true;
}

/** Troca só a primeira frase do modelo ("Olá, Maria!") pela saudação da IA; se não der, devolve a mensagem original. */
export function aplicarSaudacaoIa(mensagem: string, saudacao: string | null | undefined): string {
  if (!saudacaoIaValida(saudacao)) return mensagem;
  const m = mensagem.match(/^[^.!?\n]{1,80}[.!?]/);
  if (!m || /\d/.test(m[0])) return mensagem; // a 1ª frase não é uma saudação simples: não mexe
  let s = String(saudacao).trim();
  if (!/[.!?]$/.test(s)) s += "!";
  return s + mensagem.slice(m[0].length);
}

/* ───────────── Telefone ───────────── */

/** Só dígitos, com DDI 55. Devolve null quando não parece um telefone brasileiro (DDD + 8 ou 9 dígitos). */
export function normalizarTelefone(raw: string | null | undefined): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  d = d.replace(/^0+/, "");
  if (d.length !== 10 && d.length !== 11) return null;
  if (Number(d.slice(0, 2)) < 11) return null;
  return `55${d}`;
}

/** Celular primeiro; sem ele, o fixo. */
export function telefoneDoCliente(c: { mobile_phone?: string | null; phone?: string | null } | null | undefined): string | null {
  return normalizarTelefone(c?.mobile_phone) ?? normalizarTelefone(c?.phone);
}

/* ───────────── Horário de envio (America/Fortaleza = UTC-3, sem horário de verão) ───────────── */
const FUSO_MS = 3 * 3600_000;
const minutos = (hhmm: string | null | undefined, padrao: number) => {
  const m = String(hhmm ?? "").match(/^(\d{1,2}):(\d{2})/);
  if (!m) return padrao;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 0 && v < 24 * 60 ? v : padrao;
};

/**
 * Quando o envio pode sair: agora, se estiver dentro do expediente configurado;
 * senão, no início do próximo período permitido (pulando sábado e domingo quando `envio_dias_uteis`).
 */
export function proximoHorarioEnvio(
  agora: Date,
  cfg: Pick<ConfigEnvio, "envio_horario_inicio" | "envio_horario_fim" | "envio_dias_uteis">,
): Date {
  const ini = minutos(cfg.envio_horario_inicio, 8 * 60);
  let fim = minutos(cfg.envio_horario_fim, 18 * 60);
  if (fim <= ini) fim = 24 * 60; // janela inválida: considera até o fim do dia
  const local = new Date(agora.getTime() - FUSO_MS); // "relógio de Fortaleza" nos campos UTC
  const diaPermitido = (d: Date) => !cfg.envio_dias_uteis || (d.getUTCDay() !== 0 && d.getUTCDay() !== 6);
  const minAgora = local.getUTCHours() * 60 + local.getUTCMinutes();

  if (diaPermitido(local) && minAgora >= ini && minAgora < fim) return agora;

  const alvo = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
  if (!(diaPermitido(local) && minAgora < ini)) alvo.setUTCDate(alvo.getUTCDate() + 1);
  for (let i = 0; i < 8 && !diaPermitido(alvo); i++) alvo.setUTCDate(alvo.getUTCDate() + 1);
  return new Date(alvo.getTime() + ini * 60_000 + FUSO_MS);
}

/* ───────────── Decisão ───────────── */
export type DecisaoEnvio =
  | { acao: "ignorar"; motivo: string }
  | { acao: "nao_enviar"; motivo: string }
  | { acao: "sem_telefone"; motivo: string }
  | { acao: "aguardando_liberacao" }
  | { acao: "enfileirar" };

/**
 * O que fazer com a nota recém-autorizada. Não olha o PDF (guardar o arquivo é sempre feito à parte).
 * `telefoneValido`: true = confirmado no WhatsApp; false = não existe; null = não deu para conferir.
 */
export function decidirEnvio(p: {
  statusNota: string;
  envioStatusAtual: string | null | undefined;
  clienteBloqueado: boolean;
  cfg: ConfigEnvio;
  telefone: string | null;
  telefoneValido: boolean | null;
}): DecisaoEnvio {
  if (p.statusNota !== "AUTHORIZED") return { acao: "ignorar", motivo: "nota não está autorizada" };
  if (p.envioStatusAtual) return { acao: "ignorar", motivo: "envio já tratado" };
  if (p.clienteBloqueado) return { acao: "nao_enviar", motivo: "cliente marcado para não receber notas automaticamente" };
  if (!p.cfg.envio_whatsapp_automatico) return { acao: "nao_enviar", motivo: "agente de envio desligado" };
  if (!p.telefone || p.telefoneValido === false) return { acao: "sem_telefone", motivo: p.telefone ? "o número não tem WhatsApp" : "cliente sem telefone no cadastro" };
  if (p.cfg.envio_modo !== "automatico") return { acao: "aguardando_liberacao" };
  // Modo automático só envia sozinho com o número CONFIRMADO; sem confirmação, espera uma pessoa liberar.
  if (p.telefoneValido !== true) return { acao: "aguardando_liberacao" };
  return { acao: "enfileirar" };
}

/* ───────────── Arquivo ───────────── */
export function slugArquivo(s: string | null | undefined, max = 40): string {
  const t = String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return t.slice(0, max) || "cliente";
}

/** NFSe_<número>_<cliente>_<AAAA-MM-DD>.pdf (download) */
export function nomeArquivoNota(n: { numero?: string | null; customer_name?: string | null; data_efetiva?: string | null; id?: string }, comData = true): string {
  const numero = slugArquivo(n.numero || (n.id ? `sem-numero-${String(n.id).slice(0, 8)}` : "sem-numero"), 30);
  const data = String(n.data_efetiva ?? "").slice(0, 10);
  return `NFSe_${numero}_${slugArquivo(n.customer_name)}${comData && data ? `_${data}` : ""}.pdf`;
}

/** Caminho no bucket privado: <ano>/<mês>/NFSe_<número>_<cliente>.pdf */
export function caminhoPdfNota(n: { numero?: string | null; customer_name?: string | null; data_efetiva?: string | null; created_at?: string | null; id?: string }): string {
  const ref = String(n.data_efetiva || n.created_at || "").slice(0, 10);
  const [ano, mes] = /^\d{4}-\d{2}/.test(ref) ? ref.split("-") : ["sem-data", "00"];
  return `${ano}/${mes}/${nomeArquivoNota(n, false)}`;
}

/* ───────────── Permissões das ações do agente ───────────── */
export type AcaoAgente = "salvar_agente" | "liberar_envio" | "bloquear_envio_cliente" | "enviar_cliente" | "marcar_impressa";

/**
 * Quem pode o quê no agente de envio. `role` já vem com administrador tratado como "manager".
 * Ligar/desligar/alterar o agente, liberar envios e bloquear cliente: só o gestor financeiro.
 * Enviar/reenviar uma nota e marcar como impressa: operador ou gestor.
 * Devolve a mensagem de recusa, ou null quando pode.
 */
export function recusaAcaoAgente(acao: AcaoAgente, role: string): string | null {
  const gestor = role === "manager";
  const operador = gestor || role === "operator";
  switch (acao) {
    case "salvar_agente": return gestor ? null : "Só o gestor financeiro liga, desliga ou altera o agente de envio.";
    case "liberar_envio": return gestor ? null : "Só o gestor financeiro libera o envio das notas.";
    case "bloquear_envio_cliente": return gestor ? null : "Só o gestor financeiro altera o envio automático por cliente.";
    case "enviar_cliente":
    case "marcar_impressa": return operador ? null : "Sem permissão financeira para notas fiscais.";
  }
}
