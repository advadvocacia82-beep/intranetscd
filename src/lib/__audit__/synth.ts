/**
 * Gerador SINTÉTICO e DETERMINÍSTICO (PRNG com semente) de dados financeiros para auditoria de performance.
 * Não toca em dados reais. Mesma semente + mesmo N => mesmas linhas, sempre.
 *
 * Mix (por N total de linhas): 60% lançamentos internos (fin_view_unificada) e 40% cobranças Asaas.
 *  internos: 43% manuais (receita), 12% despesas manuais (1/3 reembolsáveis), 25% espelhos de cobrança Asaas
 *            (asaas_charge_id), 20% ADVBox (advbox_transaction_id, 8% delas duplicam cobranças Asaas sem vínculo)
 *  asaas:    ~62% sem lançamento vinculado, 4% substituídas (replaced_by_charge_id), restante espelhada por interno
 */
import type { Contrato, Vinculo } from "@/lib/faturamentoContratos";

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NOMES = ["José", "Maria", "João", "Ana", "Antônio", "Francisca", "Carlos", "Luíza", "Paulo", "Conceição", "Raimundo", "Sebastião", "Adriana", "Fábio", "Aparecida", "Gonçalo", "Iracema", "Valdemar", "Cláudia", "Mônica"];
const SOBRENOMES = ["da Silva", "Souza", "Oliveira", "Santos", "Lima", "Pereira", "Ferreira", "Costa", "Rodrigues", "Almeida", "Nascimento", "Araújo", "Ribeiro", "Carvalho", "Gomes", "Martins", "Barbosa", "Moreira", "Cavalcante", "Albuquerque"];
const DESCR = ["Honorários", "Parcela {a} de {b}", "Mensalidade", "Entrada", "Acordo judicial", "Honorários de êxito", "Custas processuais", "Aposentadoria - parcela {a}/{b}", "Cobrança Asaas"];
const CATS_REC = ["Honorários", "Honorários", "Honorários", "Mensalidade", "Entrada", "Acordo", "RPV", "Precatório", "Reembolso de custas", null];
const CATS_DESP = ["Salários", "Impostos", "Internet", "Combustível", "Material", "Aluguel", "Reembolso de custas", "Outros"];
const ASAAS_STATUS = ["PENDING", "PENDING", "RECEIVED", "RECEIVED", "RECEIVED", "OVERDUE", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_REQUESTED", "DELETED", "REFUNDED"];

export interface Synth {
  n: number;
  internals: any[];
  asaas: any[];
  asaasMap: Map<string, string>;
  asaasChargeMap: Map<string, string>;
  advboxMap: Map<number, string>;
  centrosMap: Record<string, string>;
  contratos: Contrato[];
  vinculos: Vinculo[];
}

export function gerarSintetico(n: number, seed = 20261126): Synth {
  const rnd = mulberry32(seed + n);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];
  const pad = (x: number) => String(x).padStart(2, "0");
  // datas entre 2024-01-01 e 2026-12-28 (≈ 1092 dias)
  const dia = (): string => {
    const off = int(0, 1091);
    const d = new Date(Date.UTC(2024, 0, 1 + off));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  };
  const somaDias = (iso: string, k: number) => {
    const d = new Date(Date.parse(iso + "T12:00:00Z") + k * 86400000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  };
  const HOJE = "2026-11-26";

  // pool de clientes (≈ 1 cliente a cada 20 linhas) com variação de caixa/acentos
  const nPool = Math.max(400, Math.floor(n / 20));
  const pool: string[] = [];
  for (let i = 0; i < nPool; i++) {
    const nm = `${pick(NOMES)} ${pick(SOBRENOMES)} ${pick(SOBRENOMES).split(" ").pop()}${i % 7 === 0 ? " " + i : ""}`;
    pool.push(i % 3 === 0 ? nm.toUpperCase() : nm);
  }
  // distribuição "cauda longa": poucos clientes concentram muitas linhas
  const cliente = () => pool[Math.floor(Math.pow(rnd(), 2) * nPool)];
  const descr = () => pick(DESCR).replace("{a}", String(int(1, 12))).replace("{b}", String(int(6, 24)));
  const valor = () => Math.round((rnd() < 0.7 ? int(150, 1500) : int(1500, 40000)) * 100 + int(0, 99)) / 100;

  const nI = Math.floor(n * 0.6);
  const nA = n - nI;
  const asaasMap = new Map<string, string>();
  const asaasChargeMap = new Map<string, string>();
  const advboxMap = new Map<number, string>();
  const centrosMap: Record<string, string> = {};
  for (let i = 0; i < 40; i++) centrosMap[`cc_${i}`] = pool[i];

  // cobranças Asaas
  const asaas: any[] = [];
  for (let i = 0; i < nA; i++) {
    const status = pick(ASAAS_STATUS);
    const due = dia();
    const pago = status === "RECEIVED" || status === "CONFIRMED" || status === "RECEIVED_IN_CASH";
    const nome = cliente();
    const cusId = `cus_${int(1, nPool)}`;
    asaasMap.set(cusId, nome);
    const row: any = {
      id: `ac_${i}`, asaas_id: `pay_${i}`, status, value: valor(), due_date: due,
      payment_date: pago ? somaDias(due, int(-3, 20)) : null,
      customer_name: rnd() < 0.9 ? nome : null, asaas_customer_id: cusId,
      description: descr(), created_at: somaDias(due, -int(5, 40)) + "T10:00:00Z",
      replaced_by_charge_id: rnd() < 0.04 ? `pay_${int(0, nA - 1)}` : null,
      invoice_url: `https://x/inv/${i}`, bank_slip_url: `https://x/bol/${i}`,
      raw_payload: { customerEmail: `c${i}@mail.com`, paymentDate: null, invoiceUrl: `https://x/inv/${i}` },
    };
    if (row.customer_name == null) asaasChargeMap.set(row.asaas_id, nome);
    asaas.push(row);
  }

  // lançamentos internos
  const internals: any[] = [];
  let linkCursor = 0;
  for (let i = 0; i < nI; i++) {
    const r = rnd();
    const base: any = {
      id: `l_${i}`, tipo: "receita", valor: valor(), status: pick(["pendente", "pendente", "pago", "recebido", "recebido", "atrasado", "cancelado", "Recebido"]),
      data_vencimento: dia(), data_pagamento: null, cliente_nome: cliente(), descricao: descr(),
      categoria: pick(CATS_REC), origem: "manual", fonte: "lancamento", centro_custo_id: null,
      asaas_charge_id: null, advbox_transaction_id: null, reembolsavel: null, reembolsado_em: null,
      subtipo_despesa: null, subtipo_receita: null, asaas_customer_id: null, cliente_advbox_id: null,
      created_at: null, deleted_at: null,
    };
    base.created_at = somaDias(base.data_vencimento, -int(5, 40)) + "T09:00:00Z";
    if (base.status === "pago" || base.status === "recebido") base.data_pagamento = rnd() < 0.9 ? somaDias(base.data_vencimento, int(-3, 20)) : null;
    if (r < 0.43) {
      // manual receita
    } else if (r < 0.55) {
      base.tipo = "despesa"; base.status = pick(["pago", "pago", "pendente", "atrasado"]);
      base.categoria = pick(CATS_DESP); base.cliente_nome = null; base.centro_custo_id = rnd() < 0.3 ? `cc_${int(0, 39)}` : null;
      base.reembolsavel = rnd() < 0.33 ? true : null;
      base.data_pagamento = base.status === "pago" ? somaDias(base.data_vencimento, int(-3, 5)) : null;
    } else if (r < 0.8) {
      // espelho de cobrança Asaas
      const a = asaas[Math.min(linkCursor++, asaas.length - 1)];
      base.asaas_charge_id = a.asaas_id; base.origem = "asaas"; base.fonte = "cobranca_pagamento";
      base.valor = a.value; base.data_vencimento = a.due_date; base.descricao = a.description;
      base.cliente_nome = rnd() < 0.8 ? (a.customer_name ?? asaasChargeMap.get(a.asaas_id) ?? null) : null;
      base.asaas_customer_id = a.asaas_customer_id; base.categoria = null;
    } else {
      // ADVBox
      base.advbox_transaction_id = 1000000 + i; base.origem = "advbox";
      if (rnd() < 0.08 && asaas.length > linkCursor) {
        // duplicata cruzada: mesma identidade de uma cobrança Asaas sem vínculo
        const a = asaas[int(linkCursor, asaas.length - 1)];
        base.valor = a.value; base.data_vencimento = a.due_date; base.descricao = a.description;
        base.cliente_nome = a.customer_name ?? asaasChargeMap.get(a.asaas_id) ?? base.cliente_nome;
      }
      if (rnd() < 0.3) { base.cliente_nome = null; base.cliente_advbox_id = int(1, 3000); advboxMap.set(base.cliente_advbox_id, cliente()); }
    }
    internals.push(base);
  }

  // contratos: ~1 a cada 30 linhas; clientes do pool (mesmo nome normalizado => atribuição automática)
  const contratos: Contrato[] = [];
  const nC = Math.max(50, Math.floor(n / 30));
  for (let i = 0; i < nC; i++) {
    const dc = dia();
    contratos.push({
      id: `c_${String(i).padStart(6, "0")}`, cliente_nome: cliente(), cliente_advbox_id: null, descricao: null,
      valor_total: rnd() < 0.2 ? null : int(1, 60) * 1000, data_contrato: dc,
      status: rnd() < 0.8 ? "ativo" : pick(["encerrado", "cancelado"] as const), observacoes: null, deleted_at: rnd() < 0.03 ? dc : null,
      tipo_honorario: pick(["fixo", "fixo", "percentual", "misto"] as const), percentual: null, base_percentual: null,
    });
  }
  const vinculos: Vinculo[] = [];
  for (const l of internals) {
    if (l.tipo !== "receita" || rnd() > 0.05) continue;
    vinculos.push(rnd() < 0.2 ? { contrato_id: null, lancamento_id: l.id, modo: "excluido" } : { contrato_id: pick(contratos).id, lancamento_id: l.id, modo: "manual" });
  }
  return { n, internals, asaas, asaasMap, asaasChargeMap, advboxMap, centrosMap, contratos, vinculos };
}

export const HOJE_SINTETICO = "2026-11-26";
