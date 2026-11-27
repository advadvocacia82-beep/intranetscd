import { describe, expect, it } from "vitest";
import {
  aplicarFormularioNoLead, escolherFormularioGeral, mesmoTelefone, montarLinkFormulario, nomeEhPlaceholder,
  resumirRespostaFormulario, telefoneParaFormulario, variantesTelefone,
} from "../../../supabase/functions/_shared/comercial-formulario";

describe("telefone BR", () => {
  it("casa com/sem 55 e com/sem o 9º dígito", () => {
    expect(mesmoTelefone("5598988887777", "(98) 98888-7777")).toBe(true);
    expect(mesmoTelefone("559888887777", "98988887777")).toBe(true);
    expect(mesmoTelefone("98988887777", "+55 98 98888-7777")).toBe(true);
  });
  it("DDD diferente com os mesmos 8 finais NÃO casa", () => {
    expect(mesmoTelefone("98988887777", "11988887777")).toBe(false);
  });
  it("vazio nunca casa", () => {
    expect(mesmoTelefone("", "")).toBe(false);
    expect(variantesTelefone(null)).toEqual([]);
  });
  it("formata para o campo do formulário", () => {
    expect(telefoneParaFormulario("5598988887777")).toBe("(98) 98888-7777");
  });
});

describe("link do formulário geral", () => {
  const tok = "a".repeat(32);
  it("escolhe ativo, não expirado, não-modelo", () => {
    const f = escolherFormularioGeral([
      { token_publico: "curto", ativo: true },
      { token_publico: tok, ativo: false },
      { token_publico: "b".repeat(32), ativo: true, is_modelo: true },
      { token_publico: "c".repeat(32), ativo: true, expira_em: "2020-01-01" },
      { token_publico: "d".repeat(32), ativo: true, is_modelo: false },
    ]);
    expect(f?.token_publico).toBe("d".repeat(32));
    expect(escolherFormularioGeral([])).toBeNull();
  });
  it("pré-preenche telefone e nome, sem usar número como nome", () => {
    const l = montarLinkFormulario(tok, { telefone: "5598988887777", nome: "Maria Silva" });
    expect(l).toBe(`https://intranetscd.lovable.app/f/${tok}?telefone=%2898%29+98888-7777&nome=Maria+Silva`);
    expect(montarLinkFormulario(tok, { telefone: "5598988887777", nome: "+55 98 98888-7777" })).not.toContain("nome=");
  });
});

describe("resumo da resposta", () => {
  it("não inclui CPF, nascimento nem endereço e respeita o limite", () => {
    const r = resumirRespostaFormulario(
      { nome: "Ana", cpf: "123.456.789-00", nascimento: "1990-01-01", endereco: "Rua X", assunto: "INSS ou benefício", descricao: "x".repeat(900) },
      [{ chave: "assunto", rotulo: "Assunto" }], 500);
    expect(r.texto).not.toMatch(/123\.456|1990|Rua X/);
    expect(r.texto).toContain("Assunto: INSS ou benefício");
    expect(r.texto.length).toBeLessThanOrEqual(520);
  });
  it("placeholder de nome", () => {
    expect(nomeEhPlaceholder("Lead sem nome")).toBe(true);
    expect(nomeEhPlaceholder("+55 98 98888-7777")).toBe(true);
    expect(nomeEhPlaceholder("Maria")).toBe(false);
  });
});

// Mini fake do cliente supabase: registra updates/inserts e devolve dados fixos por tabela.
function fakeSb(tabelas: Record<string, any[]>) {
  const log: Array<{ t: string; op: string; v: any }> = [];
  const mk = (t: string) => {
    const q: any = {
      select: () => q, eq: () => q, in: () => q, is: () => q, order: () => q, limit: () => Promise.resolve({ data: tabelas[t] ?? [] }),
      update: (v: any) => { log.push({ t, op: "update", v }); return { eq: () => Promise.resolve({}) }; },
      insert: (v: any) => { log.push({ t, op: "insert", v }); return Promise.resolve({}); },
      then: (res: any) => res({ data: tabelas[t] ?? [] }),
    };
    return q;
  };
  return { sb: { from: mk } as any, log };
}

describe("aplicarFormularioNoLead", () => {
  it("grava no lead e na conversa SEM tocar etapa/status", async () => {
    const { sb, log } = fakeSb({
      whatsapp_conversations: [{ id: "c1", contact_name: null, conversation_state: { x: 1 } }],
      crm_leads: [{ id: "l1", nome: "Lead sem nome", email: null, observacoes: null }],
      form_campos: [{ chave: "assunto", rotulo: "Assunto" }],
    });
    const r = await aplicarFormularioNoLead(sb, { id: "r1", formulario_id: "f1", nome: "Maria", telefone: "(98) 98888-7777", cidade: "Imperatriz", assunto: "INSS ou benefício", dados: { assunto: "INSS ou benefício", descricao: "BPC negado", email: "m@x.com" } });
    expect(r).toEqual({ matched: true, lead_id: "l1", conversation_id: "c1" });
    const leadUp = log.find((e) => e.t === "crm_leads" && e.op === "update")!.v;
    expect(leadUp.nome).toBe("Maria");
    expect(leadUp.observacoes).toContain("Formulário recebido");
    for (const e of log) for (const campo of ["etapa", "status", "lead_status", "stage_change_source"]) expect(e.v).not.toHaveProperty(campo);
    const conv = log.find((e) => e.t === "whatsapp_conversations" && e.op === "update")!.v;
    expect(conv.conversation_state.qualificacao.formulario_preenchido).toBe(true);
    expect(conv.conversation_state.x).toBe(1);
  });
  it("sem conversa nem lead: não casa e não grava nada", async () => {
    const { sb, log } = fakeSb({});
    expect(await aplicarFormularioNoLead(sb, { id: "r2", telefone: "98988887777", dados: {} })).toEqual({ matched: false });
    expect(log.length).toBe(0);
  });
  it("sem telefone: não casa", async () => {
    const { sb } = fakeSb({});
    expect(await aplicarFormularioNoLead(sb, { id: "r3", telefone: "", dados: {} })).toEqual({ matched: false });
  });
});
