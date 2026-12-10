#!/usr/bin/env node
// scd-fin — CLI do Financeiro do ScD Connect (para usar no terminal ou pelo Claude Code).
// Requer Node 18+. Sem dependências.
//
// Configuração (uma vez):
//   export SCD_API_URL="https://<projeto>.supabase.co/functions/v1/fin-api"
//   export SCD_API_KEY="scdfin_..."      # crie em Financeiro → Integração com Claude
//
// Ajuda: node scd-fin.mjs ajuda

import { randomUUID } from "node:crypto";

const AJUDA = `scd-fin — Financeiro do ScD Connect pelo terminal

CONSULTAS
  eu                                   quem sou eu e meu papel no Financeiro
  resumo [--inicio AAAA-MM-DD] [--fim AAAA-MM-DD]
                                       recebido, despesas pagas, a receber e vencidos (padrão: mês atual)
  transacoes [--tipo receita|despesa] [--status pendente|recebido|pago|atrasado|cancelado]
             [--inicio ...] [--fim ...] [--busca texto] [--limite 50]
  cobrancas [--situacao abertas|vencidas|pagas|todas] [--busca nome]
  inadimplencia [--limite 50]          clientes com receitas vencidas
  clientes <nome ou CPF>

LANÇAMENTOS (papel operator ou manager)
  lancar receita|despesa --descricao "..." --valor 1500,00 [--vencimento AAAA-MM-DD]
         [--pago] [--data-pagamento AAAA-MM-DD] [--categoria "..."] [--cliente "..."]
  baixar <id-do-lancamento> [--data AAAA-MM-DD]   (só lançamentos sem cobrança Asaas)

ASAAS (vira PEDIDO; só executa depois da aprovação do administrador na intranet)
  pedir-boleto <id-do-lancamento> [--pix]
  pedir-alteracao <pay_...> [--valor ...] [--vencimento ...] [--descricao ...]
  pedir-cancelamento <pay_...> --motivo "..."      (papel manager)
  pedido <id-do-pedido>                             situação do pedido
  Para repetir um pedido sem duplicar, use --chave <uuid> (a mesma mostrada na 1ª vez).

DESPESA PESSOAL (privada, só sua)
  pessoal [--mes AAAA-MM]
  pessoal-lancar --descricao "..." --valor 89,90 [--data AAAA-MM-DD] [--categoria "..."] [--a-pagar]
  pessoal-excluir <id>

OUTROS
  acao <nome> --dados '{"campo": "valor"}'   chama qualquer ação da API diretamente
  --json                                     saída em JSON (para scripts e para o Claude)
`;

function lerArgs(argv) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const prox = argv[i + 1];
      if (prox === undefined || prox.startsWith("--")) opt[k] = true;
      else { opt[k] = prox; i++; }
    } else pos.push(a);
  }
  return { pos, opt };
}

async function chamar(acao, dados = {}) {
  const url = process.env.SCD_API_URL;
  const chave = process.env.SCD_API_KEY;
  if (!url || !chave) {
    console.error("Configure SCD_API_URL e SCD_API_KEY (veja Financeiro → Integração com Claude na intranet).");
    process.exit(2);
  }
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}` },
      body: JSON.stringify({ acao, ...dados }),
    });
  } catch (e) {
    console.error(`Sem conexão com a API: ${e.message}`);
    process.exit(3);
  }
  const corpo = await res.json().catch(() => ({ erro: `Resposta inválida (HTTP ${res.status})` }));
  if (!res.ok || corpo.erro) {
    console.error(`Erro: ${corpo.erro ?? `HTTP ${res.status}`}`);
    process.exit(1);
  }
  return corpo;
}

const brl = (v) => Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBr = (d) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10).split("-").reverse().join("/") : "—");

function tabela(linhas, colunas) {
  if (!linhas.length) return console.log("(nenhum registro)");
  const larg = colunas.map(([t, f]) => Math.min(40, Math.max(t.length, ...linhas.map((l) => String(f(l) ?? "").length))));
  const linha = (vals) => vals.map((v, i) => String(v ?? "").slice(0, larg[i]).padEnd(larg[i])).join("  ");
  console.log(linha(colunas.map(([t]) => t)));
  console.log(larg.map((n) => "-".repeat(n)).join("  "));
  for (const l of linhas) console.log(linha(colunas.map(([, f]) => f(l))));
}

async function main() {
  const { pos, opt } = lerArgs(process.argv.slice(2));
  const [cmd, ...resto] = pos;
  const emJson = opt.json === true;
  const saida = (obj, bonito) => (emJson || !bonito ? console.log(JSON.stringify(obj, null, 2)) : bonito(obj));

  switch (cmd) {
    case undefined: case "ajuda": case "help": case "-h": return console.log(AJUDA);

    case "eu":
      return saida(await chamar("eu"), (r) => console.log(`${r.usuario ?? "—"} · papel: ${r.papel_financeiro}${r.pode_lancar ? " (pode lançar)" : " (só consulta)"}`));

    case "resumo":
      return saida(await chamar("resumo", { inicio: opt.inicio, fim: opt.fim }), (r) => {
        console.log(`Período ${dataBr(r.inicio)} a ${dataBr(r.fim)}`);
        console.log(`  Recebido ............ ${brl(r.recebido)}`);
        console.log(`  Despesas pagas ...... ${brl(r.despesas_pagas)}`);
        console.log(`  Resultado ........... ${brl(r.resultado)}`);
        console.log(`  A receber ........... ${brl(r.a_receber)}`);
        console.log(`  Vencido no período .. ${brl(r.vencido_no_periodo)}`);
        console.log(`  Repasses a clientes . ${brl(r.repasses_a_clientes)} (fora das despesas)`);
      });

    case "transacoes":
      return saida(await chamar("transacoes", { tipo: opt.tipo, status: opt.status, inicio: opt.inicio, fim: opt.fim, busca: opt.busca, limite: opt.limite, offset: opt.offset }), (r) => {
        tabela(r.linhas, [["Venc.", (l) => dataBr(l.data_vencimento)], ["Tipo", (l) => l.tipo], ["Valor", (l) => brl(l.valor)], ["Status", (l) => l.status], ["Cliente", (l) => l.cliente_nome], ["Descrição", (l) => l.descricao], ["ID", (l) => l.id]]);
        console.log(`\n${r.linhas.length} de ${r.total}`);
      });

    case "cobrancas":
      return saida(await chamar("cobrancas", { situacao: opt.situacao, busca: opt.busca, limite: opt.limite, offset: opt.offset }), (r) => {
        tabela(r.cobrancas, [["Venc.", (c) => dataBr(c.due_date)], ["Cliente", (c) => c.customer_name], ["Valor", (c) => brl(c.value)], ["Status", (c) => c.status], ["Pago em", (c) => dataBr(c.payment_date)], ["ID", (c) => c.asaas_id]]);
        console.log(`\n${r.cobrancas.length} de ${r.total} (${r.situacao})`);
      });

    case "inadimplencia":
      return saida(await chamar("inadimplencia", { limite: opt.limite }), (r) => {
        tabela(r.clientes, [["Cliente", (g) => g.cliente], ["Total", (g) => brl(g.total)], ["Títulos", (g) => g.titulos], ["Mais antigo", (g) => dataBr(g.mais_antigo)]]);
        console.log(`\nTotal vencido: ${brl(r.total)}`);
      });

    case "clientes":
      return saida(await chamar("clientes", { busca: resto.join(" ") }), (r) =>
        tabela(r.clientes, [["ADVBox", (c) => c.advbox_id], ["Nome", (c) => c.name], ["CPF/CNPJ", (c) => c.cpf || c.cnpj], ["Telefone", (c) => c.phone]]));

    case "lancar": {
      const tipo = resto[0];
      const r = await chamar("lancamento.criar", {
        tipo, descricao: opt.descricao, valor: opt.valor, vencimento: opt.vencimento, pago: opt.pago === true,
        data_pagamento: opt["data-pagamento"], categoria: opt.categoria, cliente_nome: opt.cliente, observacoes: opt.observacoes,
      });
      return saida(r, (x) => console.log(`Criado: ${x.criado.tipo} ${brl(x.criado.valor)} · ${x.criado.status} · id ${x.criado.id}\n${x.aviso}`));
    }

    case "baixar":
      return saida(await chamar("lancamento.baixar", { id: resto[0], data_pagamento: opt.data }), (r) => console.log(`Baixado: ${r.id} · ${r.status} em ${dataBr(r.data_pagamento)}`));

    case "pedir-boleto":
    case "pedir-alteracao":
    case "pedir-cancelamento": {
      const chave = typeof opt.chave === "string" ? opt.chave : randomUUID();
      const dados = cmd === "pedir-boleto"
        ? { operacao: "create_charge", lancamento_id: resto[0], forma: opt.pix ? "PIX" : "BOLETO" }
        : cmd === "pedir-alteracao"
          ? { operacao: "update_charge", asaas_id: resto[0], valor: opt.valor, vencimento: opt.vencimento, descricao: opt.descricao }
          : { operacao: "cancel_charge", asaas_id: resto[0], motivo: opt.motivo };
      const r = await chamar("operacao.solicitar", { ...dados, chave_pedido: chave });
      return saida({ ...r, chave_pedido: chave }, (x) => console.log(`Pedido ${x.pedido?.id} · ${x.pedido?.status}\n${x.mensagem}\n(para repetir sem duplicar: --chave ${chave})`));
    }

    case "pedido":
      return saida(await chamar("operacao.status", { id: resto[0] }));

    case "pessoal":
      return saida(await chamar("despesa_pessoal.listar", { mes: opt.mes }), (r) => {
        tabela(r.despesas, [["Data", (d) => dataBr(d.data)], ["Descrição", (d) => d.descricao], ["Categoria", (d) => d.categoria], ["Valor", (d) => brl(d.valor)], ["Pago", (d) => (d.pago ? "sim" : "não")], ["ID", (d) => d.id]]);
        console.log(`\nTotal de ${r.mes}: ${brl(r.total)}`);
      });

    case "pessoal-lancar":
      return saida(await chamar("despesa_pessoal.criar", {
        descricao: opt.descricao, valor: opt.valor, data: opt.data, categoria: opt.categoria, forma_pagamento: opt.forma, pago: opt["a-pagar"] !== true,
      }), (r) => console.log(`Despesa pessoal lançada: ${r.criada.descricao} ${brl(r.criada.valor)} · id ${r.criada.id}`));

    case "pessoal-excluir":
      return saida(await chamar("despesa_pessoal.excluir", { id: resto[0] }), (r) => console.log(`Excluída: ${r.excluida}`));

    case "acao": {
      let dados = {};
      if (typeof opt.dados === "string") {
        try { dados = JSON.parse(opt.dados); } catch { console.error("--dados precisa ser JSON válido"); process.exit(2); }
      }
      return saida(await chamar(resto[0], dados));
    }

    default:
      console.error(`Comando desconhecido: ${cmd}\n`);
      console.log(AJUDA);
      process.exit(2);
  }
}

main();
