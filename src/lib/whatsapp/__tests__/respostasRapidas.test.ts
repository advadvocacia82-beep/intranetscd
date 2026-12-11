import { describe, expect, it } from "vitest";
import {
  filtrarRespostas, normalizarCodigo, ordenarRespostas, preencherVariaveis, termoDaBarra, tipoDeEnvio,
  type EtapaResposta, type RespostaRapida,
} from "../respostasRapidas";

const etapas: EtapaResposta[] = [
  { id: "e2", setor: "comercial", nome: "Dia 2", ordem: 2 },
  { id: "e1", setor: "comercial", nome: "Dia 1", ordem: 1 },
];
const r = (o: Partial<RespostaRapida>): RespostaRapida => ({
  id: Math.random().toString(36), setor: "comercial", etapa_id: null, codigo: "X", titulo: null, tipo: "texto",
  conteudo: "", arquivo_path: null, arquivo_nome: null, arquivo_mime: null, ordem: 0, ativo: true, ...o,
});
const lista = [
  r({ codigo: "D2-T1-M2.1", etapa_id: "e2", conteudo: "Bom dia, {primeiro_nome}. Antes do leilão…" }),
  r({ codigo: "D1-T2-M1.2", etapa_id: "e1", ordem: 2, conteudo: "Comprar imóvel em leilão exige análise do edital" }),
  r({ codigo: "D1-T1-M1.1", etapa_id: "e1", ordem: 1, titulo: "Apresentação", conteudo: "Olá, {primeiro_nome}! Aqui é {atendente}." }),
  r({ codigo: "SOLTO", conteudo: "sem etapa" }),
  r({ codigo: "OFF", ativo: false, conteudo: "inativa" }),
];

describe("respostas rápidas", () => {
  it("detecta o modo barra", () => {
    expect(termoDaBarra("/")).toBe("");
    expect(termoDaBarra("/d1-t1")).toBe("d1-t1");
    expect(termoDaBarra("/d1 texto")).toBeNull();
    expect(termoDaBarra("oi /d1")).toBeNull();
  });
  it("ordena pelo funil e esconde inativas", () => {
    expect(filtrarRespostas(lista, etapas, "").map((x) => x.codigo)).toEqual(["D1-T1-M1.1", "D1-T2-M1.2", "D2-T1-M2.1", "SOLTO"]);
    expect(ordenarRespostas(lista, etapas).at(-1)?.etapa_id).toBeNull();
  });
  it("busca por código, título e texto sem acento", () => {
    expect(filtrarRespostas(lista, etapas, "d2").map((x) => x.codigo)).toEqual(["D2-T1-M2.1"]);
    expect(filtrarRespostas(lista, etapas, "apresentacao").map((x) => x.codigo)).toEqual(["D1-T1-M1.1"]);
    expect(filtrarRespostas(lista, etapas, "leilao").map((x) => x.codigo)).toEqual(["D1-T2-M1.2", "D2-T1-M2.1"]);
  });
  it("preenche variáveis e não deixa buraco sem nome", () => {
    expect(preencherVariaveis("Olá, {primeiro_nome}! Aqui é {atendente}.", { nome: "MAURO RAMOS", atendente: "sueli pereira" }))
      .toBe("Olá, Mauro! Aqui é Sueli.");
    expect(preencherVariaveis("Olá, {primeiro_nome}! Tudo bem?", { nome: "5543999751618" })).toBe("Olá! Tudo bem?");
    expect(preencherVariaveis("{nome}", { nome: "ana maria" })).toBe("Ana Maria");
  });
  it("código e tipo de envio", () => {
    expect(normalizarCodigo(" /d1 t1 m1.1 ")).toBe("D1-T1-M1.1");
    expect(tipoDeEnvio({ tipo: "audio", arquivo_mime: "audio/ogg" })).toBe("audio");
    expect(tipoDeEnvio({ tipo: "arquivo", arquivo_mime: "application/pdf" })).toBe("document");
  });
});
