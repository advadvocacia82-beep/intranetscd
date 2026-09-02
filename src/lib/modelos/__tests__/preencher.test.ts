import { describe, expect, it } from "vitest";
import { preencher } from "@/lib/modelos/preencher";
import type { CatalogoVariaveis } from "@/lib/modelos/catalogo";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import type { ContextoPreenchimento, Formato, Variavel } from "@/lib/modelos/types";

function variavel(
  rotulo: string,
  chave: string,
  formato: Formato,
  extra: Partial<Variavel> = {}
): Variavel {
  return {
    id: chave,
    grupo: "cliente",
    chave,
    rotulo,
    rotulo_norm: normalizarRotulo(rotulo),
    formato,
    automatica: false,
    origem_tabela: null,
    origem_coluna: null,
    origem_expressao: null,
    negrito: false,
    caixa: "nenhuma",
    prefixo: null,
    sufixo: null,
    fallback: null,
    obrigatoria: false,
    papel: null,
    ...extra,
  };
}

function catalogo(...vs: Variavel[]): CatalogoVariaveis {
  const mapa: CatalogoVariaveis = new Map();
  for (const v of vs) {
    mapa.set(v.rotulo_norm, v);
    mapa.set(normalizarRotulo(v.chave), v);
  }
  return mapa;
}

const contexto = (manuais: Record<string, string>): ContextoPreenchimento => ({
  registros: {},
  manuais,
});

describe("preencher", () => {
  // Formato `bloco` (o valor vem com <br>): antes, o negrito era descartado.
  const qualificacao = variavel("Nome e qualificação do cliente", "cli_nome_qualificacao", "bloco");
  const nome = variavel("Nome completo do cliente", "cli_nome_completo", "texto");
  const mae = variavel("Nome da mãe do cliente", "cli_nome_mae", "texto");

  it("aplica negrito em valor de formato bloco com quebras de linha", () => {
    const { html } = preencher(
      "<p>OUTORGANTE: [[Nome e qualificação do cliente]]</p>",
      contexto({ "Nome e qualificação do cliente": "MARIA DA SILVA\nbrasileira, solteira" }),
      catalogo(qualificacao)
    );
    expect(html).toContain("<strong>");
    expect(html).toContain("<br>");
  });

  it("mantém negrito em valor com mais de 120 caracteres", () => {
    const longo = "A".repeat(150);
    const { html } = preencher(
      "<p>[[Nome completo do cliente]]</p>",
      contexto({ "Nome completo do cliente": longo }),
      catalogo(nome)
    );
    expect(html).toContain(`<strong>${longo}</strong>`);
  });

  it("não duplica negrito quando o modelo já está em strong", () => {
    const { html } = preencher(
      "<p><strong>[[Nome completo do cliente]]</strong></p>",
      contexto({ "Nome completo do cliente": "JOSÉ SOUZA" }),
      catalogo(nome)
    );
    expect(html.match(/<strong>/g) ?? []).toHaveLength(1);
  });

  it("preserva o parágrafo e o alinhamento do modelo", () => {
    const { html } = preencher(
      '<p style="text-align: justify">Nome: [[Nome da mãe do cliente]] fim.</p>',
      contexto({ "Nome da mãe do cliente": "ANA" }),
      catalogo(mae)
    );
    expect(html).toContain('style="text-align: justify"');
    expect(html).toContain("fim.");
  });

  it("marca variável sem valor e registra pendência", () => {
    const { html, pendentes } = preencher(
      "<p>[[Nome completo do cliente]]</p>",
      contexto({}),
      catalogo(nome)
    );
    expect(html).toContain('class="var-vazia"');
    expect(pendentes).toHaveLength(1);
  });
});
