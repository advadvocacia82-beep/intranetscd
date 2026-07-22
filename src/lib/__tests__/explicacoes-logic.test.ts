import { describe, it, expect } from "vitest";
import {
  decidirProximoPasso,
  fallbackGlossario,
  MAX_TENTATIVAS,
} from "@/lib/explicacoes-logic";

describe("explicacoes-logic: cache", () => {
  it("usa cache sem incrementar tentativas quando há hit", () => {
    const r = decidirProximoPasso({
      cacheHit: true,
      tentativasAtuais: 0,
      ultimaFalhou: false,
      glossarioCasa: false,
    });
    expect(r.action).toBe("usar_cache");
    expect(r.proximaTentativa).toBe(0);
  });

  it("chama IA quando não há cache e ainda não falhou", () => {
    const r = decidirProximoPasso({
      cacheHit: false,
      tentativasAtuais: 0,
      ultimaFalhou: false,
      glossarioCasa: false,
    });
    expect(r.action).toBe("chamar_ia");
    expect(r.proximaTentativa).toBe(1);
  });
});

describe("explicacoes-logic: tentativas e reagendamento", () => {
  it("reagenda enquanto não atingiu o teto de tentativas", () => {
    const r = decidirProximoPasso({
      cacheHit: false,
      tentativasAtuais: 1,
      ultimaFalhou: true,
      glossarioCasa: false,
    });
    expect(r.action).toBe("reagendar");
    expect(r.proximaTentativa).toBe(2);
    expect(r.proximaTentativa).toBeLessThan(MAX_TENTATIVAS);
  });

  it("aplica glossário ao atingir o teto se o padrão casa", () => {
    const r = decidirProximoPasso({
      cacheHit: false,
      tentativasAtuais: MAX_TENTATIVAS - 1,
      ultimaFalhou: true,
      glossarioCasa: true,
    });
    expect(r.action).toBe("aplicar_glossario");
    expect(r.proximaTentativa).toBe(MAX_TENTATIVAS);
  });

  it("marca erro ao atingir o teto sem match no glossário", () => {
    const r = decidirProximoPasso({
      cacheHit: false,
      tentativasAtuais: MAX_TENTATIVAS - 1,
      ultimaFalhou: true,
      glossarioCasa: false,
    });
    expect(r.action).toBe("marcar_erro");
  });
});

describe("explicacoes-logic: fallbackGlossario", () => {
  it("casa termos jurídicos comuns", () => {
    expect(fallbackGlossario("Autos conclusos para despacho")).not.toBeNull();
    expect(fallbackGlossario("Juntada de petição pelo autor")).not.toBeNull();
    expect(fallbackGlossario("Intimação da parte")).not.toBeNull();
    expect(fallbackGlossario("Sentença proferida")).not.toBeNull();
  });

  it("retorna null para texto sem correspondência", () => {
    expect(fallbackGlossario("texto totalmente inédito xyz")).toBeNull();
  });
});
