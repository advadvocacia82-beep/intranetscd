// Endereço do tomador: busca no ADVBox e completa o cadastro do cliente no Asaas (só os campos vazios).
// Tudo o que fala com o Asaas, o ADVBox, os Correios (CEP) ou o banco é injetado (`DepsEndereco`),
// para os testes rodarem com dados simulados — nenhuma chamada real.
import {
  type ClienteAdvbox, type Endereco, type Escolha, type Mudanca, cep8, clienteDoAdvbox, corpoParaAsaas, decidirAutomatico, digitos,
  documentoValido, enderecoDoAsaas, errosDoEndereco, escolherClienteAdvbox, faltando, mesclar, normalizarNome,
} from "./nfse-endereco-regras.ts";
import { traduzirErroNota } from "./nfse-regras.ts";

export interface RespostaAsaas { ok: boolean; status: number; data: any }
export interface DadosCep { logradouro: string; bairro: string; cidade: string; uf: string }
export interface DepsEndereco {
  asaas(path: string, init?: { method?: string; body?: string }): Promise<RespostaAsaas>;
  /** Linhas de clientes do ADVBox com esse CPF/CNPJ (só dígitos). */
  advboxPorDocumento(documento: string): Promise<any[]>;
  /** Linhas de clientes do ADVBox com esse nome completo. */
  advboxPorNome(nome: string): Promise<any[]>;
  cep(cep: string): Promise<DadosCep | null>;
  evento(e: { nota_id?: string | null; tipo: string; mensagem?: string | null; detalhes?: unknown; user_id?: string | null }): Promise<void>;
  /** Guarda na intranet o cadastro que o Asaas devolveu. */
  guardarCliente(cliente: any): Promise<void>;
}

const erroAsaas = (data: any): string =>
  Array.isArray(data?.errors) ? data.errors.map((e: any) => e.description ?? e.code).join("; ") : typeof data === "string" ? data : JSON.stringify(data ?? {});

async function lerCliente(customerId: string, d: DepsEndereco) {
  const r = await d.asaas(`/customers/${encodeURIComponent(customerId)}`);
  if (!r.ok || !r.data?.id) throw new Error(r.status === 404 ? "Cliente não encontrado no Asaas." : traduzirErroNota(erroAsaas(r.data)));
  if (r.data.deleted) throw new Error("Este cliente foi excluído no Asaas.");
  return r.data;
}

async function procurarNoAdvbox(cli: any, d: DepsEndereco): Promise<Escolha> {
  const doc = digitos(cli?.cpfCnpj);
  const porDoc = documentoValido(doc) ? (await d.advboxPorDocumento(doc)).map(clienteDoAdvbox).filter((c) => c.documento === doc) : [];
  const nome = normalizarNome(cli?.name);
  const porNome = porDoc.length || nome.split(" ").length < 2 ? [] : (await d.advboxPorNome(String(cli.name))).map(clienteDoAdvbox).filter((c) => normalizarNome(c.nome) === nome);
  return escolherClienteAdvbox(porDoc, porNome);
}

async function comCidadeDoCep(e: Endereco, d: DepsEndereco): Promise<Endereco> {
  if (e.cidade || !cep8(e.cep)) return e;
  const c = await d.cep(cep8(e.cep)).catch(() => null);
  return c?.cidade ? { ...e, cidade: c.cidade, uf: e.uf || c.uf } : e;
}

export interface Sugestao {
  situacao: "completo" | "encontrado" | "varios" | "nao_encontrado";
  cliente: { id: string; nome: string | null; cpf_cnpj: string | null };
  atual: Endereco; faltando: string[];
  /** Como o cliente foi achado no ADVBox. Pelo nome = CPF/CNPJ não confere (a tela avisa). */
  por?: "documento" | "nome";
  advbox?: { id: number; nome: string; documento: string };
  sugestao?: Endereco;
  opcoes?: ClienteAdvbox[];
}

/** Tela "Conferir": o que falta no Asaas e o que o ADVBox tem. Só leitura. */
export async function buscarSugestao(customerId: string, d: DepsEndereco): Promise<Sugestao> {
  const cli = await lerCliente(customerId, d);
  const atual = enderecoDoAsaas(cli);
  const base = { cliente: { id: cli.id, nome: cli.name ?? null, cpf_cnpj: cli.cpfCnpj ?? null }, atual, faltando: faltando(atual) };
  if (!base.faltando.length) return { situacao: "completo", ...base };
  const e = await procurarNoAdvbox(cli, d);
  if (e.tipo === "nenhum") return { situacao: "nao_encontrado", ...base };
  if (e.tipo === "varios") return { situacao: "varios", por: e.por, opcoes: e.opcoes, ...base };
  return {
    situacao: "encontrado", por: e.por, advbox: { id: e.cliente.advbox_id, nome: e.cliente.nome, documento: e.cliente.documento },
    sugestao: await comCidadeDoCep(mesclar(atual, e.cliente.endereco), d), ...base,
  };
}

export interface MetaEndereco {
  origem: "advbox" | "digitado"; advboxId?: number | null; notaId?: string | null; userId?: string | null; quem?: string | null;
  automatico?: boolean; emLote?: boolean; ajustado?: boolean;
}
export type ResultadoSalvar = { ok: true; alterou: boolean; mudancas: Mudanca[]; endereco: Endereco } | { ok: false; erro: string };

/** Grava no Asaas só os campos que estão vazios lá e registra de onde veio o endereço, quem confirmou e quando. */
export async function salvarEndereco(customerId: string, informado: Partial<Endereco>, meta: MetaEndereco, d: DepsEndereco): Promise<ResultadoSalvar> {
  const cli = await lerCliente(customerId, d);
  const atual = enderecoDoAsaas(cli);
  const final = await comCidadeDoCep(mesclar(atual, { ...informado, cep: cep8(informado.cep) }), d);
  const erros = errosDoEndereco(final);
  if (erros.length) return { ok: false, erro: `Endereço incompleto: ${erros.join(", ")}.` };
  const { body, mudancas } = corpoParaAsaas(atual, final);
  if (!Object.keys(body).length) return { ok: true, alterou: false, mudancas: [], endereco: final };
  const put = await d.asaas(`/customers/${encodeURIComponent(customerId)}`, { method: "PUT", body: JSON.stringify(body) });
  if (!put.ok || !put.data?.id) return { ok: false, erro: `O Asaas não aceitou o endereço: ${traduzirErroNota(erroAsaas(put.data))}` };
  await d.guardarCliente(put.data).catch(() => undefined);
  const fonte = meta.origem === "advbox" ? `Endereço veio do ADVBox${meta.ajustado ? " (ajustado na tela)" : ""}` : "Endereço digitado na intranet";
  const quem = meta.automatico ? "completado automaticamente (CPF/CNPJ igual)" : `confirmado por ${meta.quem || "usuário da intranet"}${meta.emLote ? " (em lote)" : ""}`;
  await d.evento({
    nota_id: meta.notaId ?? null, tipo: meta.origem === "advbox" ? "ENDERECO_DO_ADVBOX" : "ENDERECO_DIGITADO", user_id: meta.userId ?? null,
    mensagem: `${fonte}; ${quem}. Preenchido no Asaas: ${mudancas.map((m) => `${m.campo} ${m.para}`).join(", ")}.`,
    detalhes: { customer: customerId, advbox_id: meta.advboxId ?? null, campos: mudancas, automatico: !!meta.automatico, em_lote: !!meta.emLote },
  });
  const depois = enderecoDoAsaas(put.data);
  const resta = faltando(depois);
  if (resta.length) return { ok: false, erro: `O Asaas gravou o endereço, mas ainda falta ${resta.join(", ")}. Confira o CEP informado.` };
  return { ok: true, alterou: true, mudancas, endereco: depois };
}

export type ResultadoAuto = { ok: true; completou: boolean; mudancas: Mudanca[] } | { ok: false; motivo: string };

/**
 * Emissão automática (Asaas e baixa manual) e atualização em lote: completa o Asaas sozinha só com
 * CPF/CNPJ igual, um único cliente no ADVBox e endereço completo. Lança erro se o Asaas não responder
 * (quem chama decide: a emissão segue como antes).
 */
export async function completarAutomatico(customerId: string, meta: Omit<MetaEndereco, "origem">, d: DepsEndereco): Promise<ResultadoAuto> {
  const cli = await lerCliente(customerId, d);
  const atual = enderecoDoAsaas(cli);
  if (!faltando(atual).length) return { ok: true, completou: false, mudancas: [] };
  const escolha = await procurarNoAdvbox(cli, d);
  let cidadeDoCep: DadosCep | null = null;
  if (escolha.tipo === "unico") {
    const m = mesclar(atual, escolha.cliente.endereco);
    if (!m.cidade && cep8(m.cep)) cidadeDoCep = await d.cep(cep8(m.cep)).catch(() => null);
  }
  const dec = decidirAutomatico({ documentoAsaas: cli.cpfCnpj, atual, escolha, cidadeDoCep });
  if (dec.ok === false) return { ok: false, motivo: dec.motivo };
  const r = await salvarEndereco(customerId, dec.endereco, { ...meta, origem: "advbox", advboxId: dec.cliente.advbox_id, automatico: meta.automatico ?? !meta.emLote }, d);
  if (r.ok === false) return { ok: false, motivo: `Endereço do cliente incompleto no Asaas. ${r.erro}` };
  return { ok: true, completou: r.alterou, mudancas: r.mudancas };
}

export interface ItemLote {
  customer: string; nome: string | null; cpf_cnpj: string | null; faltando: string[];
  situacao: "pronto" | "incompleto" | "varios" | "sem_cpf" | "nao_encontrado";
  mudancas: Mudanca[]; motivo: string | null;
}
const MOTIVO_LOTE: Record<string, string> = {
  sem_cpf: "Sem CPF/CNPJ no Asaas", nao_encontrado: "Não encontrado no ADVBox pelo CPF/CNPJ", varios: "Mais de um cliente no ADVBox com este CPF/CNPJ",
};

/** Prévia do "Puxar endereços do ADVBox": o que mudaria em cada cliente do Asaas sem endereço. Só leitura. */
export async function previaLote(clientes: { asaas_id: string; name: string | null; cpf_cnpj: string | null; raw_payload: any }[], d: DepsEndereco): Promise<ItemLote[]> {
  const ceps = new Map<string, DadosCep | null>();
  const itens: ItemLote[] = [];
  for (const c of clientes) {
    if (c.raw_payload?.deleted) continue;
    const atual = enderecoDoAsaas(c.raw_payload ?? {});
    const falta = faltando(atual);
    if (!falta.length) continue;
    const base = { customer: c.asaas_id, nome: c.name, cpf_cnpj: c.cpf_cnpj, faltando: falta, mudancas: [] as Mudanca[] };
    const doc = digitos(c.cpf_cnpj ?? c.raw_payload?.cpfCnpj);
    if (!documentoValido(doc)) { itens.push({ ...base, situacao: "sem_cpf", motivo: MOTIVO_LOTE.sem_cpf }); continue; }
    const escolha = escolherClienteAdvbox((await d.advboxPorDocumento(doc)).map(clienteDoAdvbox).filter((x) => x.documento === doc), []);
    if (escolha.tipo !== "unico") { const s = escolha.tipo === "varios" ? "varios" : "nao_encontrado"; itens.push({ ...base, situacao: s, motivo: MOTIVO_LOTE[s] }); continue; }
    const m = mesclar(atual, escolha.cliente.endereco);
    let cidadeDoCep: DadosCep | null = null;
    if (!m.cidade && cep8(m.cep)) {
      if (!ceps.has(m.cep)) ceps.set(m.cep, await d.cep(m.cep).catch(() => null));
      cidadeDoCep = ceps.get(m.cep) ?? null;
    }
    const dec = decidirAutomatico({ documentoAsaas: doc, atual, escolha, cidadeDoCep });
    if (dec.ok === false) { itens.push({ ...base, situacao: "incompleto", motivo: `ADVBox incompleto: ${errosDoEndereco(m).join(", ") || "confira o cadastro"}`, mudancas: corpoParaAsaas(atual, m).mudancas }); continue; }
    itens.push({ ...base, situacao: "pronto", motivo: null, mudancas: corpoParaAsaas(atual, dec.endereco).mudancas });
  }
  return itens;
}
