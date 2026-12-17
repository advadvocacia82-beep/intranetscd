// Endereço do tomador da NFS-e: regras puras (sem banco, sem Asaas, sem ADVBox), usadas pela tela e pelo servidor.
// O ADVBox guarda o endereço em texto livre ("RUA X, Nº 12" / "RUA Y S/N"); aqui ele vira os campos do Asaas.

export interface Endereco { logradouro: string; numero: string; complemento: string; bairro: string; cep: string; cidade: string; uf: string }
export const ENDERECO_VAZIO: Endereco = { logradouro: "", numero: "", complemento: "", bairro: "", cep: "", cidade: "", uf: "" };
export const SEM_NUMERO = "S/N";
const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

export const digitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const limpo = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
/** CEP sempre com 8 dígitos; qualquer outra coisa é "sem CEP". */
export const cep8 = (v: unknown) => { const d = digitos(v); return d.length === 8 ? d : ""; };
export const formatarCep = (v: unknown) => { const d = cep8(v); return d ? `${d.slice(0, 5)}-${d.slice(5)}` : limpo(v); };
export const documentoValido = (v: unknown) => { const d = digitos(v); return d.length === 11 || d.length === 14; };
export const normalizarNome = (v: unknown) => limpo(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

/** Campos sem os quais a prefeitura não aceita a nota (complemento e UF não são exigidos). */
export const CAMPOS_OBRIGATORIOS: [keyof Endereco, string][] = [["logradouro", "logradouro"], ["numero", "número"], ["bairro", "bairro"], ["cep", "CEP"], ["cidade", "cidade"]];
export function faltando(e: Endereco): string[] {
  return CAMPOS_OBRIGATORIOS.filter(([k]) => !limpo(e[k])).map(([, r]) => r);
}

/** Cadastro do cliente no Asaas → campos do endereço. */
export function enderecoDoAsaas(c: any): Endereco {
  return {
    logradouro: limpo(c?.address), numero: limpo(c?.addressNumber), complemento: limpo(c?.complement), bairro: limpo(c?.province),
    cep: limpo(c?.postalCode), cidade: limpo(c?.cityName), uf: limpo(c?.state),
  };
}

/** Separa o número do logradouro só quando ele está marcado (", 22", "Nº 180", "S/N"). "RUA 12" não tem número. */
export function separarNumero(rua: unknown): { logradouro: string; numero: string } {
  const s = limpo(rua).replace(/[\s.,;]+$/, "");
  const fim = (t: string) => t.replace(/[\s.,;\-]+$/, "");
  let m = /[\s,]+s\s*\/\s*n[º°]?$/i.exec(s);
  if (m) return { logradouro: fim(s.slice(0, m.index)), numero: SEM_NUMERO };
  m = /[\s,]*(?:\bn[º°]\.?|\bn\.|\bno\.|\bn[úu]mero)\s*(\d{1,6}\s?[A-Za-z]?)$/i.exec(s);
  if (m && m.index > 0) return { logradouro: fim(s.slice(0, m.index)), numero: m[1].replace(/\s/g, "").toUpperCase() };
  m = /\s*,\s*(\d{1,6}\s?[A-Za-z]?)$/.exec(s);
  if (m && m.index > 0) return { logradouro: fim(s.slice(0, m.index)), numero: m[1].replace(/\s/g, "").toUpperCase() };
  return { logradouro: s, numero: "" };
}

/** "CARUTAPERA-MA" → cidade e UF separadas. */
export function separarCidadeUf(cidade: unknown, uf: unknown): { cidade: string; uf: string } {
  let c = limpo(cidade); let u = limpo(uf).toUpperCase();
  const m = /^(.*?)[\s\-\/,]+([A-Za-z]{2})$/.exec(c);
  if (m && UFS.includes(m[2].toUpperCase()) && (!u || !UFS.includes(u) || u === m[2].toUpperCase())) { c = limpo(m[1]); u = m[2].toUpperCase(); }
  return { cidade: c, uf: UFS.includes(u) ? u : "" };
}

/** Cliente do ADVBox (campos street, region, city, state, postalcode) → campos do endereço. O ADVBox não tem complemento. */
export function enderecoDoAdvbox(raw: any): Endereco {
  const { logradouro, numero } = separarNumero(raw?.street);
  const { cidade, uf } = separarCidadeUf(raw?.city, raw?.state);
  return { logradouro, numero, complemento: "", bairro: limpo(raw?.region), cep: cep8(raw?.postalcode), cidade, uf };
}

/** Junta os dois: o que JÁ está no Asaas sempre vence; o novo só entra onde o Asaas está vazio. */
export function mesclar(atual: Endereco, novo: Partial<Endereco>): Endereco {
  const r = { ...ENDERECO_VAZIO };
  for (const k of Object.keys(r) as (keyof Endereco)[]) r[k] = limpo(atual[k]) || limpo(novo[k]);
  return r;
}

/** Endereço final (já mesclado) serve para a nota? Devolve o que ainda impede, em português. */
export function errosDoEndereco(e: Endereco): string[] {
  const erros = faltando(e).map((r) => `falta ${r}`);
  if (limpo(e.cep) && !cep8(e.cep)) erros.push("o CEP precisa ter 8 dígitos");
  return erros;
}

const API: [keyof Endereco, string, string][] = [
  ["logradouro", "address", "Logradouro"], ["numero", "addressNumber", "Número"], ["complemento", "complement", "Complemento"],
  ["bairro", "province", "Bairro"], ["cep", "postalCode", "CEP"],
];
export interface Mudanca { campo: string; para: string }
/**
 * Corpo da atualização no Asaas: SÓ os campos que estão vazios lá. Nada preenchido é enviado de novo
 * (logo, nada é apagado nem sobrescrito). A cidade não é enviada: o Asaas a deduz do CEP.
 */
export function corpoParaAsaas(atual: Endereco, final: Endereco): { body: Record<string, string>; mudancas: Mudanca[] } {
  const body: Record<string, string> = {}; const mudancas: Mudanca[] = [];
  for (const [k, api, rotulo] of API) {
    if (limpo(atual[k])) continue;
    const v = k === "cep" ? cep8(final.cep) : limpo(final[k]);
    if (!v) continue;
    body[api] = v; mudancas.push({ campo: rotulo, para: k === "cep" ? formatarCep(v) : v });
  }
  if (!limpo(atual.cidade) && limpo(final.cidade)) mudancas.push({ campo: "Cidade", para: [final.cidade, final.uf].filter(Boolean).join("/") });
  // Asaas com CEP mas sem cidade: reenvia o MESMO CEP para ele deduzir a cidade (o valor não muda).
  if (!limpo(atual.cidade) && cep8(atual.cep) && !body.postalCode) body.postalCode = cep8(atual.cep);
  return { body, mudancas };
}

export interface ClienteAdvbox { advbox_id: number; nome: string; documento: string; endereco: Endereco }
export function clienteDoAdvbox(l: any): ClienteAdvbox {
  const raw = l?.raw ?? l ?? {};
  return {
    advbox_id: Number(l?.advbox_id ?? raw?.id), nome: limpo(l?.name ?? raw?.name),
    documento: digitos(l?.cpf_digits || l?.cnpj || l?.document || raw?.identification), endereco: enderecoDoAdvbox(raw),
  };
}

export type Escolha =
  | { tipo: "unico"; por: "documento" | "nome"; cliente: ClienteAdvbox }
  | { tipo: "varios"; por: "documento" | "nome"; opcoes: ClienteAdvbox[] }
  | { tipo: "nenhum" };
const assinatura = (e: Endereco) => [e.logradouro, e.numero, e.bairro, e.cep, e.cidade].map(normalizarNome).join("|");
/**
 * Primeiro o CPF/CNPJ; só sem nenhum resultado, o nome completo. Mais de um cliente com o mesmo nome
 * nunca é escolhido sozinho. Cadastros repetidos do MESMO CPF com o mesmo endereço contam como um.
 */
export function escolherClienteAdvbox(porDocumento: ClienteAdvbox[], porNome: ClienteAdvbox[]): Escolha {
  if (porDocumento.length) {
    const vistos = new Map<string, ClienteAdvbox>();
    for (const c of porDocumento) if (!vistos.has(assinatura(c.endereco))) vistos.set(assinatura(c.endereco), c);
    const unicos = [...vistos.values()];
    return unicos.length === 1 ? { tipo: "unico", por: "documento", cliente: unicos[0] } : { tipo: "varios", por: "documento", opcoes: porDocumento };
  }
  if (porNome.length === 1) return { tipo: "unico", por: "nome", cliente: porNome[0] };
  if (porNome.length > 1) return { tipo: "varios", por: "nome", opcoes: porNome };
  return { tipo: "nenhum" };
}

export const AVISO_ENDERECO = "Endereço do cliente incompleto no Asaas.";
export const COMO_RESOLVER = "Abra a nota, use \"Completar endereço\" e depois \"Tentar de novo\".";
const pendente = (detalhe: string) => `${AVISO_ENDERECO} ${detalhe} ${COMO_RESOLVER}`;

/**
 * Emissão automática: só completa o Asaas sozinha com CPF/CNPJ igual, um único cliente e endereço completo.
 * Em qualquer outro caso devolve o aviso em português e a nota vai para "Precisam de atenção".
 */
export function decidirAutomatico(p: { documentoAsaas: unknown; atual: Endereco; escolha: Escolha; cidadeDoCep?: { cidade: string; uf: string } | null }):
  { ok: true; endereco: Endereco; cliente: ClienteAdvbox } | { ok: false; motivo: string } {
  if (!documentoValido(p.documentoAsaas)) return { ok: false, motivo: pendente("O cliente está sem CPF/CNPJ no Asaas, então não dá para confirmar quem ele é no ADVBox.") };
  const e = p.escolha;
  if (e.tipo === "nenhum") return { ok: false, motivo: pendente("O cliente não foi encontrado no ADVBox.") };
  if (e.tipo === "varios") return { ok: false, motivo: pendente("O ADVBox tem mais de um cliente possível; é preciso escolher o certo.") };
  if (e.por !== "documento" || e.cliente.documento !== digitos(p.documentoAsaas))
    return { ok: false, motivo: pendente("O cliente foi encontrado no ADVBox só pelo nome, sem CPF/CNPJ igual.") };
  const final = mesclar(p.atual, e.cliente.endereco);
  if (!final.cidade && p.cidadeDoCep?.cidade) { final.cidade = p.cidadeDoCep.cidade; final.uf = final.uf || p.cidadeDoCep.uf; }
  const erros = errosDoEndereco(final);
  if (erros.length) return { ok: false, motivo: pendente(`O endereço no ADVBox está incompleto (${erros.join(", ")}).`) };
  return { ok: true, endereco: final, cliente: e.cliente };
}

/** O erro da nota fala de endereço? (aviso da intranet ou recusa do Asaas/prefeitura) */
export function ehErroDeEndereco(msg: unknown): boolean {
  return /endere[cç]o|logradouro|\bbairro\b|\bCEP\b|postalCode|addressNumber|province/i.test(String(msg ?? ""));
}
