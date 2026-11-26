import { describe, expect, it } from "vitest";
import { agruparPorCliente, pertenceFaixa, resumoFaixas, toneAtraso } from "./inadimplenciaView";

const r = (o: any) => ({ id: "i", cliente_nome: "ANA", cpf: null, phone: null, email: null, valor: 100, diasAtraso: 10, data_vencimento: "2026-10-01", ...o });

describe("faixas de atraso", () => {
  it("limites das faixas", () => {
    expect(pertenceFaixa(30, "0-30")).toBe(true);
    expect(pertenceFaixa(31, "0-30")).toBe(false);
    expect(pertenceFaixa(31, "31-60")).toBe(true);
    expect(pertenceFaixa(90, "61-90")).toBe(true);
    expect(pertenceFaixa(91, "90+")).toBe(true);
    expect(pertenceFaixa(500, "todas")).toBe(true);
  });
  it("totais por faixa somam o total geral", () => {
    const rows = [r({ valor: 100, diasAtraso: 5 }), r({ valor: 200, diasAtraso: 45 }), r({ valor: 300, diasAtraso: 400 })];
    const f = resumoFaixas(rows);
    expect(f.find((x) => x.k === "todas")).toMatchObject({ qtd: 3, total: 600 });
    expect(f.filter((x) => x.k !== "todas").reduce((s, x) => s + x.total, 0)).toBe(600);
  });
  it("cor do selo", () => {
    expect([toneAtraso(10), toneAtraso(45), toneAtraso(120)]).toEqual(["amber", "orange", "red"]);
  });
});

describe("agrupar por cliente", () => {
  it("mesmo CPF vira um cliente, mesmo com nome escrito diferente", () => {
    const g = agruparPorCliente([
      r({ id: "1", cliente_nome: "Walace da Silva Moura", cpf: "057.130.833-30", valor: 300, diasAtraso: 200 }),
      r({ id: "2", cliente_nome: "WALACE DA SILVA MOURA", cpf: "05713083330", valor: 200, diasAtraso: 100 }),
    ]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ total: 500, maxAtraso: 200 });
    expect(g[0].titulos).toHaveLength(2);
  });
  it("sem CPF agrupa pelo nome sem acento; clientes diferentes ficam separados", () => {
    const g = agruparPorCliente([
      r({ id: "1", cliente_nome: "José Álvaro" }), r({ id: "2", cliente_nome: "JOSE ALVARO" }), r({ id: "3", cliente_nome: "Maria" }),
    ]);
    expect(g).toHaveLength(2);
  });
  it("título sem identificação não se junta a outro", () => {
    const g = agruparPorCliente([r({ id: "1", cliente_nome: null }), r({ id: "2", cliente_nome: null })]);
    expect(g).toHaveLength(2);
  });
  it("ordena por maior valor, maior atraso ou vencimento mais antigo", () => {
    const rows = [
      r({ id: "1", cliente_nome: "A", valor: 100, diasAtraso: 300, data_vencimento: "2026-01-01" }),
      r({ id: "2", cliente_nome: "B", valor: 900, diasAtraso: 10, data_vencimento: "2026-11-10" }),
    ];
    expect(agruparPorCliente(rows, "valor_desc")[0].nome).toBe("B");
    expect(agruparPorCliente(rows, "atraso_desc")[0].nome).toBe("A");
    expect(agruparPorCliente(rows, "venc_asc")[0].nome).toBe("A");
  });
});
