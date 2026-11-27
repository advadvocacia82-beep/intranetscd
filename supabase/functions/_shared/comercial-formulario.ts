// Formulário Geral da intranet ligado ao WhatsApp Comercial.
//
// 1) `resolverLinkFormulario`: devolve o link PÚBLICO do Formulário Geral (já com telefone/nome do lead
//    preenchidos) para a IA mandar ao lead durante a qualificação.
// 2) `aplicarFormularioNoLead`: quando o lead envia o formulário, casa a resposta com a conversa/lead do
//    Comercial pelo TELEFONE (igualdade de número normalizado, nunca "últimos 8 dígitos") e grava as informações
//    para qualificação.
//
// REGRA DO NEGÓCIO: nada aqui move o lead de etapa nem altera status/lead_status. O movimento no CRM é manual.
// Funções puras (sem Deno-only) para poderem ser testadas em vitest.

export const FORM_BASE_URL = "https://intranetscd.lovable.app";
export const FORM_SLUG_GERAL = "geral";

export const onlyDigits = (v: unknown): string => String(v ?? "").replace(/\D/g, "");

/** Variantes equivalentes de um telefone BR: com/sem 55 e com/sem o 9º dígito do celular. */
export function variantesTelefone(valor: unknown): string[] {
  let d = onlyDigits(valor);
  if (!d) return [];
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length < 10 || d.length > 11) return d.length >= 8 ? [d] : []; // fora do padrão BR: só igualdade exata
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  const nacionais = new Set<string>([d]);
  if (resto.length === 9 && resto.startsWith("9")) nacionais.add(ddd + resto.slice(1)); // sem o 9
  if (resto.length === 8 && /^[6-9]/.test(resto)) nacionais.add(ddd + "9" + resto); // com o 9
  const out = new Set<string>();
  for (const n of nacionais) {
    out.add(n);
    out.add("55" + n);
  }
  return Array.from(out);
}

/** Dois telefones são o mesmo número (mesma pessoa/linha)? Igualdade de variantes, nunca sufixo. */
export function mesmoTelefone(a: unknown, b: unknown): boolean {
  const va = variantesTelefone(a);
  if (!va.length) return false;
  const vb = new Set(variantesTelefone(b));
  return va.some((x) => vb.has(x));
}

/** Telefone no formato (DD) 9XXXX-XXXX para pré-preencher o campo do formulário. */
export function telefoneParaFormulario(valor: unknown): string {
  let d = onlyDigits(valor);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

export type FormularioRow = {
  token_publico?: string | null;
  ativo?: boolean | null;
  expira_em?: string | null;
  is_modelo?: boolean | null;
  slug?: string | null;
  created_at?: string | null;
};

/** Escolhe o formulário geral utilizável (ativo, não expirado), preferindo o mais antigo/não-modelo. Puro. */
export function escolherFormularioGeral(rows: FormularioRow[], agora = new Date()): FormularioRow | null {
  const ok = (rows || []).filter((r) => {
    if (!r?.token_publico || r.token_publico.length < 20) return false;
    if (r.ativo === false) return false;
    if (r.expira_em && new Date(r.expira_em).getTime() <= agora.getTime()) return false;
    return true;
  });
  ok.sort((a, b) => Number(!!a.is_modelo) - Number(!!b.is_modelo) || String(a.created_at || "").localeCompare(String(b.created_at || "")));
  return ok[0] ?? null;
}

export function montarLinkFormulario(token: string, opts: { telefone?: string | null; nome?: string | null } = {}): string {
  const qs = new URLSearchParams();
  const tel = telefoneParaFormulario(opts.telefone);
  if (tel) qs.set("telefone", tel);
  const nome = String(opts.nome ?? "").trim();
  if (nome && nome.length <= 80 && !/^\+?\d[\d\s()-]*$/.test(nome)) qs.set("nome", nome);
  const q = qs.toString();
  return `${FORM_BASE_URL}/f/${token}${q ? `?${q}` : ""}`;
}

/** Link público do Formulário Geral com telefone/nome do lead preenchidos; null se não houver formulário ativo. */
export async function resolverLinkFormulario(
  sb: any,
  opts: { telefone?: string | null; nome?: string | null } = {},
): Promise<string | null> {
  try {
    const { data } = await sb
      .from("form_formularios")
      .select("token_publico, ativo, expira_em, is_modelo, slug, created_at")
      .eq("slug", FORM_SLUG_GERAL)
      .eq("ativo", true)
      .limit(10);
    const f = escolherFormularioGeral((data || []) as FormularioRow[]);
    return f?.token_publico ? montarLinkFormulario(f.token_publico, opts) : null;
  } catch (e) {
    console.error("[comercial-formulario] resolverLinkFormulario", e);
    return null;
  }
}

// ───────────────────────── Resumo da resposta ─────────────────────────

const OCULTAR = new Set(["cpf", "nascimento", "rg", "endereco"]);

export type CampoRotulo = { chave: string; rotulo: string; tipo?: string | null };

function valorLegivel(v: unknown): string {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(String).filter(Boolean).join(", ");
  if (typeof v === "object") return "";
  return String(v).trim();
}

/** Linhas "Pergunta: resposta" (sem CPF, nascimento e endereço), com limite de tamanho. */
export function resumirRespostaFormulario(
  dados: Record<string, unknown> | null | undefined,
  campos: CampoRotulo[] = [],
  limite = 1800,
): { linhas: string[]; texto: string } {
  const rot = new Map(campos.map((c) => [c.chave, c]));
  const linhas: string[] = [];
  let total = 0;
  for (const [chave, bruto] of Object.entries(dados || {})) {
    if (OCULTAR.has(chave)) continue;
    const campo = rot.get(chave);
    if (campo && ["anexo", "foto", "arquivo"].includes(String(campo.tipo))) continue;
    const valor = valorLegivel(bruto);
    if (!valor) continue;
    const linha = `${campo?.rotulo || chave}: ${valor.slice(0, 400)}`;
    if (total + linha.length > limite) break;
    linhas.push(linha);
    total += linha.length + 1;
  }
  return { linhas, texto: linhas.join("\n") };
}

const PLACEHOLDER_NOME = /^(lead sem nome|lead whatsapp|cliente em identificação|\+?\d[\d\s()-]*)$/i;

export function nomeEhPlaceholder(nome: unknown): boolean {
  const n = String(nome ?? "").trim();
  return !n || PLACEHOLDER_NOME.test(n);
}

const FMT_DATA_HORA = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});

export type RespostaFormulario = {
  id: string;
  formulario_id?: string | null;
  nome?: string | null;
  telefone?: string | null;
  cidade?: string | null;
  area?: string | null;
  assunto?: string | null;
  dados?: Record<string, unknown> | null;
};

/** Bloco de qualificação gravado em conversation_state.qualificacao.formulario. Puro. */
export function montarBlocoQualificacao(r: RespostaFormulario, linhas: string[], agora = new Date()) {
  const d = (r.dados || {}) as Record<string, unknown>;
  const pick = (k: string) => valorLegivel(d[k]) || null;
  return {
    resposta_id: r.id,
    recebido_em: agora.toISOString(),
    assunto: r.assunto || pick("assunto"),
    area: r.area || null,
    cidade: r.cidade || pick("cidade"),
    descricao: pick("descricao"),
    ja_tentou: pick("ja_tentou"),
    foi_justica: pick("foi_justica"),
    processo_numero: pick("processo_numero"),
    processo_advogado: pick("processo_advogado"),
    melhor_horario: pick("melhor_horario"),
    expectativa: pick("expectativa"),
    email: pick("email"),
    resumo: linhas.slice(0, 40),
  };
}

/**
 * Casa a resposta do formulário com a conversa/lead do WhatsApp Comercial pelo telefone e registra as informações.
 * NÃO altera etapa, status nem lead_status. Retorna {matched:false} se não achou ninguém (resposta segue na tela de
 * Formulários para a equipe).
 */
export async function aplicarFormularioNoLead(
  sb: any,
  resposta: RespostaFormulario,
): Promise<{ matched: boolean; lead_id?: string | null; conversation_id?: string | null }> {
  const variantes = variantesTelefone(resposta.telefone);
  if (!variantes.length) return { matched: false };

  // Conversa do Comercial com o mesmo telefone (igualdade de variantes), a mais recente.
  const { data: convs } = await sb
    .from("whatsapp_conversations")
    .select("id, contact_name, contact_phone, conversation_state, last_message_at")
    .eq("sector", "comercial")
    .in("contact_phone", variantes)
    .is("merged_into_id", null)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(1);
  const conv = convs?.[0] ?? null;

  // Lead: pela conversa; senão pelo telefone.
  let lead: any = null;
  if (conv?.id) {
    const { data } = await sb.from("crm_leads")
      .select("id, nome, email, observacoes").eq("whatsapp_conversation_id", conv.id)
      .order("updated_at", { ascending: false }).limit(1);
    lead = data?.[0] ?? null;
  }
  if (!lead) {
    const { data } = await sb.from("crm_leads")
      .select("id, nome, email, observacoes").in("telefone", variantes)
      .order("updated_at", { ascending: false }).limit(1);
    lead = data?.[0] ?? null;
  }
  if (!conv && !lead) return { matched: false };

  let campos: CampoRotulo[] = [];
  if (resposta.formulario_id) {
    const { data } = await sb.from("form_campos").select("chave, rotulo, tipo").eq("formulario_id", resposta.formulario_id);
    campos = (data || []) as CampoRotulo[];
  }
  const { linhas, texto } = resumirRespostaFormulario(resposta.dados, campos);
  const agora = new Date();
  const bloco = montarBlocoQualificacao(resposta, linhas, agora);

  if (conv?.id) {
    const estado = (conv.conversation_state as Record<string, any>) || {};
    const qual = (estado.qualificacao as Record<string, any>) || {};
    const patch: Record<string, unknown> = {
      conversation_state: { ...estado, qualificacao: { ...qual, formulario_preenchido: true, formulario: bloco } },
      updated_at: agora.toISOString(),
    };
    if (nomeEhPlaceholder(conv.contact_name) && resposta.nome && !nomeEhPlaceholder(resposta.nome)) patch.contact_name = resposta.nome;
    await sb.from("whatsapp_conversations").update(patch).eq("id", conv.id);
  }

  if (lead?.id) {
    const quando = FMT_DATA_HORA.format(agora);
    const novoTrecho = `📋 Formulário recebido em ${quando}:\n${texto}`.slice(0, 2200);
    const patch: Record<string, unknown> = {
      observacoes: [lead.observacoes, novoTrecho].filter(Boolean).join("\n\n").slice(0, 6000),
      updated_at: agora.toISOString(),
    };
    if (nomeEhPlaceholder(lead.nome) && resposta.nome && !nomeEhPlaceholder(resposta.nome)) patch.nome = resposta.nome;
    if (!lead.email && bloco.email) patch.email = bloco.email;
    await sb.from("crm_leads").update(patch).eq("id", lead.id);
    await sb.from("crm_pipeline_events").insert({
      lead_id: lead.id,
      tipo: "formulario_recebido",
      payload: { resposta_id: resposta.id, assunto: bloco.assunto, cidade: bloco.cidade },
    });
  }

  return { matched: true, lead_id: lead?.id ?? null, conversation_id: conv?.id ?? null };
}
