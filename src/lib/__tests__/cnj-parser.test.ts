import { describe, expect, it } from "vitest";
import * as cnj from "@/lib/cnj-parser";

// Res. CNJ 65/2008: J=1 STF, 3 STJ, 4 Justiça Federal, 5 Justiça do Trabalho, 8 Estadual.
const parse = (n: string) => (cnj as any).parseCNJ?.(n) ?? (cnj as any).parseCnj?.(n) ?? (cnj as any).parseNumeroCNJ?.(n);

describe("tribunal pelo número CNJ", () => {
  it("J=4 é Justiça Federal (INSS no JEF/TRF5)", () => {
    const r = parse("0500123-45.2024.4.05.8100");
    expect(r?.tribunal ?? r?.sigla ?? r?.tribunalInfo?.sigla).toMatch(/TRF5/);
  });
  it("J=5 é Justiça do Trabalho (TRT7)", () => {
    const r = parse("0000123-45.2024.5.07.0001");
    expect(r?.tribunal ?? r?.sigla ?? r?.tribunalInfo?.sigla).toMatch(/TRT7/);
  });
  it("J=5 com TR=00 é o TST e J=3 é o STJ", () => {
    expect(JSON.stringify(parse("0000123-45.2024.5.00.0000"))).toMatch(/TST/);
    expect(JSON.stringify(parse("0000123-45.2024.3.00.0000"))).toMatch(/STJ/);
  });
  it("J=8 continua Justiça Estadual (TJCE)", () => {
    expect(JSON.stringify(parse("0201234-56.2024.8.06.0001"))).toMatch(/TJCE/);
  });
});
