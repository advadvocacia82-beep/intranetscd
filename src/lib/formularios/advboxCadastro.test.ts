import { describe, it, expect } from "vitest";
import { montarDadosAdvbox, origemSugerida } from "./advboxCadastro";

describe("montarDadosAdvbox", () => {
  it("formata CEP com hífen, data ISO e telefone sem 55", () => {
    const r = montarDadosAdvbox({ nome: "Ana", cpf: "468.169.763-04", cep: "65280000", nascimento: "05/03/1990", telefone: "+55 (98) 99999-1111" });
    expect(r.postalcode).toBe("65280-000");
    expect(r.birthdate).toBe("1990-03-05");
    expect(r.cellphone).toBe("98999991111");
    expect(r.identification).toBe("46816976304");
  });
  it("não inventa dados ausentes", () => {
    const r = montarDadosAdvbox({ nome: "Ana" });
    expect(r.email).toBe("");
    expect(r.birthdate).toBe("");
  });
  it("sugere origem Indicação", () => {
    expect(origemSugerida("Indicação", [{ id: 1, nome: "GOOGLE" }, { id: 2, nome: "INDICAÇÃO" }])).toBe(2);
  });
});
