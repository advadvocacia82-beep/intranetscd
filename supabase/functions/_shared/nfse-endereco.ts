// Endereço do tomador: busca no ADVBox e completa o cadastro do cliente no Asaas (só os campos vazios).
// Tudo o que fala com o Asaas, o ADVBox, os Correios (CEP) ou o banco é injetado (`DepsEndereco`),
// para os testes rodarem com dados simulados — nenhuma chamada real.
import {
  type ClienteAdvbox, type Decisao, type Endereco, type Mudanca, SEM_NUMERO, cep8, clienteDoAdvbox, corpoParaAsaas, decidirAutomatico, digitos,
  documentoValido, enderecoDoAsaas, errosDoEndereco, escolherClienteAdvbox, faltando, mesclar,
} from "./nfse-endereco-regras.ts";
import { traduzirErroNota } from "./nfse-regras.ts";

export interface RespostaAsaas { ok: boolean; status: number; data: any }
export interface DadosCep { logradouro: string; bairro: string; cidade: string; uf: string }
export interface DepsEndereco {
  asaas(path: string, init?: { method?: string; body?: string }): Promise<RespostaAsaas>;
  /** Linhas de clientes do ADVBox com esse CPF/CNPJ (só dígitos). */
  advboxPorDocumento(documento: string): Promise<any[]>;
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

/** Só pelo CPF/CNPJ igual — nunca pelo nome. */
async function procurarNoAdvbox(cli: any, d: DepsEndereco): Promise<ClienteAdvbox | null> {
  const doc = digitos(cli?.cpfCnpj);
  if (!documentoValido(doc)) return null;
  return escolherClienteAdvbox((await d.advboxPorDocumento(doc)).map(clienteDoAdvbox).filter((c) => c.documento === doc));
}

async function comCidadeDoCep(e: Endereco, d: DepsEndereco): Promise<Endereco> {
  if (e.cidade || !cep8(e.cep)) return e;
  const c = await d.cep(cep8(e.cep)).catch(() => null);
  return c?.cidade ? { ...e, cidade: c.cidade, uf: e.uf || c.uf } : e;
}

/** Lê o Asaas e o ADVBox e decide (sem gravar nada) se dá para completar o endereço sozinho. */
async function planejar(customerId: string, d: DepsEndereco): Promise<{ cli: any; atual: Endereco; dec: Decisao | null }> {
  const cli = await lerCliente(customerId, d);
  const atual = enderecoDoAsaas(cli);
  if (!faltando(atual).length) return { cli, atual, dec: null };
  const cliente = await procurarNoAdvbox(cli, d);
  let doCep: DadosCep | null = null;
  if (cliente) {
    const m = mesclar(atual, cliente.endereco);
    if (cep8(m.cep) && (!m.cidade || !m.bairro || !m.logradouro)) doCep = await d.cep(cep8(m.cep)).catch(() => null);
  }
  return { cli, atual, dec: decidirAutomatico({ documentoAsaas: cli.cpfCnpj, atual, cliente, doCep }) };
}

export type Previa = { completo: true } | { completo: false; ok: true; mudancas: Mudanca[] } | { completo: false; ok: false; detalhe: string };
/** Tela "Conferir" (só leitura): o endereço já está completo, será completado sozinho na emissão, ou não dá. */
export async function previaAutomatica(customerId: string, d: DepsEndereco): Promise<Previa> {
  const { atual, dec } = await planejar(customerId, d);
  if (!dec) return { completo: true };
  if (dec.ok === false) return { completo: false, ok: false, detalhe: dec.detalhe };
  return { completo: false, ok: true, mudancas: corpoParaAsaas(atual, dec.endereco).mudancas };
}

export interface Sugestao {
  situacao: "completo" | "encontrado" | "nao_encontrado";
  cliente: { id: string; nome: string | null; cpf_cnpj: string | null };
  atual: Endereco; faltando: string[];
  /** Por que não deu para completar sozinho. */
  detalhe?: string;
  advbox?: { id: number; nome: string; documento: string };
  /** O que o ADVBox tem (pode estar incompleto), já juntado com o Asaas. */
  sugestao?: Endereco;
}

/** "Completar endereço" (só quando o automático não resolveu): o que falta no Asaas e o que o ADVBox tem. Só leitura. */
export async function buscarSugestao(customerId: string, d: DepsEndereco): Promise<Sugestao> {
  const { cli, atual, dec } = await planejar(customerId, d);
  const base = { cliente: { id: cli.id, nome: cli.name ?? null, cpf_cnpj: cli.cpfCnpj ?? null }, atual, faltando: faltando(atual) };
  if (!dec) return { situacao: "completo", ...base };
  const c = dec.cliente;
  if (!c) return { situacao: "nao_encontrado", detalhe: dec.ok === false ? dec.detalhe : undefined, ...base };
  return {
    situacao: "encontrado", advbox: { id: c.advbox_id, nome: c.nome, documento: c.documento }, detalhe: dec.ok === false ? dec.detalhe : undefined,
    sugestao: dec.ok === false ? dec.parcial : dec.endereco, ...base,
  };
}

export interface MetaEndereco {
  origem: "advbox" | "digitado"; advboxId?: number | null; notaId?: string | null; userId?: string | null; quem?: string | null;
  automatico?: boolean; ajustado?: boolean; semNumero?: boolean;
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
  const quem = meta.automatico
    ? `completado automaticamente (CPF/CNPJ igual)${meta.semNumero ? `; sem número no ADVBox, usado "${SEM_NUMERO}"` : ""}`
    : `confirmado por ${meta.quem || "usuário da intranet"}`;
  await d.evento({
    nota_id: meta.notaId ?? null, tipo: meta.origem === "advbox" ? "ENDERECO_DO_ADVBOX" : "ENDERECO_DIGITADO", user_id: meta.userId ?? null,
    mensagem: `${fonte}; ${quem}. Preenchido no Asaas: ${mudancas.map((m) => `${m.campo} ${m.para}`).join(", ")}.`,
    detalhes: { customer: customerId, advbox_id: meta.advboxId ?? null, campos: mudancas, automatico: !!meta.automatico },
  });
  const depois = enderecoDoAsaas(put.data);
  const resta = faltando(depois);
  if (resta.length) return { ok: false, erro: `O Asaas gravou o endereço, mas ainda falta ${resta.join(", ")}. Confira o CEP informado.` };
  return { ok: true, alterou: true, mudancas, endereco: depois };
}

export type ResultadoAuto = { ok: true; completou: boolean; mudancas: Mudanca[] } | { ok: false; motivo: string; detalhe: string };

/**
 * Toda emissão (manual, automática do Asaas e baixa manual): completa o Asaas sozinha, sem conferência,
 * quando o CPF/CNPJ existe no ADVBox e o endereço fecha. Lança erro se o Asaas não responder
 * (quem chama decide: a emissão segue como antes).
 */
export async function completarAutomatico(customerId: string, meta: Omit<MetaEndereco, "origem" | "automatico">, d: DepsEndereco): Promise<ResultadoAuto> {
  const { dec } = await planejar(customerId, d);
  if (!dec) return { ok: true, completou: false, mudancas: [] };
  if (dec.ok === false) return { ok: false, motivo: dec.motivo, detalhe: dec.detalhe };
  const r = await salvarEndereco(customerId, dec.endereco, { ...meta, origem: "advbox", advboxId: dec.cliente.advbox_id, automatico: true, semNumero: dec.semNumero }, d);
  if (r.ok === false) return { ok: false, motivo: `Endereço do cliente incompleto no Asaas. ${r.erro}`, detalhe: r.erro };
  return { ok: true, completou: r.alterou, mudancas: r.mudancas };
}
