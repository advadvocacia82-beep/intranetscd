import { describe, expect, it } from "vitest";
import { marcadoresDoHtml, protegerImagens, restaurarImagens } from "../../../../supabase/functions/_shared/modelo-html";
import { extrairVariaveis } from "../extrair";
import { preencher } from "../preencher";

describe("upload de modelo", () => {
  it("não envia a imagem do logo para a IA e devolve a mesma imagem", () => {
    const original = '<p><img src="data:image/png;base64,AAAA"></p><p>Requerente: ____</p>';
    const { html, imagens } = protegerImagens(original);
    expect(html).not.toContain("base64");
    expect(restaurarImagens(html, imagens)).toBe(original);
  });

  it("reconhece campos manuais da lista de curatela", () => {
    const r = marcadoresDoHtml("<p>Requerente: {{cliente.nome}}</p><p>Pessoa a ser curatelada: [[Pessoa a ser curatelada]]</p><p>Idade: [[Idade]]</p>");
    expect(r.catalogo).toEqual(["cliente.nome"]);
    expect(r.manuais).toEqual(["Pessoa a ser curatelada", "Idade"]);
  });

  it("preenche um marcador dividido pelo negrito sem perder o texto jurídico", () => {
    const html = "<p>Nome: [[Pessoa <strong>a ser</strong> curatelada]]; fim.</p>";
    expect(extrairVariaveis(html)).toEqual(["Pessoa a ser curatelada"]);
    const r = preencher(html, { registros: {}, manuais: { "Pessoa a ser curatelada": "Pessoa de teste" } }, new Map());
    expect(r.html).toContain("Pessoa de teste");
    expect(r.html).not.toContain("[[");
    expect(r.html).toContain("; fim.");
  });

  it("usa o mesmo rótulo decodificado no formulário e no preenchimento", () => {
    const html = "<p>[[A &amp; B]]</p>";
    expect(extrairVariaveis(html)).toEqual(["A & B"]);
    expect(preencher(html, { registros: {}, manuais: { "A & B": "Valor de teste" } }, new Map()).html).toContain("Valor de teste");
  });
});
