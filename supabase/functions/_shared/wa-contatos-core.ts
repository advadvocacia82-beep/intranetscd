/**
 * Regras puras da busca de contatos do WhatsApp (sem Deno/Supabase), usadas
 * pela função `zapi-contatos` e pela tela — e testadas no vitest.
 *
 * Objetivo: achar um cliente pelo NOME mesmo que ele nunca tenha mandado
 * mensagem (agenda/conversas do celular via Z-API e cadastro do ADVBox).
 */

export interface ContatoEncontrado {
  nome: string;
  telefone: string; // 55 + DDD + número, só dígitos
  origem: "whatsapp" | "advbox";
}

/** Minúsculas e sem acentos ("João" → "joao"). */
export function normalizarTexto(v: unknown): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function soDigitos(v: unknown): string {
  return String(v ?? "").replace(/\D/g, "");
}

/**
 * Telefone brasileiro "enviável": 55 + DDD + 8/9 dígitos. Recusa LID, grupo e
 * números de outro tamanho (nunca inventa número).
 */
export function telefoneBR(v: unknown): string | null {
  const bruto = String(v ?? "");
  if (/@lid|@g\.us|-group/i.test(bruto)) return null;
  const d = soDigitos(bruto.replace(/@.*$/, ""));
  if (!d) return null;
  const local = d.startsWith("55") && d.length >= 12 ? d.slice(2) : d;
  if (local.length < 10 || local.length > 11) return null;
  if (local.startsWith("0")) return null;
  return `55${local}`;
}

/**
 * Variações do mesmo celular com e sem o nono dígito: o WhatsApp de números
 * antigos usa a forma de 8 dígitos, o cadastro costuma ter a de 9.
 */
export function variantesTelefone(v: unknown): string[] {
  const t = telefoneBR(v);
  if (!t) return [];
  const local = t.slice(2);
  const ddd = local.slice(0, 2);
  const resto = local.slice(2);
  const out = new Set<string>([t]);
  if (resto.length === 9 && resto.startsWith("9")) out.add(`55${ddd}${resto.slice(1)}`);
  if (resto.length === 8 && /^[6-9]/.test(resto)) out.add(`55${ddd}9${resto}`);
  return [...out];
}

/** Chave para reconhecer o mesmo número: DDD + últimos 8 dígitos. */
export function chaveTelefone(v: unknown): string | null {
  const t = telefoneBR(v);
  if (!t) return null;
  const local = t.slice(2);
  return `${local.slice(0, 2)}${local.slice(-8)}`;
}

/** Um cadastro pode trazer vários telefones no mesmo campo ("(85) 9999-0000 / 85 98888-1111"). */
export function extrairTelefones(texto: unknown): string[] {
  const partes = String(texto ?? "").split(/[\/,;|\n]+|\s+e\s+|\s+ou\s+/i);
  const out: string[] = [];
  for (const p of partes) {
    const t = telefoneBR(p);
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/** Nome que a Z-API devolve para um contato (agenda > nome comercial > nome do perfil). */
export function nomeContatoZapi(c: any): string {
  return String(c?.name || c?.vname || c?.short || c?.notify || "").trim();
}

/**
 * Filtra contatos pelo termo: nome sem acento (todas as palavras precisam
 * aparecer) ou dígitos do telefone (a partir de 4 dígitos).
 */
export function filtrarContatos(lista: ContatoEncontrado[], termo: string, limite = 30): ContatoEncontrado[] {
  const q = normalizarTexto(termo);
  if (q.length < 2) return [];
  const qDig = soDigitos(termo);
  const palavras = q.split(" ").filter(Boolean);
  const somenteNumero = /^[\d\s()+-]+$/.test(termo.trim());
  const achados: Array<{ c: ContatoEncontrado; rank: number }> = [];
  for (const c of lista) {
    const nome = normalizarTexto(c.nome);
    let rank = -1;
    if (!somenteNumero && nome && palavras.every((p) => nome.includes(p))) {
      rank = nome.startsWith(q) ? 0 : 1;
    } else if (qDig.length >= 4 && c.telefone.includes(qDig)) {
      rank = 2;
    }
    if (rank >= 0) achados.push({ c, rank });
  }
  achados.sort((a, b) => a.rank - b.rank || a.c.nome.localeCompare(b.c.nome, "pt-BR"));
  return achados.slice(0, limite).map((a) => a.c);
}

/** Junta listas sem repetir o mesmo número (fica o primeiro que tiver nome). */
export function unirContatos(...listas: ContatoEncontrado[][]): ContatoEncontrado[] {
  const porChave = new Map<string, ContatoEncontrado>();
  for (const lista of listas) {
    for (const c of lista) {
      const k = chaveTelefone(c.telefone);
      if (!k) continue;
      const atual = porChave.get(k);
      if (!atual || (!atual.nome && c.nome)) porChave.set(k, c);
    }
  }
  return [...porChave.values()];
}
