import { describe, it, expect } from "vitest";
import { calcularNps, media, contarPor } from "./opcoes";
describe("satisfação", () => {
  it("NPS = promotores (9-10) menos detratores (0-6)", () => { expect(calcularNps([10, 9, 8, 7, 6, 0])).toBe(0); expect(calcularNps([10, 10, 9, 5])).toBe(50); });
  it("NPS sem respostas é nulo", () => expect(calcularNps([])).toBeNull());
  it("média com uma casa decimal", () => expect(media([10, 9, 8])).toBe(9));
  it("conta origens em ordem decrescente", () => expect(contarPor(["Google", "Instagram", "Google"])[0]).toEqual({ nome: "Google", total: 2 }));
});
