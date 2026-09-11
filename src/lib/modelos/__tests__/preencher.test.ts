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
  // Formato `bloco` (o valor vem com <br>) marcado em negrito no catálogo.
  const qualificacao = variavel(
    "Nome e qualificação do cliente",
    "cli_nome_qualificacao",
    "bloco",
    { negrito: true }
  );
  const nome = variavel("Nome completo do cliente", "cli_nome_completo", "texto", {
    negrito: true,
  });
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

  /* --------------------------------------------- catálogo de formatação (Fase 2) */

  it("não coloca em negrito variável que o catálogo não marcou", () => {
    const valor = variavel("Valor da causa", "prc_valor_causa", "moeda");
    const { html } = preencher(
      "<p>Valor: [[Valor da causa]]</p>",
      contexto({ "Valor da causa": "1000" }),
      catalogo(valor),
      { formatacaoV2: true }
    );
    expect(html).not.toContain("<strong>");
  });

  it("override da ocorrência vence o catálogo nos dois sentidos", () => {
    const semNegrito = preencher(
      '<p><span data-var-negrito="0">[[Nome completo do cliente]]</span></p>',
      contexto({ "Nome completo do cliente": "JOSÉ SOUZA" }),
      catalogo(nome),
      { formatacaoV2: true }
    );
    expect(semNegrito.html).not.toContain("<strong>");

    const comNegrito = preencher(
      '<p><span data-var-negrito="1">[[Nome da mãe do cliente]]</span></p>',
      contexto({ "Nome da mãe do cliente": "ANA" }),
      catalogo(mae),
      { formatacaoV2: true }
    );
    expect(comNegrito.html).toContain("<strong>ANA</strong>");
  });

  it("aplica caixa, prefixo, sufixo e valor padrão do catálogo", () => {
    const vara = variavel("Vara", "prc_vara", "texto", {
      caixa: "maiuscula",
      prefixo: "(",
      sufixo: ")",
    });
    const comarca = variavel("Comarca", "prc_comarca", "texto", { fallback: "São Luís" });
    const { html, pendentes } = preencher(
      "<p>[[Vara]] — [[Comarca]]</p>",
      contexto({ Vara: "2ª vara cível" }),
      catalogo(vara, comarca),
      { formatacaoV2: true }
    );
    expect(html).toContain("(2ª VARA CÍVEL)");
    expect(html).toContain("São Luís");
    expect(pendentes).toHaveLength(0);
  });

  it("bloco_rich preserva só a allowlist e escapa o resto", () => {
    const qualif = variavel("Qualificação do cliente", "cli_qualificacao", "bloco_rich");
    const { html } = preencher(
      "<p>[[Qualificação do cliente]]</p>",
      contexto({
        "Qualificação do cliente":
          '<strong>MARIA</strong>, brasileira <script>alert(1)</script><em>x</em>',
      }),
      catalogo(qualif),
      { formatacaoV2: true }
    );
    expect(html).toContain("<strong>MARIA</strong>");
    expect(html).toContain("<em>x</em>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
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

  it("preenche todas as ocorrências repetidas sem duplicar o conteúdo", () => {
    const html = Array.from({ length: 34 }, () => "<p>[[Nome completo do cliente]]</p>").join("");
    const resultado = preencher(
      html,
      contexto({ "Nome completo do cliente": "MARIA SILVA" }),
      catalogo(nome)
    );
    expect(resultado.html.match(/MARIA SILVA/g)).toHaveLength(34);
    expect(resultado.pendentes).toHaveLength(0);
  });
});
