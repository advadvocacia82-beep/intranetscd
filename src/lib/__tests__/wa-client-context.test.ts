import { describe, it, expect } from "vitest";
import {
  phoneIdentityKey,
  phoneIdentityKeys,
  matchClientsByPhone,
  decideIdentification,
  maskDocument,
  formatDatePtBR,
  formatClientContext,
  evaluateAiGate,
  shouldDispatchAtendimentoAi,
  shouldSendOutOfHours,
  isLockActive,
  isAllowedAudioHost,
  bytesToBase64,
  CONTEXT_MAX_CHARS,
} from "../../../supabase/functions/_shared/wa-client-context";

describe("telefone — chave de identidade", () => {
  it("equivale com/sem 55 e com/sem 9º dígito", () => {
    const k = phoneIdentityKey("85988887777");
    expect(k).toBe("8588887777");
    expect(phoneIdentityKey("+55 (85) 98888-7777")).toBe(k);
    expect(phoneIdentityKey("5585988887777")).toBe(k);
    expect(phoneIdentityKey("558588887777")).toBe(k);
    expect(phoneIdentityKey("(85) 8888-7777")).toBe(k);
  });
  it("DDD diferente com mesmos 8 finais NÃO é o mesmo número", () => {
    expect(phoneIdentityKey("85988887777")).not.toBe(phoneIdentityKey("11988887777"));
  });
  it("rejeita LID, curtos e vazios", () => {
    expect(phoneIdentityKey("123456789012345678")).toBeNull();
    expect(phoneIdentityKey("988887777")).toBeNull();
    expect(phoneIdentityKey("")).toBeNull();
    expect(phoneIdentityKey(null)).toBeNull();
  });
  it("campo com vários números gera várias chaves", () => {
    expect(phoneIdentityKeys("85 98888-7777 / 85 3222-1111")).toEqual(["8588887777", "8532221111"]);
  });
});

describe("identificação do cliente", () => {
  const a = { advbox_id: 1, name: "Maria", phone: "(85) 98888-7777" };
  const b = { advbox_id: 2, name: "João", phone: "11 98888-7777" };
  const c = { advbox_id: 3, name: "Maria Dup", phone: "5585988887777" };

  it("1 candidato => identificado", () => {
    const r = decideIdentification("5585988887777", [a, b]);
    expect(r.status).toBe("identified");
    if (r.status === "identified") expect(r.client.advbox_id).toBe(1);
  });
  it("mesmos 8 finais com DDD diferente NÃO casa", () => {
    expect(matchClientsByPhone("85988887777", [b])).toHaveLength(0);
    const r = decideIdentification("85988887777", [b]);
    expect(r).toMatchObject({ status: "unidentified", reason: "no_match" });
  });
  it("2+ candidatos => ambíguo, não identificado", () => {
    const r = decideIdentification("85988887777", [a, c]);
    expect(r).toMatchObject({ status: "unidentified", reason: "ambiguous", candidates: 2 });
  });
  it("mesmo advbox_id repetido conta uma vez", () => {
    expect(decideIdentification("85988887777", [a, { ...a }]).status).toBe("identified");
  });
  it("sem telefone válido => no_phone", () => {
    expect(decideIdentification("999", [a])).toMatchObject({ reason: "no_phone" });
  });
});

describe("formatação do contexto", () => {
  it("mascara documento (só 3 últimos) e não vaza CPF completo", () => {
    expect(maskDocument("123.456.789-01")).toBe("final 901");
    const txt = formatClientContext({
      client: { advbox_id: 1, name: "Maria", document: "123.456.789-01" },
      lawsuits: [], movements: [], tasks: [],
    });
    expect(txt).not.toContain("123.456.789-01");
    expect(txt).not.toContain("12345678901");
    expect(txt).toContain("final 901");
  });
  it("datas pt-BR e data pura não desloca o dia", () => {
    expect(formatDatePtBR("2026-03-05")).toBe("05/03/2026");
    expect(formatDatePtBR("2026-03-05T01:00:00Z")).toBe("04/03/2026"); // 22h em Fortaleza
    expect(formatDatePtBR(null)).toBe("-");
  });
  it("ordena por recência e respeita o limite de tamanho", () => {
    const movements = Array.from({ length: 60 }, (_, i) => ({
      date: `2026-01-${String((i % 28) + 1).padStart(2, "0")}`,
      text: `Movimentação número ${i} ` + "x".repeat(300),
    }));
    const lawsuits = Array.from({ length: 10 }, (_, i) => ({
      number: `000${i}`, area: "Previdenciário", last_movement_at: `2026-02-0${(i % 9) + 1}`,
    }));
    const txt = formatClientContext({
      client: { advbox_id: 1, name: "Maria", document: "11122233344" },
      lawsuits, movements, tasks: [{ title: "Juntar documento", date_deadline: "2026-05-01" }],
    });
    expect(txt.length).toBeLessThanOrEqual(CONTEXT_MAX_CHARS);
    expect(txt).toContain("PROCESSOS");
    expect(txt.indexOf("0008")).toBeLessThan(txt.indexOf("0000")); // mais recente primeiro
  });
  it("avisa quando não há dados", () => {
    const txt = formatClientContext({ client: { advbox_id: 1, name: "Ana" }, lawsuits: [], movements: [], tasks: [] });
    expect(txt).toContain("Não há processos");
  });
});

describe("gates da IA", () => {
  const optIn = { ai_opt_in: true };
  it("sem opt-in não responde (atendimento)", () => {
    expect(evaluateAiGate({ sector: "atendimento", conversationState: {}, aiDisabled: false })).toEqual({ allow: false, reason: "not_opted_in" });
    expect(evaluateAiGate({ sector: "atendimento", conversationState: null })).toEqual({ allow: false, reason: "not_opted_in" });
    expect(evaluateAiGate({ sector: "atendimento", conversationState: { ai_opt_in: "true" } })).toEqual({ allow: false, reason: "not_opted_in" });
  });
  it("com opt-in responde", () => {
    expect(evaluateAiGate({ sector: "atendimento", conversationState: optIn }).allow).toBe(true);
  });
  it("ai_disabled, grupo e needs_human bloqueiam", () => {
    expect(evaluateAiGate({ sector: "atendimento", conversationState: optIn, aiDisabled: true })).toEqual({ allow: false, reason: "ai_disabled" });
    expect(evaluateAiGate({ sector: "atendimento", conversationState: optIn, isGroup: true })).toEqual({ allow: false, reason: "group" });
    expect(evaluateAiGate({ sector: "atendimento", conversationState: { ...optIn, needs_human_attention: true } })).toEqual({ allow: false, reason: "needs_human" });
  });
  it("humano respondeu nos últimos 30 min bloqueia (só automático)", () => {
    const now = new Date("2026-06-01T15:00:00Z");
    expect(evaluateAiGate({ sector: "atendimento", conversationState: optIn, lastHumanReplyAt: "2026-06-01T14:40:00Z", now })).toEqual({ allow: false, reason: "human_recent" });
    expect(evaluateAiGate({ sector: "atendimento", conversationState: optIn, lastHumanReplyAt: "2026-06-01T14:20:00Z", now }).allow).toBe(true);
    expect(evaluateAiGate({ sector: "atendimento", conversationState: optIn, lastHumanReplyAt: "2026-06-01T14:40:00Z", now, automatic: false }).allow).toBe(true);
  });
  it("comercial mantém comportamento legado (sem exigir opt-in)", () => {
    expect(evaluateAiGate({ sector: "comercial", conversationState: {} }).allow).toBe(true);
  });
  it("dispatch do webhook: só cliente, não grupo, texto/áudio e com opt-in", () => {
    const base = { fromMe: false, isGroup: false, messageType: "text", aiDisabled: false, conversationState: optIn };
    expect(shouldDispatchAtendimentoAi(base)).toBe(true);
    expect(shouldDispatchAtendimentoAi({ ...base, messageType: "audio" })).toBe(true);
    expect(shouldDispatchAtendimentoAi({ ...base, messageType: "image" })).toBe(false);
    expect(shouldDispatchAtendimentoAi({ ...base, fromMe: true })).toBe(false);
    expect(shouldDispatchAtendimentoAi({ ...base, isGroup: true })).toBe(false);
    expect(shouldDispatchAtendimentoAi({ ...base, conversationState: {} })).toBe(false);
    expect(shouldDispatchAtendimentoAi({ ...base, aiDisabled: true })).toBe(false);
  });
});

describe("fora do horário, trava e áudio", () => {
  const now = new Date("2026-06-01T15:00:00Z");
  it("máximo uma mensagem fora do horário a cada 6h", () => {
    expect(shouldSendOutOfHours({}, now)).toBe(true);
    expect(shouldSendOutOfHours({ ai_out_of_hours_at: "2026-06-01T10:00:00Z" }, now)).toBe(false);
    expect(shouldSendOutOfHours({ ai_out_of_hours_at: "2026-06-01T08:59:00Z" }, now)).toBe(true);
  });
  it("trava ativa só até expirar", () => {
    expect(isLockActive({ ai_lock_until: "2026-06-01T15:00:30Z" }, now)).toBe(true);
    expect(isLockActive({ ai_lock_until: "2026-06-01T14:59:00Z" }, now)).toBe(false);
    expect(isLockActive({}, now)).toBe(false);
  });
  it("valida host do áudio (SSRF)", () => {
    expect(isAllowedAudioHost("https://api.z-api.io/x.ogg")).toBe(true);
    expect(isAllowedAudioHost("https://abc.supabase.co/storage/v1/object/a.ogg")).toBe(true);
    expect(isAllowedAudioHost("http://api.z-api.io/x.ogg")).toBe(false);
    expect(isAllowedAudioHost("https://evil.com/z-api.io")).toBe(false);
    expect(isAllowedAudioHost("https://z-api.io.evil.com/a")).toBe(false);
    expect(isAllowedAudioHost("https://169.254.169.254/latest")).toBe(false);
    expect(isAllowedAudioHost("not a url")).toBe(false);
  });
  it("base64 em chunks equivale ao btoa direto", () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 251);
    let bin = ""; for (const b of bytes) bin += String.fromCharCode(b);
    expect(bytesToBase64(bytes)).toBe(btoa(bin));
  });
});
