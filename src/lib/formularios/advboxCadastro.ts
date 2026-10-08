// Converte respostas do formulário no formato do POST /customers do ADVBox.
// Nunca inventa dados: campo ausente fica vazio.
export interface DadosAdvbox {
  name: string;
  identification: string;
  document: string;
  birthdate: string; // YYYY-MM-DD
  occupation: string;
  cellphone: string;
  phone: string;
  email: string;
  postalcode: string; // 99999-999
  street: string;
  region: string;
  city: string;
  state: string;
  notes: string;
}

const t = (v: unknown) => (v == null ? "" : Array.isArray(v) ? v.join(", ") : String(v).trim());
const so = (v: string) => v.replace(/\D/g, "");

export function dataIso(v: string): string {
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

export function cepFormatado(v: string): string {
  const d = so(v);
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : "";
}

/** Telefone local com DDD, sem código do país (exigência do ADVBox). */
export function telefoneLocal(v: string): string {
  let d = so(v);
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  return d.length >= 10 ? d : "";
}

export function montarDadosAdvbox(
  dados: Record<string, unknown> | null,
  extra: { nome?: string | null; cpf?: string | null; telefone?: string | null } = {},
): DadosAdvbox {
  const d = dados ?? {};
  const rua = [t(d.endereco), t(d.numero) && `nº ${t(d.numero)}`, t(d.complemento)].filter(Boolean).join(", ");
  const notas = [
    t(d.estado_civil) && `Estado civil: ${t(d.estado_civil)}`,
    t(d.nome_mae) && `Mãe: ${t(d.nome_mae)}`,
    t(d.nome_pai) && `Pai: ${t(d.nome_pai)}`,
    t(d.ponto_referencia) && `Referência: ${t(d.ponto_referencia)}`,
    t(d.assunto) && `Assunto: ${t(d.assunto)}`,
    t(d.unidade) && `Unidade: ${t(d.unidade)}`,
    "Cadastro originado de formulário da intranet SCD.",
  ].filter(Boolean).join("\n");
  return {
    name: t(d.nome) || t(extra.nome),
    identification: so(t(d.cpf) || t(extra.cpf)),
    document: t(d.rg),
    birthdate: dataIso(t(d.nascimento)),
    occupation: t(d.profissao),
    cellphone: telefoneLocal(t(d.telefone) || t(extra.telefone)),
    phone: telefoneLocal(t(d.telefone2)),
    email: t(d.email),
    postalcode: cepFormatado(t(d.cep)),
    street: rua,
    region: t(d.bairro),
    city: t(d.cidade),
    state: t(d.uf).toUpperCase().slice(0, 2),
    notes: notas,
  };
}

/** Escolhe a origem do ADVBox pelo "Como conheceu o escritório?". */
export function origemSugerida(comoConheceu: string, origens: { id: number; nome: string }[]): number | null {
  const n = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const c = n(comoConheceu || "");
  const alvo = c.includes("INDICA") ? "INDICA" : c.includes("GOOGLE") ? "GOOGLE" : c.includes("INSTAGRAM") ? "INSTAGRAM"
    : c.includes("FACEBOOK") ? "FACEBOOK" : c ? "ESCRIT" : "";
  return origens.find((o) => alvo && n(o.nome).includes(alvo))?.id ?? null;
}
