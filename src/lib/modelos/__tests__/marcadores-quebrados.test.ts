// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { normalizarMarcadores, extrairVariaveis } from "../extrair";
import { chavesParaMarcadores } from "../campos";

describe("marcadores quebrados pela formatação do Word", () => {
  it("{{...}} dividido em negrito vira [[...]] inteiro", () => {
    const html = "<p>Eu, {<strong>{cli_nome_completo}}</strong>, declaro</p>";
    const out = chavesParaMarcadores(html);
    expect(out).toContain("[[cli_nome_completo]]");
    expect(out).not.toContain("{{");
  });
  it("{{...}} com span de fonte longo no meio", () => {
    const html = '<p>{{<span style="font-family: Arial, Helvetica, sans-serif; font-size: 12pt; color: #000000">cli_cpf_cnpj</span>}}</p>';
    expect(chavesParaMarcadores(html)).toContain("[[cli_cpf_cnpj]]");
  });
  it("[[...]] dividido continua sendo juntado", () => {
    expect(extrairVariaveis("<p>[[Nome<em> completo do </em>cliente]]</p>")).toEqual(["Nome completo do cliente"]);
  });
  it("{{...}} inteiro também é reconhecido na extração", () => {
    expect(extrairVariaveis("<p>{{cliente.nome}} e [[CPF]]</p>")).toEqual(["cliente.nome", "CPF"]);
  });
  it("não atravessa parágrafos", () => {
    const out = normalizarMarcadores("<p>{{x</p><p>}}</p>");
    expect(out).not.toContain("[[x");
  });
  it("texto sem marcadores fica igual", () => {
    expect(normalizarMarcadores("<p>Olá <b>mundo</b></p>")).toBe("<p>Olá <b>mundo</b></p>");
  });
});
