// Nota fiscal por baixa manual da intranet (pagamento recebido fora do Asaas).
// A nota é registrada pelo banco (função nfse_agendar_baixa_manual) e emitida NA HORA por aqui, sem espera;
// a conferência agendada só repete o que ficou para trás. Baixa desfeita DEPOIS da emissão nunca cancela a
// nota sozinha: só aparece em "Precisam de atenção". Tudo o que fala com o Asaas ou com o banco é injetado (`Deps`),
// para os testes rodarem com dados simulados — nenhuma chamada real.
import { PAGAMENTO_PAGO, PAGAMENTO_SEM_NOTA, baixasManuaisLigadas, conferirBaixa, traduzirErroNota } from "./nfse-regras.ts";

export const MAX_TENTATIVAS_BAIXA = 5;

export interface NotaNaFila {
  id: string; status: string; lancamento_id: string | null; asaas_payment_id: string | null; asaas_customer_id: string | null;
  customer_name: string | null; valor: number; descricao_servico: string | null; observacoes: string | null;
  municipal_service_code: string | null; municipal_service_id: string | null; municipal_service_name: string | null;
  impostos: Record<string, unknown> | null; baixa_por: string | null; tentativas: number | null;
}
export interface LancamentoFila {
  id: string; tipo: string | null; status: string | null; deleted_at: string | null; valor: number | null; data_pagamento: string | null;
  cliente_nome: string | null; cliente_advbox_id: number | null; advbox_customer_id: number | null;
}
export interface ClienteCadastro { nome: string | null; documento: string | null; email: string | null; telefone: string | null }
export interface RespostaAsaas { ok: boolean; status: number; data: any }
export interface ResultadoEmissao { ok: boolean; nota_id?: string | null; erro?: string | null; duplicada?: boolean; ja_processada?: boolean; status?: string | null }
export interface EntradaEmissao {
  payment: string | null; customer: string | null; customer_name: string | null; valor: number; data_efetiva: string; descricao: string;
  observacoes: string | null; municipal_service_code: string | null; municipal_service_id: string | null; municipal_service_name: string | null;
  impostos: Record<string, unknown>;
}
export interface Deps {
  asaas(path: string, init?: { method?: string; body?: string }): Promise<RespostaAsaas>;
  emitir(input: EntradaEmissao, notaId: string, userId: string | null): Promise<ResultadoEmissao>;
  repo: {
    config(): Promise<{ emissao_automatica?: boolean | null; incluir_baixas_manuais?: boolean | null } | null>;
    lancamento(id: string): Promise<LancamentoFila | null>;
    clienteDoLancamento(advboxId: number): Promise<ClienteCadastro | null>;
    clienteAsaasPorDocumento(documento: string): Promise<string | null>;
    /** Muda a nota SÓ se ela ainda estiver "AGENDADA_BAIXA". Devolve se mudou. */
    mudarSeNaFila(notaId: string, campos: Record<string, unknown>): Promise<boolean>;
    evento(e: { nota_id: string; tipo: string; status_anterior?: string | null; status_novo?: string | null; mensagem?: string | null; detalhes?: unknown; user_id?: string | null }): Promise<void>;
  };
  hoje(): string; // YYYY-MM-DD em Fortaleza
  /** Endereço do cliente no Asaas: completa com o ADVBox quando dá; senão devolve o aviso. Opcional (sem ele, nada muda). */
  endereco?(customer: string, nota: NotaNaFila): Promise<{ ok: true } | { ok: false; motivo: string }>;
}
export type Desfecho = { acao: "emitida" | "removida" | "falhou" | "adiada" | "ignorada"; motivo: string };

const digitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const erroAsaas = (data: any): string =>
  Array.isArray(data?.errors) ? data.errors.map((e: any) => e.description ?? e.code).join("; ") : typeof data === "string" ? data : JSON.stringify(data ?? {});
class SemResposta extends Error {}

/** Cliente do Asaas para a nota avulsa: busca pelo CPF/CNPJ e só cadastra se não existir. */
async function resolverCliente(nota: NotaNaFila, lanc: LancamentoFila | null, d: Deps): Promise<{ ok: true; customer: string } | { ok: false; erro: string }> {
  if (nota.asaas_customer_id) return { ok: true, customer: nota.asaas_customer_id };
  const advboxId = lanc?.cliente_advbox_id ?? lanc?.advbox_customer_id ?? null;
  const cli = advboxId ? await d.repo.clienteDoLancamento(Number(advboxId)) : null;
  const doc = digitos(cli?.documento);
  if (doc.length !== 11 && doc.length !== 14)
    return { ok: false, erro: "O cliente deste lançamento não tem CPF/CNPJ no cadastro. Vincule o cliente (com CPF ou CNPJ) ao lançamento e tente de novo." };
  const local = await d.repo.clienteAsaasPorDocumento(doc);
  if (local) return { ok: true, customer: local };
  const busca = await d.asaas(`/customers?cpfCnpj=${doc}&limit=10`);
  if (!busca.ok) throw new SemResposta(erroAsaas(busca.data));
  const achado = (busca.data?.data ?? []).find((c: any) => !c.deleted && digitos(c.cpfCnpj) === doc);
  if (achado?.id) return { ok: true, customer: achado.id };
  const nome = String(cli?.nome ?? lanc?.cliente_nome ?? nota.customer_name ?? "").trim();
  if (!nome) return { ok: false, erro: "O cliente deste lançamento está sem nome no cadastro." };
  const corpo: Record<string, unknown> = { name: nome, cpfCnpj: doc, notificationDisabled: true, externalReference: `advbox:${advboxId}` };
  if (cli?.email) corpo.email = cli.email;
  if (digitos(cli?.telefone).length >= 10) corpo.mobilePhone = digitos(cli?.telefone);
  const novo = await d.asaas("/customers", { method: "POST", body: JSON.stringify(corpo) });
  if (!novo.ok || !novo.data?.id) return { ok: false, erro: `O Asaas não aceitou cadastrar o cliente: ${traduzirErroNota(erroAsaas(novo.data))}` };
  await d.repo.evento({ nota_id: nota.id, tipo: "CLIENTE_CRIADO_NO_ASAAS", mensagem: nome, user_id: nota.baixa_por });
  return { ok: true, customer: novo.data.id };
}

/**
 * Emite UMA nota de baixa manual. Nunca emite duas vezes a mesma nota.
 * `confiarNoAsaas`: quem chama acabou de receber a cobrança em dinheiro no Asaas; o lançamento da intranet
 * pode ainda não ter virado "pago" (isso chega pelo aviso do Asaas), então só lançamento excluído barra a nota.
 */
export async function processarNota(nota: NotaNaFila, d: Deps, opts: { confiarNoAsaas?: boolean } = {}): Promise<Desfecho> {
  const remover = async (motivo: string): Promise<Desfecho> => {
    if (await d.repo.mudarSeNaFila(nota.id, { status: "REMOVIDA_DA_FILA", erro: motivo, processando_em: null }))
      await d.repo.evento({ nota_id: nota.id, tipo: "BAIXA_DESFEITA", status_anterior: "AGENDADA_BAIXA", status_novo: "REMOVIDA_DA_FILA", mensagem: motivo });
    return { acao: "removida", motivo };
  };
  const falhar = async (motivo: string, extra: Record<string, unknown> = {}): Promise<Desfecho> => {
    if (await d.repo.mudarSeNaFila(nota.id, { status: "FALHA_ENVIO", erro: motivo, processando_em: null, ...extra }))
      await d.repo.evento({ nota_id: nota.id, tipo: "EMISSAO_NAO_CONCLUIDA", status_anterior: "AGENDADA_BAIXA", status_novo: "FALHA_ENVIO", mensagem: motivo });
    return { acao: "falhou", motivo };
  };
  /** Sem resposta do Asaas: a nota continua na fila e é tentada de novo; depois de várias vezes vira "precisa de atenção". */
  const adiar = async (detalhe: string): Promise<Desfecho> => {
    const n = Number(nota.tentativas ?? 0) + 1;
    if (n >= MAX_TENTATIVAS_BAIXA) return falhar(traduzirErroNota(detalhe));
    await d.repo.mudarSeNaFila(nota.id, { tentativas: n, processando_em: null });
    return { acao: "adiada", motivo: traduzirErroNota(detalhe) };
  };

  if (nota.status !== "AGENDADA_BAIXA") return { acao: "ignorada", motivo: "nota fora da fila" };
  if (!baixasManuaisLigadas(await d.repo.config())) return remover("A emissão de nota por baixa manual foi desligada antes do envio.");

  let lanc: LancamentoFila | null = null;
  if (nota.lancamento_id) {
    lanc = await d.repo.lancamento(nota.lancamento_id);
    const c = conferirBaixa(lanc);
    const aindaAberto = !!lanc && !lanc.deleted_at && lanc.tipo === "receita";
    if (!c.ok && !(opts.confiarNoAsaas && aindaAberto)) return remover(c.motivo);
  }

  let customer = nota.asaas_customer_id;
  try {
    if (nota.asaas_payment_id) {
      // Cobrança existe no Asaas: primeiro fica "recebida em dinheiro" lá, depois a nota sai vinculada a ela.
      const p = await d.asaas(`/payments/${encodeURIComponent(nota.asaas_payment_id)}`);
      if (p.status === 404) return falhar("A cobrança deste recebimento não foi encontrada no Asaas.");
      if (!p.ok || !p.data?.id) throw new SemResposta(erroAsaas(p.data));
      const st = p.data.deleted === true ? "DELETED" : String(p.data.status ?? "").toUpperCase();
      if (PAGAMENTO_SEM_NOTA.includes(st)) return remover("A cobrança foi cancelada ou estornada no Asaas; a nota não foi emitida.");
      if (!PAGAMENTO_PAGO.includes(st)) {
        const rec = await d.asaas(`/payments/${encodeURIComponent(nota.asaas_payment_id)}/receiveInCash`, {
          method: "POST", body: JSON.stringify({ paymentDate: lanc?.data_pagamento || d.hoje(), value: Number(nota.valor), notifyCustomer: false }),
        });
        if (!rec.ok) return falhar(`O Asaas não aceitou marcar a cobrança como recebida em dinheiro: ${traduzirErroNota(erroAsaas(rec.data))}`);
        await d.repo.evento({ nota_id: nota.id, tipo: "BAIXA_RECEBIDA_NO_ASAAS", user_id: nota.baixa_por });
      }
      customer = p.data.customer ?? customer;
    } else {
      // Sem cobrança no Asaas: nota avulsa para o cliente (buscado ou cadastrado pelo CPF/CNPJ).
      const r = await resolverCliente(nota, lanc, d);
      if (r.ok === false) return falhar(r.erro);
      customer = r.customer;
    }
  } catch (e) {
    return adiar((e as Error).message);
  }

  // Cliente sem endereço no Asaas: busca no ADVBox. Sem dados seguros, a nota vai para "Precisam de atenção".
  if (customer && d.endereco) {
    let e: { ok: true } | { ok: false; motivo: string } = { ok: true };
    try { e = await d.endereco(customer, nota); }
    catch (err) { console.error("[nfse baixa manual] endereço:", (err as Error).message); } // Asaas sem resposta: segue como antes
    if (e.ok === false) return falhar(e.motivo, { asaas_customer_id: customer });
  }

  let r: ResultadoEmissao;
  try {
    r = await d.emitir({
      payment: nota.asaas_payment_id, customer, customer_name: nota.customer_name, valor: Number(nota.valor), data_efetiva: d.hoje(),
      descricao: String(nota.descricao_servico ?? ""), observacoes: nota.observacoes, municipal_service_code: nota.municipal_service_code,
      municipal_service_id: nota.municipal_service_id, municipal_service_name: nota.municipal_service_name, impostos: nota.impostos ?? {},
    }, nota.id, nota.baixa_por);
  } catch (e) {
    return adiar((e as Error).message);
  }
  if (r.ja_processada) return { acao: "ignorada", motivo: String(r.erro ?? "") };
  // O Asaas (ou a intranet) já tinha nota para a cobrança: a agendada sai da fila, nunca vira segunda nota.
  if (r.duplicada || (r.nota_id && r.nota_id !== nota.id)) return remover(r.erro || "Já existe nota fiscal para esta cobrança.");
  if (!r.ok) return { acao: "falhou", motivo: traduzirErroNota(r.erro) };
  return { acao: "emitida", motivo: "ok" };
}

/** Roda a fila: recebe as notas já reservadas (prazo vencido) e processa uma de cada vez. */
export async function processarFila(notas: NotaNaFila[], d: Deps): Promise<Record<Desfecho["acao"], number>> {
  const total = { emitida: 0, removida: 0, falhou: 0, adiada: 0, ignorada: 0 };
  for (const n of notas) {
    try { total[(await processarNota(n, d)).acao]++; }
    catch (e) { console.error("[nfse baixa manual]", n.id, (e as Error).message); total.adiada++; await d.repo.mudarSeNaFila(n.id, { processando_em: null }).catch(() => false); }
  }
  return total;
}
