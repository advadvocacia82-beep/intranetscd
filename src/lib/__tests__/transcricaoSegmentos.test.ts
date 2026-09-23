import { describe, it, expect } from "vitest";
import { planejarSegmentos, SEGMENTO_SEGUNDOS, OVERLAP_SEGUNDOS } from "@/lib/transcricao/ffmpegAudio";
import { joinTranscripts } from "@/lib/mediaAudio";

describe("divisão automática em partes", () => {
  const casos = [
    { rotulo: "30 min", dur: 30 * 60, esperado: 2 },
    { rotulo: "1 hora", dur: 60 * 60, esperado: 3 },
    { rotulo: "3 horas", dur: 3 * 3600, esperado: 9 },
    { rotulo: "4 horas", dur: 4 * 3600, esperado: 12 },
  ];

  for (const c of casos) {
    it(`cobre ${c.rotulo} inteiro, em ordem e com sobreposição`, () => {
      const planos = planejarSegmentos(c.dur);
      expect(planos).toHaveLength(c.esperado);
      expect(planos[0].inicio).toBe(0);
      expect(planos[0].overlap).toBe(0);
      // ordem crescente e sem lacunas
      for (let i = 1; i < planos.length; i++) {
        expect(planos[i].inicio).toBeGreaterThan(planos[i - 1].inicio);
        expect(planos[i].overlap).toBe(OVERLAP_SEGUNDOS);
        expect(planos[i].inicio).toBeLessThanOrEqual(
          planos[i - 1].inicio + planos[i - 1].duracao
        );
      }
      const ultimo = planos[planos.length - 1];
      expect(ultimo.inicio + ultimo.duracao).toBeCloseTo(c.dur, 3);
      planos.forEach((p) => expect(p.duracao).toBeLessThanOrEqual(SEGMENTO_SEGUNDOS + OVERLAP_SEGUNDOS));
    });
  }
});

describe("união das partes", () => {
  it("remove o trecho repetido pela sobreposição e mantém a ordem", () => {
    const a = "A juíza abriu a audiência e ouviu o autor sobre o benefício negado pelo INSS.";
    const b = "ouviu o autor sobre o benefício negado pelo INSS. Em seguida, a perita respondeu.";
    const juntado = joinTranscripts([a, b]);
    expect(juntado.indexOf("ouviu o autor sobre o benefício")).toBe(
      juntado.lastIndexOf("ouviu o autor sobre o benefício")
    );
    expect(juntado.indexOf("A juíza")).toBeLessThan(juntado.indexOf("a perita respondeu"));
  });
});
