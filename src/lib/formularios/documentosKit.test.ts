import { describe, it, expect } from "vitest";
import { extrairQualificacao, gerarProcuracao, gerarHipossuficiencia, gerarContrato, condicoesVazias, BRANCO } from "./documentosKit";

describe("documentos automáticos", () => {
  it("não inventa dados ausentes — deixa em branco", () => {
    const q = extrairQualificacao({ nome: "Maria Silva" });
    const txt = gerarHipossuficiencia(q, new Date("2026-10-08T15:00:00Z"));
    expect(txt).toContain("MARIA SILVA");
    expect(txt).toContain(`RG nº ${BRANCO}`);
    expect(txt).toContain(`CPF sob o nº ${BRANCO}`);
  });
  it("procuração traz os dados do escritório do modelo", () => {
    const txt = gerarProcuracao(extrairQualificacao({ nome: "João", cpf: "111.222.333-44" }));
    expect(txt).toContain("58.386.869/0001-04");
    expect(txt).toContain("OAB/MA sob o nº 6.834");
    expect(txt).toContain("111.222.333-44");
  });
  it("contrato usa honorários configurados", () => {
    const c = { ...condicoesVazias(), objeto: "de indenização", honorarios: "30% do valor econômico obtido" };
    const txt = gerarContrato(extrairQualificacao({ nome: "Ana" }), c);
    expect(txt).toContain("honorários líquidos e certos de 30% do valor econômico obtido");
    expect(txt).toContain("O objeto deste contrato é de indenização");
  });
  it("data no fuso de Fortaleza", () => {
    const txt = gerarHipossuficiencia(extrairQualificacao({}), new Date("2026-10-09T01:00:00Z"));
    expect(txt).toContain("08 de Outubro de 2026");
  });
});
