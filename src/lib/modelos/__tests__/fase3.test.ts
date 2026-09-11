import { describe, expect, it } from "vitest";

import { limparHtmlColado } from "@/lib/modelos/colar";
import { cssConteudo, docxDefaults, PADRAO_ESCRITORIO } from "@/lib/modelos/estiloDocumento";
import { padraoDoConfig, CONFIG_PADRAO } from "@/lib/modelos/configDocumento";
import { htmlFolha } from "@/lib/modelos/folhaImpressao";
import { fontesIndisponiveis, FONTES_DOCUMENTO } from "@/lib/modelos/fontes";
import type { SaidaDocumento } from "@/lib/modelos/exportarDocumento";

const saida = (extra: Partial<SaidaDocumento> = {}): SaidaDocumento => ({
  html: "<p>Texto</p>",
  titulo: "Documento",
  margens: { top: 2.5, right: 2, bottom: 2.5, left: 3 },
  orientacao: "retrato",
  usarTimbrado: true,
  identidade: null,
  config: { ...CONFIG_PADRAO, cabecalho_html: "<p>Timbre</p>", rodape_html: "<p>Rodapé</p>" },
  ...extra,
});

describe("colar do Word", () => {
  it("remove estilos mso-* e classes, preservando negrito e estrutura", () => {
    const sujo = `<!--[if gte mso 9]><xml></xml><![endif]-->
      <p class="MsoNormal" style="mso-layout:1;text-align:justify;line-height:1.5">
        <o:p></o:p><b>Nome</b> do cliente</p>`;
    const limpo = limparHtmlColado(sujo);
    expect(limpo).toContain("<b>Nome</b>");
    expect(limpo).toContain("text-align: justify");
    expect(limpo).toContain("line-height: 1.5");
    expect(limpo).not.toMatch(/mso-/i);
    expect(limpo).not.toMatch(/class=/i);
  });

  it("mantém tabela com colspan e descarta tags fora da allowlist", () => {
    const limpo = limparHtmlColado(
      '<div><table><tr><td colspan="2" style="background:#eee;mso-x:1">A</td></tr></table></div>'
    );
    expect(limpo).toContain('colspan="2"');
    expect(limpo).toContain("A");
    expect(limpo).not.toContain("<div");
  });

  it("preserva colunas, largura e espaçamento úteis de tabelas coladas", () => {
    const limpo = limparHtmlColado(
      '<table style="width:100%"><colgroup><col width="40%" style="width:40%"></colgroup><tr><td style="vertical-align:top;letter-spacing:0.2px">A</td></tr></table>'
    );
    expect(limpo).toContain("<colgroup>");
    expect(limpo).toContain('width="40%"');
    expect(limpo).toContain("vertical-align: top");
    expect(limpo).toContain("letter-spacing: 0.2px");
  });
});

describe("padrão do escritório", () => {
  it("entra no CSS do documento como herança do contêiner", () => {
    const css = cssConteudo(".doc-conteudo", {
      padrao: { ...PADRAO_ESCRITORIO, recuoPrimeiraLinhaCm: 1.25, espacoDepoisPt: 6 },
    });
    expect(css).toContain("text-align: justify");
    expect(css).toContain("text-indent: 1.25cm");
    expect(css).toContain("0 6pt");
  });

  it("vira spacing/indent do Word nas mesmas unidades", () => {
    const d = docxDefaults(undefined, {
      ...PADRAO_ESCRITORIO,
      entrelinha: 1.5,
      espacoAntesPt: 6,
      espacoDepoisPt: 12,
      recuoPrimeiraLinhaCm: 1.25,
    });
    expect(d.line).toBe(360);
    expect(d.before).toBe(120);
    expect(d.after).toBe(240);
    expect(d.firstLine).toBe(709);
  });

  it("é lido da configuração global sem quebrar valores ausentes", () => {
    expect(padraoDoConfig(null).alinhamento).toBe("justify");
    expect(padraoDoConfig({ ...CONFIG_PADRAO, entrelinha_padrao: 2 }).entrelinha).toBe(2);
  });
});

describe("folha de impressão", () => {
  it("usa @page com as margens do modelo e repete o timbre em toda página", () => {
    const html = htmlFolha(saida(), "impressao");
    expect(html).toContain("margin: 2.5cm 2cm 2.5cm 3cm");
    expect(html).toContain(".doc-timbre-topo");
    expect(html).toContain("position: fixed");
    expect(html).toContain("--altura-cabecalho");
  });

  it("carrega as webfontes substitutas para a fonte não divergir no PDF", () => {
    expect(htmlFolha(saida(), "previa")).toContain("Carlito");
  });
});

describe("catálogo de fontes", () => {
  it("declara pilha com fallback e equivalente do Word", () => {
    const calibri = FONTES_DOCUMENTO.find((f) => f.nome === "Calibri")!;
    expect(calibri.valor).toContain("Carlito");
    expect(calibri.word).toBe("Calibri");
  });

  it("não acusa fonte faltando quando o ambiente não tem Font Loading API", () => {
    expect(fontesIndisponiveis('<p style="font-family: Arial">x</p>')).toEqual([]);
  });
});
