import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  AUTO_MOVER_ETAPA,
  LIMITE_AUDIO_CHARS,
  aplicarLinkFormulario,
  atualizarQualificacao,
  calcularCompletude,
  decidirEnvioFormulario,
  decidirFormato,
  decidirHandoff,
  extrairCamposPorRegras,
  lerQualificacao,
  mascararCpf,
  mesclarConversationState,
  mesmoTelefone,
  montarBlocoQualificacao,
  montarPatchLeadExistente,
  montarResumoCRM,
  proximoCampo,
  registrarEnvioFormulario,
  registrarPergunta,
  textoParaFala,
  validarExtracaoIA,
  variantesTelefone,
  detectarSinais,
  PROMPT_PADRAO_QUALIFICACAO,
  type Qualificacao,
} from "../../../supabase/functions/_shared/comercial-qualificacao";

const CPF = "123.456.789-09";
const LINK = "https://intranetscd.lovable.app/f/" + "a".repeat(32);

function qual(over: Partial<Qualificacao> = {}) {
  return atualizarQualificacao(over, {});
}

describe("extração por regras (pt-BR)", () => {
  it("autismo + BPC negado", () => {
    const c = extrairCamposPorRegras("meu filho tem autismo e o BPC foi negado");
    expect(c.assunto).toBe("bpc_loas");
    expect(c.assunto_detalhe).toBe("autismo/TEA");
    expect(c.situacao).toBe("negado");
  });
  it("cidade", () => {
    expect(extrairCamposPorRegras("moro em Imperatriz").cidade).toBe("Imperatriz");
    expect(extrairCamposPorRegras("Moro na cidade de São Luís - MA, e preciso de ajuda").cidade).toBe("São Luís/MA");
  });
  it("documentos com negação", () => {
    const c = extrairCamposPorRegras("tenho o laudo mas não o CNIS");
    expect(c.documentos).toEqual({ laudo: true, cnis: false });
  });
  it("benefício cortado gera urgência alta", () => {
    const c = extrairCamposPorRegras("cortaram meu benefício mês passado");
    expect(c.situacao).toBe("beneficio_cessado");
    expect(c.urgencia).toBe("alta");
  });
  it("nome explícito e resposta curta ao campo perguntado", () => {
    expect(extrairCamposPorRegras("meu nome é maria da silva e moro em Açailândia").nome).toBe("Maria da Silva");
    expect(extrairCamposPorRegras("João Pedro", { ultimoCampo: "nome" }).nome).toBe("João Pedro");
    expect(extrairCamposPorRegras("Imperatriz", { ultimoCampo: "cidade" }).cidade).toBe("Imperatriz");
    expect(extrairCamposPorRegras("sou a mãe do Pedro").nome).toBeUndefined();
  });
  it("não inventa: saudação não gera campos", () => {
    expect(extrairCamposPorRegras("oi, bom dia")).toEqual({});
    expect(extrairCamposPorRegras("oi", { ultimoCampo: "nome" }).nome).toBeUndefined();
  });
  it("advogado anterior", () => {
    expect(extrairCamposPorRegras("nunca tive advogado").advogado_anterior).toBe(false);
    expect(extrairCamposPorRegras("já tive um advogado mas desisti").advogado_anterior).toBe(true);
  });
  it("saída da IA: só enums e nome/cidade presentes no texto", () => {
    const r = validarExtracaoIA(
      '```json\n{"nome":"Carlos","cidade":"Paris","assunto":"bpc_loas","situacao":"inventada","urgencia":"alta"}\n```',
      "Aqui é o Carlos, preciso do BPC",
    );
    expect(r.nome).toBe("Carlos");
    expect(r.cidade).toBeUndefined();
    expect(r.assunto).toBe("bpc_loas");
    expect(r.situacao).toBeUndefined();
    expect(validarExtracaoIA("lixo", "x")).toEqual({});
  });
});

describe("completude, próximo campo e perguntas", () => {
  it("pesos somam 100 e começam em 0", () => {
    expect(calcularCompletude({})).toBe(0);
    const full = atualizarQualificacao(null, {
      nome: "A", cidade: "B", assunto: "bpc_loas", situacao: "negado", urgencia: "alta",
      documentos: { laudo: true }, advogado_anterior: false, contato_preferencia: "manhã",
    });
    expect(full.completude).toBe(100);
    expect(full.proximo_campo).toBeNull();
  });
  it("ordem: assunto, nome, situação...", () => {
    let q = qual();
    expect(q.proximo_campo).toBe("assunto");
    q = atualizarQualificacao(q, extrairCamposPorRegras("quero saber do BPC"));
    expect(q.proximo_campo).toBe("nome");
  });
  it("não insiste mais de 2 vezes no mesmo campo", () => {
    let q = qual();
    q = registrarPergunta(q);
    q = registrarPergunta(atualizarQualificacao(q, {}));
    q = atualizarQualificacao(q, {});
    expect(q.proximo_campo).toBe("nome");
  });
  it("merge: 'outro' não sobrescreve assunto específico", () => {
    const q = atualizarQualificacao({ campos: { assunto: "bpc_loas" } }, { assunto: "outro" });
    expect(q.campos.assunto).toBe("bpc_loas");
  });
  it("proximoCampo ignora campos já esgotados", () => {
    expect(proximoCampo({}, { assunto: 2 })).toBe("nome");
  });
});

describe("handoff", () => {
  it("pede humano / contratar / agendar", () => {
    expect(decidirHandoff(qual(), "quero falar com atendente").motivo).toBe("pediu_humano");
    expect(decidirHandoff(qual(), "quero contratar vocês").motivo).toBe("quer_contratar");
    expect(decidirHandoff(qual(), "quero marcar uma consulta").motivo).toBe("quer_agendar");
  });
  it("completude >= limiar com assunto e situação", () => {
    const q = atualizarQualificacao(null, {
      nome: "A", cidade: "B", assunto: "bpc_loas", situacao: "negado", urgencia: "alta",
    });
    expect(decidirHandoff(q, "ok").motivo).toBe("completa");
  });
  it("conversa inicial não encaminha", () => {
    expect(decidirHandoff(qual(), "quanto custa?").handoff).toBe(false);
    expect(detectarSinais("quanto custa?").preco).toBe(true);
  });
});

describe("formato da resposta", () => {
  const base = { resposta: "Claro, me conta mais.", voiceHabilitada: true, voiceId: "v1" };
  it("áudio -> áudio quando voz habilitada e resposta curta", () => {
    expect(decidirFormato({ ...base, tipoMensagemLead: "audio" }).formato).toBe("audio");
  });
  it("texto -> texto", () => {
    expect(decidirFormato({ ...base, tipoMensagemLead: "text" }).formato).toBe("texto");
  });
  it("sem voz habilitada ou sem voice id -> texto", () => {
    expect(decidirFormato({ ...base, tipoMensagemLead: "audio", voiceHabilitada: false }).motivo).toBe("voz_desabilitada");
    expect(decidirFormato({ ...base, tipoMensagemLead: "audio", voiceId: null }).motivo).toBe("sem_voz");
  });
  it("resposta longa vai em texto", () => {
    const r = decidirFormato({ ...base, tipoMensagemLead: "audio", resposta: "a".repeat(LIMITE_AUDIO_CHARS + 1) });
    expect(r).toEqual({ formato: "texto", motivo: "resposta_longa" });
  });
  it("resposta com link do formulário sempre em texto", () => {
    expect(decidirFormato({ ...base, tipoMensagemLead: "audio", forcarTexto: true }).formato).toBe("texto");
  });
  it("texto para fala remove emoji, link e markdown", () => {
    expect(textoParaFala("Olá 😊 *tudo bem*? veja https://x.com/a BPC/LOAS")).toBe("Olá tudo bem? veja BPC LOAS");
  });
});

describe("telefone", () => {
  it("igualdade com/sem 55 e 9º dígito", () => {
    expect(mesmoTelefone("5599981234567", "(99) 98123-4567")).toBe(true);
    expect(mesmoTelefone("559981234567", "99981234567")).toBe(true);
  });
  it("mesmos 8 finais com DDD diferente NÃO casam", () => {
    expect(mesmoTelefone("99981234567", "11981234567")).toBe(false);
  });
  it("variantes incluem 55 e sem 9", () => {
    const v = variantesTelefone("99981234567");
    expect(v).toContain("5599981234567");
    expect(v).toContain("559981234567");
    expect(variantesTelefone("")).toEqual([]);
  });
});

describe("CPF nunca vai para prompt/resumo", () => {
  it("máscara", () => {
    expect(mascararCpf(`meu cpf ${CPF} e 12345678909`)).not.toMatch(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/);
  });
  it("bloco dinâmico e resumo não contêm CPF completo", () => {
    const q = atualizarQualificacao(null, { nome: `Maria ${CPF}`, assunto: "outro", assunto_detalhe: `cpf ${CPF}` });
    const bloco = montarBlocoQualificacao({
      qualificacao: { ...q, formulario_preenchido: true, formulario: { resumo: [`Dado: ${CPF}`] } },
      handoff: { handoff: false, motivo: null },
      primeiraResposta: true,
      formatoSaida: "texto",
      nomeContatoWhatsApp: CPF,
      dadosEscritorio: `contato ${CPF}`,
    });
    expect(bloco).not.toContain(CPF);
    expect(bloco).not.toContain("12345678909");
    expect(montarResumoCRM(q)).not.toContain(CPF);
    expect(PROMPT_PADRAO_QUALIFICACAO).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
  });
});

describe("formulário geral", () => {
  const agora = new Date("2026-11-27T12:00:00Z");
  it("sem link nunca envia", () => {
    const q = atualizarQualificacao(null, { assunto: "bpc_loas" });
    expect(decidirEnvioFormulario({ qualificacao: q, link: null, leadText: "oi", handoff: false }).acao).toBeNull();
  });
  it("envia uma vez depois de entender o assunto, e não reenvia", () => {
    let q = atualizarQualificacao(null, { assunto: "bpc_loas" });
    expect(decidirEnvioFormulario({ qualificacao: q, link: LINK, leadText: "BPC", handoff: false, agora }).acao).toBe("enviar");
    q = registrarEnvioFormulario(q, "enviar", agora);
    expect(q.formulario_enviado_em).toBeTruthy();
    expect(decidirEnvioFormulario({ qualificacao: q, link: LINK, leadText: "ok", handoff: false, agora: new Date(agora.getTime() + 3600_000) }).acao).toBeNull();
  });
  it("não envia na primeira mensagem sem assunto", () => {
    expect(decidirEnvioFormulario({ qualificacao: qual(), link: LINK, leadText: "oi", handoff: false }).acao).toBeNull();
  });
  it("lembrete só uma vez após 24h; reenvio se pedir", () => {
    let q = registrarEnvioFormulario(atualizarQualificacao(null, { assunto: "bpc_loas" }), "enviar", agora);
    const depois = new Date(agora.getTime() + 25 * 3600_000);
    expect(decidirEnvioFormulario({ qualificacao: q, link: LINK, leadText: "oi", handoff: false, agora: depois }).acao).toBe("lembrete");
    q = registrarEnvioFormulario(q, "lembrete", depois);
    expect(decidirEnvioFormulario({ qualificacao: q, link: LINK, leadText: "oi", handoff: false, agora: new Date(depois.getTime() + 48 * 3600_000) }).acao).toBeNull();
    expect(decidirEnvioFormulario({ qualificacao: q, link: LINK, leadText: "pode mandar o link de novo?", handoff: false, agora }).acao).toBe("reenviar");
  });
  it("lead que recusa não recebe mais link", () => {
    const q = atualizarQualificacao(null, { assunto: "bpc_loas" });
    const r = decidirEnvioFormulario({ qualificacao: q, link: LINK, leadText: "prefiro não preencher, pode ser por aqui", handoff: false });
    expect(r).toEqual({ acao: null, recusou: true });
  });
  it("não envia durante handoff nem se já preencheu", () => {
    const q = atualizarQualificacao(null, { assunto: "bpc_loas" });
    expect(decidirEnvioFormulario({ qualificacao: q, link: LINK, leadText: "x", handoff: true }).acao).toBeNull();
    expect(decidirEnvioFormulario({ qualificacao: { ...q, formulario_preenchido: true }, link: LINK, leadText: "manda o link", handoff: false }).acao).toBeNull();
  });
  it("formulário preenchido alimenta campos e não repete perguntas", () => {
    const q = atualizarQualificacao(
      { formulario_preenchido: true, formulario: { cidade: "Imperatriz", assunto: "BPC autismo", descricao: "BPC foi negado, tenho o laudo", melhor_horario: "manhã", resumo: ["Cidade: Imperatriz"] } },
      {},
    );
    expect(q.campos.cidade).toBe("Imperatriz");
    expect(q.campos.assunto).toBe("bpc_loas");
    expect(q.campos.situacao).toBe("negado");
    expect(q.campos.documentos?.laudo).toBe(true);
    expect(q.campos.contato_preferencia).toBe("manhã");
    expect(q.proximo_campo).not.toBe("cidade");
    expect(q.proximo_campo).not.toBe("assunto");
    const bloco = montarBlocoQualificacao({ qualificacao: q, handoff: { handoff: false, motivo: null }, primeiraResposta: false, formatoSaida: "texto", linkFormulario: LINK, acaoFormulario: "enviar" });
    expect(bloco).toContain("FORMULÁRIO JÁ PREENCHIDO");
    expect(bloco).not.toContain(LINK);
    expect(bloco).toContain("Imperatriz");
  });
  it("bloco só traz o link quando a ação manda enviar", () => {
    const q = atualizarQualificacao(null, { assunto: "bpc_loas" });
    const com = montarBlocoQualificacao({ qualificacao: q, handoff: { handoff: false, motivo: null }, primeiraResposta: false, formatoSaida: "texto", linkFormulario: LINK, acaoFormulario: "enviar" });
    const sem = montarBlocoQualificacao({ qualificacao: registrarEnvioFormulario(q, "enviar"), handoff: { handoff: false, motivo: null }, primeiraResposta: false, formatoSaida: "texto", linkFormulario: LINK, acaoFormulario: null });
    expect(com).toContain(LINK);
    expect(sem).not.toContain(LINK);
    expect(sem).toContain("NÃO envie novamente");
  });
  it("placeholder do prompt: troca pelo link ou remove a linha", () => {
    expect(PROMPT_PADRAO_QUALIFICACAO).toContain("{{LINK_FORMULARIO}}");
    expect(aplicarLinkFormulario(PROMPT_PADRAO_QUALIFICACAO, LINK)).toContain(LINK);
    expect(aplicarLinkFormulario(PROMPT_PADRAO_QUALIFICACAO, null)).not.toContain("{{LINK_FORMULARIO}}");
  });
  it("merge do estado preserva formulário gravado por outra função e outras chaves", () => {
    const q = atualizarQualificacao(null, { assunto: "bpc_loas" });
    const out = mesclarConversationState(
      { outra: 1, qualificacao: { formulario_preenchido: true, formulario: { cidade: "X" } } },
      registrarEnvioFormulario(q, "enviar"),
    ) as any;
    expect(out.outra).toBe(1);
    expect(out.qualificacao.formulario_preenchido).toBe(true);
    expect(out.qualificacao.formulario).toEqual({ cidade: "X" });
    expect(out.qualificacao.formulario_enviado_em).toBeTruthy();
    expect(lerQualificacao(out)?.formulario_preenchido).toBe(true);
  });
});

describe("CRM: a IA não move leads", () => {
  it("flag desligada", () => {
    expect(AUTO_MOVER_ETAPA).toBe(false);
  });
  it("patch de lead existente nunca contém etapa/status", () => {
    const q = atualizarQualificacao(null, { nome: "A", cidade: "B", assunto: "bpc_loas", situacao: "negado", urgencia: "alta" });
    for (const sinais of [detectarSinais("quero contratar"), detectarSinais("vou pensar"), detectarSinais("oi")]) {
      const patch = montarPatchLeadExistente({
        lead: { id: "1", pontuacao: 10, observacoes: "nota antiga" },
        qualificacao: q,
        sinais,
        handoff: decidirHandoff(q, "quero contratar"),
        conversationId: "c1",
      });
      expect(Object.keys(patch)).not.toContain("etapa");
      expect(Object.keys(patch)).not.toContain("status");
      expect(Object.keys(patch)).not.toContain("lead_status");
      expect(String(patch.observacoes)).toContain("nota antiga");
      expect(String(patch.observacoes)).toContain("IA sugere");
      expect(Number(patch.pontuacao)).toBeGreaterThanOrEqual(10);
    }
  });
  it("regravar observações substitui só o bloco da IA", () => {
    const q = atualizarQualificacao(null, { assunto: "bpc_loas" });
    const p1 = montarPatchLeadExistente({ lead: { id: "1", observacoes: "nota" }, qualificacao: q, sinais: detectarSinais("oi"), handoff: { handoff: false, motivo: null }, conversationId: "c" });
    const p2 = montarPatchLeadExistente({ lead: { id: "1", observacoes: String(p1.observacoes) }, qualificacao: q, sinais: detectarSinais("oi"), handoff: { handoff: false, motivo: null }, conversationId: "c" });
    expect((String(p2.observacoes).match(/\[QUALIFICACAO-IA\]/g) || []).length).toBe(1);
  });
  it("código das duas funções não atualiza etapa/status de lead existente", () => {
    const agent = readFileSync("supabase/functions/comercial-auto-agent/index.ts", "utf8");
    const qualify = readFileSync("supabase/functions/comercial-auto-qualify/index.ts", "utf8");
    for (const src of [agent, qualify]) {
      expect(src).not.toMatch(/(etapa|status|stage)\s*:\s*["']encaminhado_humano/);
      expect(src).not.toMatch(/lead_status\s*:/);
      expect(src).not.toMatch(/status:\s*cls\.status/);
    }
    // únicas escritas de etapa/status em crm_leads são na criação, com os valores iniciais
    for (const src of [agent, qualify]) {
      const etapas = [...src.matchAll(/\betapa:\s*([A-Za-z_."']+)/g)].map((m) => m[1]);
      expect(etapas.every((e) => e === "ETAPA_INICIAL_LEAD")).toBe(true);
    }
    expect(qualify).toMatch(/requireApprovedUser/);
  });
});
