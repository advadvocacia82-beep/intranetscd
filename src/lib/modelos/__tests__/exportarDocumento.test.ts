import { describe, expect, it } from "vitest";
import { familiaDocx, tamanhoDocx } from "@/lib/modelos/exportarDocumento";

describe("fidelidade de fonte no DOCX", () => {
  it("traduz famílias genéricas do CSS para famílias reais", () => {
    expect(familiaDocx("Times New Roman, serif")).toBe("Times New Roman");
    expect(familiaDocx("serif")).toBe("Times New Roman");
    expect(familiaDocx("sans-serif")).toBe("Arial");
    expect(familiaDocx('"Courier New", monospace')).toBe("Courier New");
    expect(familiaDocx(null)).toBe("Times New Roman");
  });

  it("aceita tamanho em pt, px, rem e em (half-points)", () => {
    expect(tamanhoDocx("12pt")).toBe(24);
    expect(tamanhoDocx("16px")).toBe(24);
    expect(tamanhoDocx("1rem")).toBe(24);
    expect(tamanhoDocx("1.5em")).toBe(36);
    expect(tamanhoDocx("herdado")).toBeUndefined();
  });
});
