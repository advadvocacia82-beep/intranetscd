import { describe, expect, it } from "vitest";
import {
  chaveTelefone, extrairTelefones, filtrarContatos, normalizarTexto, telefoneBR, unirContatos, variantesTelefone,
} from "../../../supabase/functions/_shared/wa-contatos-core";

describe("wa-contatos-core", () => {
  it("normaliza acentos e caixa", () => {
    expect(normalizarTexto("  João   CONCEIÇÃO ")).toBe("joao conceicao");
  });

  it("telefoneBR aceita formatos comuns e recusa LID/grupo", () => {
    expect(telefoneBR("(85) 99999-1234")).toBe("5585999991234");
    expect(telefoneBR("+55 85 9999-1234")).toBe("558599991234");
    expect(telefoneBR("5585999991234")).toBe("5585999991234");
    expect(telefoneBR("123456789012345@lid")).toBeNull();
    expect(telefoneBR("120363000000000000-group")).toBeNull();
    expect(telefoneBR("12345")).toBeNull();
    // DDD 55 sem DDI não pode perder o DDD
    expect(telefoneBR("55999991234")).toBe("5555999991234");
  });

  it("variantes com e sem nono dígito e chave igual", () => {
    expect(variantesTelefone("5585999991234").sort()).toEqual(["558599991234", "5585999991234"].sort());
    expect(variantesTelefone("558599991234").sort()).toEqual(["558599991234", "5585999991234"].sort());
    expect(chaveTelefone("5585999991234")).toBe(chaveTelefone("558599991234"));
    // fixo não ganha 9
    expect(variantesTelefone("558532221234")).toEqual(["558532221234"]);
  });

  it("extrai vários telefones de um campo", () => {
    expect(extrairTelefones("(85) 99999-1234 / 85 3222-1234")).toEqual(["5585999991234", "558532221234"]);
    expect(extrairTelefones("")).toEqual([]);
  });

  it("filtra por nome sem acento, por palavras e por telefone", () => {
    const lista = [
      { nome: "Maria José da Silva", telefone: "5585999991111", origem: "whatsapp" as const },
      { nome: "José Ribamar", telefone: "5585988882222", origem: "whatsapp" as const },
      { nome: "Ana", telefone: "5585977773333", origem: "advbox" as const },
    ];
    expect(filtrarContatos(lista, "jose").map((c) => c.nome)).toEqual(["José Ribamar", "Maria José da Silva"]);
    expect(filtrarContatos(lista, "maria silva").map((c) => c.nome)).toEqual(["Maria José da Silva"]);
    expect(filtrarContatos(lista, "8888").map((c) => c.nome)).toEqual(["José Ribamar"]);
    expect(filtrarContatos(lista, "a")).toEqual([]);
  });

  it("unir não repete o mesmo número com/sem nono dígito", () => {
    const r = unirContatos(
      [{ nome: "", telefone: "558599991234", origem: "whatsapp" }],
      [{ nome: "Fulano", telefone: "5585999991234", origem: "advbox" }],
    );
    expect(r).toHaveLength(1);
    expect(r[0].nome).toBe("Fulano");
  });
});
