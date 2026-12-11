import { describe, expect, it } from "vitest";
import { formatarTelefone, mensagemRelatorio, resumoPotenciais, type PotencialLead } from "../../../../supabase/functions/_shared/potenciais-core";

const p = (o: Partial<PotencialLead>): PotencialLead => ({
  conversation_id: Math.random().toString(36), lead_id: null, nome: "MARIA SILVA", telefone: "5585999991234",
  dia_entrada: "2026-12-11", msgs_cliente_dia: 9, msgs_nossas: 4, ultima_msg: "ok", ultima_msg_do_cliente: false,
  etapa: null, origem: null, campanha: null, ...o,
});

describe("potenciais leads", () => {
  it("formata telefone", () => {
    expect(formatarTelefone("5585999991234")).toBe("(85) 99999-1234");
    expect(formatarTelefone("558532221234")).toBe("(85) 3222-1234");
  });
  it("monta o relatório com etapa, espera e limite", () => {
    const m = mensagemRelatorio("2026-12-11", [
      p({ etapa: "em_qualificacao", ultima_msg_do_cliente: true }),
      p({ nome: "5585988887777", msgs_cliente_dia: 12 }),
    ], 7, (s) => (s === "em_qualificacao" ? "Em atendimento" : s));
    expect(m).toContain("Potenciais leads de 11/12/2026* — 2");
    expect(m).toContain("*Maria Silva* – (85) 99999-1234");
    expect(m).toContain("Em atendimento · ⏳ aguardando nossa resposta");
    expect(m).toContain("*Sem nome*");
    expect(m).toContain("fora do CRM");
    expect(m).toContain("1 aguardando nossa resposta");
    const muitos = mensagemRelatorio("2026-12-11", Array.from({ length: 45 }, () => p({})), 7);
    expect(muitos).toContain("…e mais 5 no CRM");
    expect(mensagemRelatorio("2026-12-11", [], 7)).toContain("Nenhum potencial lead hoje.");
  });
  it("resume por dia e origem", () => {
    const r = resumoPotenciais([p({ lead_id: "x", campanha: "BPC Idoso" }), p({ dia_entrada: "2026-12-10", ultima_msg_do_cliente: true })]);
    expect(r).toMatchObject({ total: 2, noCrm: 1, aguardando: 1, media: 9 });
    expect(r.porDia).toEqual([{ dia: "2026-12-10", n: 1 }, { dia: "2026-12-11", n: 1 }]);
    expect(r.porOrigem[0].n).toBe(1);
  });
});
