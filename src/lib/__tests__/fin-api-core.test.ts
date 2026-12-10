import { describe, expect, it } from "vitest";
import {
  ACOES, buscaSegura, ehData, ehFormatoChave, gerarChave, hashChave, lerValor, limite, podeExecutar, resumir, validarNovoLancamento,
} from "../../../supabase/functions/_shared/fin-api-core";

describe("chaves de API", () => {
  it("gera chave no formato certo, diferente a cada vez", () => {
    const a = gerarChave(), b = gerarChave();
    expect(ehFormatoChave(a.chave)).toBe(true);
    expect(a.chave).not.toBe(b.chave);
    expect(a.chave.startsWith(a.prefixo)).toBe(true);
    expect(a.prefixo.length).toBe(13);
  });
  it("hash é SHA-256 hex estável e não contém a chave", async () => {
    const h = await hashChave("scdfin_" + "a".repeat(40));
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashChave("scdfin_" + "a".repeat(40))).toBe(h);
  });
  it("rejeita formatos inválidos", () => {
    expect(ehFormatoChave("scdfin_curta")).toBe(false);
    expect(ehFormatoChave("Bearer xyz")).toBe(false);
  });
});

describe("permissões", () => {
  it("leitura para qualquer papel financeiro, escrita só operator/manager, none nada", () => {
    expect(podeExecutar("viewer", "leitura")).toBe(true);
    expect(podeExecutar("viewer", "escrita")).toBe(false);
    expect(podeExecutar("operator", "escrita")).toBe(true);
    expect(podeExecutar("manager", "escrita")).toBe(true);
    expect(podeExecutar("none", "leitura")).toBe(false);
    expect(podeExecutar("none", "pessoal")).toBe(false);
  });
  it("criar chave só pela tela (sessão)", () => {
    expect(ACOES["chave.criar"].nivel).toBe("sessao");
    expect(ACOES["operacao.solicitar"].nivel).toBe("escrita");
  });
});

describe("validação", () => {
  const hoje = "2026-12-10";
  it("datas reais", () => {
    expect(ehData("2026-02-29")).toBe(false);
    expect(ehData("2028-02-29")).toBe(true);
    expect(ehData("10/12/2026")).toBe(false);
  });
  it("valor pt-BR e limites", () => {
    expect(lerValor("1.234,56")).toBe(1234.56);
    expect(lerValor(-5)).toBeNull();
    expect(limite(999)).toBe(200);
    expect(limite(undefined)).toBe(50);
  });
  it("busca sem caracteres que quebram o filtro", () => {
    expect(buscaSegura("Silva, João (x)")).toBe("Silva João x");
    expect(buscaSegura("  ")).toBeNull();
  });
  it("novo lançamento: pendente por padrão; pago com data; recusa data futura", () => {
    const a = validarNovoLancamento({ tipo: "despesa", descricao: "Aluguel", valor: "2.500,00" }, hoje);
    expect(a).toMatchObject({ ok: true, dados: { status: "pendente", valor: 2500, data_vencimento: hoje, origem: "manual" } });
    const b = validarNovoLancamento({ tipo: "receita", descricao: "Honorários", valor: 1000, pago: true }, hoje);
    expect(b).toMatchObject({ ok: true, dados: { status: "recebido", data_pagamento: hoje } });
    expect(validarNovoLancamento({ tipo: "receita", descricao: "x", valor: 1, pago: true, data_pagamento: "2026-12-11" }, hoje).ok).toBe(false);
    expect(validarNovoLancamento({ tipo: "outro", descricao: "x", valor: 1 }, hoje).ok).toBe(false);
    expect(validarNovoLancamento({ tipo: "despesa", descricao: "", valor: 1 }, hoje).ok).toBe(false);
  });
});

describe("resumo do período", () => {
  it("recebido pela data de pagamento, repasse fora das despesas, vencido x a receber", () => {
    const r = resumir([
      { tipo: "receita", valor: 1000, status: "recebido", data_vencimento: "2026-11-20", data_pagamento: "2026-12-02" },
      { tipo: "receita", valor: 300, status: "pendente", data_vencimento: "2026-12-05", data_pagamento: null },
      { tipo: "receita", valor: 200, status: "pendente", data_vencimento: "2026-12-20", data_pagamento: null },
      { tipo: "despesa", valor: 400, status: "pago", data_vencimento: "2026-12-03", data_pagamento: "2026-12-03" },
      { tipo: "despesa", valor: 150, status: "pago", data_vencimento: "2026-12-03", data_pagamento: "2026-12-03", categoria: "Repasse ao cliente" },
      { tipo: "receita", valor: 999, status: "cancelado", data_vencimento: "2026-12-04", data_pagamento: null },
    ], "2026-12-01", "2026-12-31", "2026-12-10");
    expect(r).toMatchObject({ recebido: 1000, despesas_pagas: 400, repasses_a_clientes: 150, resultado: 600, vencido_no_periodo: 300, a_receber: 200 });
  });
});
