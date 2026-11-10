import { describe, expect, it } from "vitest";
import { marcadoresDoHtml, protegerImagens, restaurarImagens } from "../../../../supabase/functions/_shared/modelo-html";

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
});
