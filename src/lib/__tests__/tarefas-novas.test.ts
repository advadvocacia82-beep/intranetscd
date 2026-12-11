import { describe, expect, it, vi } from "vitest";
import { avisarNovasAposColeta, novaAvisavel } from "../../../supabase/functions/_shared/tarefas-novas";

const agora = Date.parse("2026-12-12T23:00:00-03:00");
const desde = "2026-12-12T22:00:00-03:00";
const tarefa = { id: "nova", task: "Preparar petição", status: "pending", primeira_vez_vista_em: "2026-12-12T22:59:00-03:00" };
describe("aviso ao detectar uma nova tarefa", () => {
  it("inclui tarefa sem prazo, mesmo à noite no sábado", () => {
    expect(novaAvisavel(tarefa, desde, agora)).toBe(true);
  });
  it("não avisa o estoque anterior à ativação", () => {
    expect(novaAvisavel({ ...tarefa, primeira_vez_vista_em: desde }, desde, agora)).toBe(false);
    expect(novaAvisavel(tarefa, null, agora)).toBe(false);
  });
  it("não trata comentários ou tarefas concluídas como novas tarefas", () => {
    expect(novaAvisavel({ ...tarefa, task: "COMENTÁRIO" }, desde, agora)).toBe(false);
    expect(novaAvisavel({ ...tarefa, status: "completed" }, desde, agora)).toBe(false);
  });
  const banco = (config: object) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: config }) }) }) }) });
  it("não aciona envio enquanto os avisos estiverem desligados", async () => {
    const enviar = vi.fn();
    await avisarNovasAposColeta(banco({ ativo: false, aviso_nova: true }), "https://teste.invalid", "credencial-de-teste", enviar);
    expect(enviar).not.toHaveBeenCalled();
  });
  it("acorda somente o aviso de novas tarefas depois da coleta", async () => {
    const enviar = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    await avisarNovasAposColeta(banco({ ativo: true, aviso_nova: true }), "https://teste.invalid", "credencial-de-teste", enviar);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(JSON.parse(enviar.mock.calls[0][1].body)).toEqual({ acao: "nova_detectada" });
  });
});