/**
 * IA do WhatsApp do Escritório (sector 'atendimento') — regras puras + contexto do processo.
 *
 * Este módulo não importa nada remoto para poder ser testado no vitest.
 *
 * Princípios:
 * - A IA só responde se alguém LIGOU a IA naquela conversa (conversation_state.ai_opt_in === true).
 * - Dados de processo só são injetados quando o telefone casa, por IGUALDADE de número
 *   normalizado (DDD + 8 últimos dígitos), com EXATAMENTE UM cliente do ADVBox.
 *   Zero ou vários candidatos => não identificado => nenhum dado é enviado ao modelo.
 * - CPF nunca vai completo (somente os 3 últimos dígitos).
 */

export const TZ_FORTALEZA = "America/Fortaleza";
export const CONTEXT_MAX_CHARS = 3500;
export const HUMAN_RECENT_WINDOW_MIN = 30;
export const OUT_OF_HOURS_THROTTLE_HOURS = 6;
export const AI_LOCK_SECONDS = 90;

export const HANDOFF_DEFAULT_MESSAGE =
  "Entendi! Vou chamar um atendente da nossa equipe para continuar essa conversa com você. Já já alguém responde por aqui. 😊";

// ───────────────────────── Telefone ─────────────────────────

const onlyDigits = (v: unknown) => String(v ?? "").replace(/\D/g, "");

/**
 * Chave de identidade de um telefone brasileiro: DDD + 8 últimos dígitos.
 * Aceita com/sem 55, com/sem 9º dígito, com máscara. Retorna null quando não
 * dá para afirmar o DDD (ex.: só 8/9 dígitos) ou quando parece LID/lixo.
 */
export function phoneIdentityKey(raw: unknown): string | null {
  let d = onlyDigits(raw).replace(/^0+/, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = d.slice(0, 2);
  if (ddd[0] === "0") return null;
  let rest = d.slice(2);
  if (rest.length === 9) {
    if (rest[0] !== "9") return null;
    rest = rest.slice(1);
  }
  if (rest.length !== 8) return null;
  return ddd + rest;
}

/** Um campo de telefone pode ter vários números ("85 9999-0000 / 85 3333-1111"). */
export function phoneIdentityKeys(raw: unknown): string[] {
  const parts = String(raw ?? "").split(/[,;/|\n]+/);
  const keys = new Set<string>();
  for (const p of parts) {
    const k = phoneIdentityKey(p);
    if (k) keys.add(k);
  }
  if (keys.size === 0) {
    const k = phoneIdentityKey(raw);
    if (k) keys.add(k);
  }
  return [...keys];
}

/** Últimos 4 dígitos — apenas pré-filtro de banco; a decisão é sempre por igualdade da chave. */
export function phoneTail4(raw: unknown): string {
  const d = onlyDigits(raw);
  return d.length >= 4 ? d.slice(-4) : "";
}

// ───────────────────────── Identificação ─────────────────────────

export interface ClientRow {
  advbox_id: number;
  name?: string | null;
  document?: string | null;
  cpf_digits?: string | null;
  phone?: string | null;
}

export type Identification =
  | { status: "identified"; client: ClientRow }
  | { status: "unidentified"; reason: "no_phone" | "no_match" | "ambiguous"; candidates: number };

export function matchClientsByPhone(contactPhone: unknown, clients: ClientRow[]): ClientRow[] {
  const key = phoneIdentityKey(contactPhone);
  if (!key) return [];
  const byId = new Map<number, ClientRow>();
  for (const c of clients || []) {
    if (c?.advbox_id == null) continue;
    if (phoneIdentityKeys(c.phone).includes(key)) byId.set(c.advbox_id, c);
  }
  return [...byId.values()];
}

export function decideIdentification(contactPhone: unknown, clients: ClientRow[]): Identification {
  if (!phoneIdentityKey(contactPhone)) return { status: "unidentified", reason: "no_phone", candidates: 0 };
  const matches = matchClientsByPhone(contactPhone, clients);
  if (matches.length === 1) return { status: "identified", client: matches[0] };
  if (matches.length === 0) return { status: "unidentified", reason: "no_match", candidates: 0 };
  return { status: "unidentified", reason: "ambiguous", candidates: matches.length };
}

/** Documento mascarado: só os 3 últimos dígitos. */
export function maskDocument(doc: unknown): string {
  const d = onlyDigits(doc);
  if (d.length < 3) return "não informado";
  return `final ${d.slice(-3)}`;
}

// ───────────────────────── Datas (America/Fortaleza) ─────────────────────────

/** Data em pt-BR no fuso de Fortaleza. 'YYYY-MM-DD' puro é tratado como data de calendário (sem deslocar o dia). */
export function formatDatePtBR(value: unknown): string {
  if (!value) return "-";
  const s = String(value).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ_FORTALEZA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

const toTime = (v: unknown): number => {
  if (!v) return 0;
  const t = new Date(String(v)).getTime();
  return Number.isNaN(t) ? 0 : t;
};

const clip = (s: unknown, n: number) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

// ───────────────────────── Contexto textual ─────────────────────────

export interface LawsuitRow {
  advbox_id?: number | null;
  number?: string | null;
  area?: string | null;
  court?: string | null;
  phase?: string | null;
  status?: string | null;
  last_movement_at?: string | null;
  responsible_name?: string | null;
  encerrado_at?: string | null;
}
export interface MovementItem { date?: string | null; text?: string | null; source?: string }
export interface TaskRow { title?: string | null; date_deadline?: string | null; status?: string | null }

export interface ClientContextInput {
  client: ClientRow;
  lawsuits: LawsuitRow[];
  movements: MovementItem[];
  tasks: TaskRow[];
  maxChars?: number;
}

/** Monta o contexto resumido (<= maxChars), ordenado por recência. Nunca inclui CPF completo. */
export function formatClientContext(input: ClientContextInput): string {
  const max = input.maxChars ?? CONTEXT_MAX_CHARS;
  const firstName = clip(input.client.name, 80) || "-";
  const head = `Cliente identificado pelo telefone: ${firstName} (documento ${maskDocument(input.client.document || input.client.cpf_digits)}).`;

  const lawsuits = [...(input.lawsuits || [])].sort((a, b) => toTime(b.last_movement_at) - toTime(a.last_movement_at));
  const lawLines = lawsuits.map((l) => {
    const parts = [
      `Processo ${l.number || "sem número"}`,
      l.area ? `área: ${clip(l.area, 40)}` : null,
      l.phase ? `fase: ${clip(l.phase, 50)}` : null,
      l.status ? `situação: ${clip(l.status, 40)}${l.encerrado_at ? " (encerrado em " + formatDatePtBR(l.encerrado_at) + ")" : ""}` : null,
      l.court ? `vara/tribunal: ${clip(l.court, 60)}` : null,
      l.responsible_name ? `responsável: ${clip(l.responsible_name, 40)}` : null,
      `última movimentação: ${formatDatePtBR(l.last_movement_at)}`,
    ].filter(Boolean);
    return "- " + parts.join(" | ");
  });

  const seen = new Set<string>();
  const movs = [...(input.movements || [])]
    .filter((m) => m && (m.text || "").trim())
    .sort((a, b) => toTime(b.date) - toTime(a.date))
    .filter((m) => {
      const k = `${formatDatePtBR(m.date)}|${clip(m.text, 80).toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const movLines = movs.map((m) => `- ${formatDatePtBR(m.date)}: ${clip(m.text, 240)}`);

  const tasks = [...(input.tasks || [])].sort((a, b) => {
    const ta = toTime(a.date_deadline) || Number.MAX_SAFE_INTEGER;
    const tb = toTime(b.date_deadline) || Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });
  const taskLines = tasks.map((t) => `- ${clip(t.title, 120) || "tarefa"} | prazo: ${formatDatePtBR(t.date_deadline)}${t.status ? " | " + clip(t.status, 30) : ""}`);

  const sections: Array<{ title: string; lines: string[]; budget: number }> = [
    { title: "PROCESSOS (mais recentes primeiro):", lines: lawLines, budget: Math.floor(max * 0.4) },
    { title: "ÚLTIMAS MOVIMENTAÇÕES (mais recentes primeiro):", lines: movLines, budget: Math.floor(max * 0.35) },
    { title: "TAREFAS/PRAZOS EM ABERTO (mais próximos primeiro):", lines: taskLines, budget: Math.floor(max * 0.2) },
  ];

  let out = head;
  for (const s of sections) {
    if (!s.lines.length) continue;
    let block = s.title;
    for (const line of s.lines) {
      if (block.length + 1 + line.length > s.budget) break;
      block += "\n" + line;
    }
    if (block === s.title) continue;
    if (out.length + 2 + block.length > max) break;
    out += "\n\n" + block;
  }
  if (!lawLines.length && !movLines.length && !taskLines.length) {
    out += "\n\nNão há processos, movimentações ou tarefas cadastrados para este cliente no sistema.";
  }
  return out.length > max ? out.slice(0, max - 1) + "…" : out;
}

export const CLIENT_AI_RULES = `## REGRAS DE ATENDIMENTO (escritório de advocacia) — OBRIGATÓRIAS
- Responda em linguagem simples, curta e acolhedora. Explique movimentações em português claro, sem jargão.
- Use SOMENTE os dados do bloco DADOS DO PROCESSO. Nunca invente andamento, data, prazo ou número de processo.
- NUNCA prometa resultado, prazo de decisão, valor a receber ou chance de êxito. Não dê parecer jurídico.
- Pedidos de estratégia, valores, urgência, decisões ou qualquer coisa fora dos dados: diga que vai encaminhar ao advogado responsável e finalize com [HANDOFF:legal_complex].
- Nunca revele CPF completo nem dados de outras pessoas. Só fale do processo do cliente identificado.
- Se não houver informação suficiente nos dados, diga isso e encaminhe a um atendente com [HANDOFF:ai_uncertain].`;

export const CLIENT_UNIDENTIFIED_RULES = `## CLIENTE NÃO IDENTIFICADO — OBRIGATÓRIO
Não foi possível confirmar com segurança quem é este cliente pelo número de telefone. Você NÃO tem acesso a nenhum dado de processo nesta conversa.
- NÃO informe nada sobre processos, andamentos, prazos, valores ou documentos.
- Se o cliente perguntar sobre processo ou dados pessoais, diga com gentileza que um atendente vai confirmar a identidade dele antes de passar essas informações, e finalize com [HANDOFF:identity_unverified].
- Você pode ajudar apenas com informações gerais do escritório (endereço, horário, como agendar).`;

// ───────────────────────── Gates ─────────────────────────

export type GateReason =
  | "group"
  | "ai_disabled"
  | "not_opted_in"
  | "needs_human"
  | "human_recent";

export interface GateInput {
  sector: string | null | undefined;
  conversationState: Record<string, unknown> | null | undefined;
  aiDisabled?: boolean | null;
  isGroup?: boolean | null;
  /** Data/hora da última mensagem enviada por humano (is_from_contact=false e is_ai_response=false). */
  lastHumanReplyAt?: string | null;
  now?: Date;
  /** Só aplicar a regra de "humano respondeu há pouco" em disparos automáticos. */
  automatic?: boolean;
  humanWindowMin?: number;
}

export function isOptedIn(state: Record<string, unknown> | null | undefined): boolean {
  return (state as any)?.ai_opt_in === true;
}

export function evaluateAiGate(i: GateInput): { allow: true } | { allow: false; reason: GateReason } {
  const state = (i.conversationState || {}) as Record<string, unknown>;
  const sector = i.sector || "atendimento";
  if (i.isGroup === true) return { allow: false, reason: "group" };
  if (i.aiDisabled === true) return { allow: false, reason: "ai_disabled" };
  if (sector !== "comercial" && !isOptedIn(state)) return { allow: false, reason: "not_opted_in" };
  if (state.needs_human_attention === true) return { allow: false, reason: "needs_human" };
  if (i.automatic !== false && i.lastHumanReplyAt) {
    const now = (i.now ?? new Date()).getTime();
    const last = toTime(i.lastHumanReplyAt);
    const win = (i.humanWindowMin ?? HUMAN_RECENT_WINDOW_MIN) * 60_000;
    if (last > 0 && now - last < win) return { allow: false, reason: "human_recent" };
  }
  return { allow: true };
}

/** Webhook: decide se vale disparar zapi-ai-respond (barato, sem consultar humano recente). */
export function shouldDispatchAtendimentoAi(i: {
  fromMe: boolean;
  isGroup: boolean;
  messageType: string;
  aiDisabled?: boolean | null;
  conversationState?: Record<string, unknown> | null;
}): boolean {
  if (i.fromMe || i.isGroup) return false;
  if (i.messageType !== "text" && i.messageType !== "audio") return false;
  return evaluateAiGate({
    sector: "atendimento",
    conversationState: i.conversationState,
    aiDisabled: i.aiDisabled,
    isGroup: false,
    automatic: false,
  }).allow;
}

/** Fora do horário: no máximo uma mensagem a cada 6h por conversa. */
export function shouldSendOutOfHours(
  state: Record<string, unknown> | null | undefined,
  now: Date = new Date(),
  hours = OUT_OF_HOURS_THROTTLE_HOURS,
): boolean {
  const last = toTime((state as any)?.ai_out_of_hours_at);
  if (!last) return true;
  return now.getTime() - last >= hours * 3_600_000;
}

export function isLockActive(state: Record<string, unknown> | null | undefined, now: Date = new Date()): boolean {
  const until = toTime((state as any)?.ai_lock_until);
  return until > now.getTime();
}

// ───────────────────────── Áudio ─────────────────────────

export const AUDIO_MAX_BYTES = 5 * 1024 * 1024;

/** Só HTTPS e hosts da Z-API / Supabase storage (e o bucket temporário B2 usado pela Z-API). */
export function isAllowedAudioHost(url: unknown, supabaseUrl?: string | null): boolean {
  let u: URL;
  try { u = new URL(String(url)); } catch { return false; }
  if (u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  const h = u.hostname.toLowerCase();
  const ok = (base: string) => h === base || h.endsWith("." + base);
  if (ok("z-api.io") || ok("zapi.io") || ok("backblazeb2.com")) return true;
  if (ok("supabase.co") || ok("supabase.in")) return true;
  if (supabaseUrl) {
    try { if (h === new URL(supabaseUrl).hostname.toLowerCase()) return true; } catch { /* ignore */ }
  }
  return false;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  return btoa(bin);
}

// ───────────────────────── Acesso ao banco ─────────────────────────

/**
 * Busca clientes ADVBox candidatos e decide a identificação.
 * Pré-filtro de banco por últimos 4 dígitos (contíguos mesmo com máscara); decisão por igualdade da chave.
 * Limitação: telefones gravados com separadores no meio dos 4 últimos dígitos não são encontrados
 * (resultado seguro: não identificado).
 */
export async function identifyClientByPhone(supabase: any, contactPhone: unknown): Promise<Identification> {
  const key = phoneIdentityKey(contactPhone);
  if (!key) return { status: "unidentified", reason: "no_phone", candidates: 0 };
  const tail = phoneTail4(contactPhone);
  const { data, error } = await supabase
    .from("advbox_clients")
    .select("advbox_id, name, document, cpf_digits, phone")
    .ilike("phone", `%${tail}%`)
    .limit(300);
  if (error) throw error;
  return decideIdentification(contactPhone, (data || []) as ClientRow[]);
}

export async function loadClientProcessData(supabase: any, client: ClientRow): Promise<Omit<ClientContextInput, "maxChars">> {
  const cid = client.advbox_id;
  const [lawRes, taskRes] = await Promise.all([
    supabase
      .from("advbox_lawsuits")
      .select("advbox_id, number, area, court, phase, status, last_movement_at, responsible_name, encerrado_at")
      .eq("customer_id", cid)
      .order("last_movement_at", { ascending: false, nullsFirst: false })
      .limit(10),
    supabase
      .from("advbox_tasks")
      .select("title, date_deadline, status")
      .eq("customer_id", cid)
      .eq("done", false)
      .order("date_deadline", { ascending: true, nullsFirst: false })
      .limit(10),
  ]);
  const lawsuits: LawsuitRow[] = lawRes.data || [];
  const tasks: TaskRow[] = taskRes.data || [];
  const lawIds = lawsuits.map((l) => l.advbox_id).filter((x): x is number => typeof x === "number");
  const numbers = new Set<string>();
  for (const l of lawsuits) {
    const n = String(l.number || "").trim();
    if (n) { numbers.add(n); const dg = onlyDigits(n); if (dg) numbers.add(dg); }
  }

  const movements: MovementItem[] = [];
  if (lawIds.length) {
    const { data } = await supabase
      .from("advbox_movements")
      .select("description, date")
      .in("lawsuit_id", lawIds)
      .order("date", { ascending: false })
      .limit(8);
    for (const m of data || []) movements.push({ date: m.date, text: m.description, source: "advbox" });
  }
  if (numbers.size) {
    try {
      const { data } = await supabase
        .from("processo_andamentos")
        .select("descricao, complemento, data_movimentacao")
        .in("numero_processo", [...numbers])
        .order("data_movimentacao", { ascending: false })
        .limit(8);
      for (const m of data || []) {
        movements.push({
          date: m.data_movimentacao,
          text: [m.descricao, m.complemento].filter(Boolean).join(" — "),
          source: "tribunal",
        });
      }
    } catch (e) {
      console.error("[wa-client-context] processo_andamentos falhou (não fatal)", e);
    }
  }
  return { client, lawsuits, movements, tasks };
}

export interface ClientAiContext {
  identified: boolean;
  reason?: string;
  clientName?: string | null;
  /** Texto pronto para anexar ao system prompt (regras + dados). */
  promptBlock: string;
}

export async function buildClientAiContext(supabase: any, contactPhone: unknown): Promise<ClientAiContext> {
  try {
    const id = await identifyClientByPhone(supabase, contactPhone);
    if (id.status !== "identified") {
      return { identified: false, reason: id.reason, promptBlock: "\n\n" + CLIENT_UNIDENTIFIED_RULES };
    }
    const data = await loadClientProcessData(supabase, id.client);
    const text = formatClientContext(data);
    return {
      identified: true,
      clientName: id.client.name || null,
      promptBlock: `\n\n${CLIENT_AI_RULES}\n\n## DADOS DO PROCESSO (uso interno do agente; só do cliente identificado):\n${text}`,
    };
  } catch (e) {
    console.error("[wa-client-context] falha ao montar contexto (tratando como não identificado)", e);
    return { identified: false, reason: "error", promptBlock: "\n\n" + CLIENT_UNIDENTIFIED_RULES };
  }
}
