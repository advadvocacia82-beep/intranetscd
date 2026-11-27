import { describe, expect, it } from "vitest";
import { escalaSegura, MAX_CANVAS_LADO, MAX_CANVAS_PX } from "@/lib/canvas-seguro";

describe("escalaSegura", () => {
  it("foto 12 MP com zoom 2 fica dentro do limite do iPhone", () => {
    const s = escalaSegura(4000, 3000, 2);
    expect(4000 * s * 3000 * s).toBeLessThanOrEqual(MAX_CANVAS_PX + 1);
    expect(s).toBeLessThan(2);
  });
  it("imagem pequena mantém a escala pedida", () => {
    expect(escalaSegura(800, 600, 2)).toBe(2);
  });
  it("lado muito comprido é limitado", () => {
    const s = escalaSegura(20000, 500, 1);
    expect(20000 * s).toBeLessThanOrEqual(MAX_CANVAS_LADO + 0.001);
  });
  it("medidas inválidas não quebram", () => {
    expect(escalaSegura(0, 0, 3)).toBe(3);
  });
});
