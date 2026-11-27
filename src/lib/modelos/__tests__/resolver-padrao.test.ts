import { describe, expect, it } from "vitest";
import { resolverDetalhado, TABELA_CLIENTE, TABELA_PROCESSO, TABELA_USUARIO } from "../resolver";
import type { ContextoPreenchimento, Variavel } from "../types";

const v = (chave: string, extra: Partial<Variavel> = {}) =>
  ({ id: chave, grupo: "x", chave, rotulo: chave, rotulo_norm: chave, formato: "texto", automatica: true,
     origem_tabela: null, origem_coluna: null, origem_expressao: null, negrito: false, caixa: "original",
     prefixo: null, sufixo: null, fallback: null, ...extra }) as unknown as Variavel;

const ctx: ContextoPreenchimento = {
  registros: {
    [TABELA_CLIENTE]: { name: "João da Silva", cpf: "12345678909", email: "j@x.com" },
    [TABELA_PROCESSO]: { number: "0001234-56.2024.8.10.0001" },
    [TABELA_USUARIO]: { full_name: "Dra. Ana" },
  },
  manuais: {},
};

describe("variáveis automáticas sem origem no catálogo", () => {
  it("usam a origem padrão (antes ficavam sempre pendentes)", () => {
    expect(resolverDetalhado(v("cli_nome_completo"), ctx)).toMatchObject({ valor: "João da Silva", mapeada: true });
    expect(resolverDetalhado(v("prc_numero_cnj"), ctx)).toMatchObject({ valor: "0001234-56.2024.8.10.0001", mapeada: true });
    expect(resolverDetalhado(v("usr_nome"), ctx)).toMatchObject({ valor: "Dra. Ana", mapeada: true });
    expect(resolverDetalhado(v("cli_email"), ctx).valor).toBe("j@x.com");
  });
  it("mapeamento do banco sempre vence a origem padrão", () => {
    const r = resolverDetalhado(v("cli_nome_completo", { origem_tabela: TABELA_CLIENTE, origem_coluna: "email" }), ctx);
    expect(r.valor).toBe("j@x.com");
  });
  it("sem dado: vazio mas mapeada (não vira 'sem mapeamento')", () => {
    expect(resolverDetalhado(v("cli_nome_completo"), { registros: {}, manuais: {} })).toMatchObject({ valor: "", mapeada: true });
  });
  it("chave desconhecida continua sem mapeamento", () => {
    expect(resolverDetalhado(v("xyz_qualquer"), ctx).mapeada).toBe(false);
  });
});
