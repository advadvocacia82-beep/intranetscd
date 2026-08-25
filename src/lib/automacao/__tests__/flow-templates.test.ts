import { describe, expect, it } from "vitest";
import { FLOW_TEMPLATES } from "@/data/flow-templates";
import { normalizarGraph } from "@/lib/automacao/graph";
import { podePublicar, validarFluxo } from "@/lib/automacao/validacao";
import { papeisDoModelo } from "@/hooks/useFlowTemplates";

describe("biblioteca de modelos de fluxo", () => {
  it("traz os 16 modelos padrão", () => {
    expect(FLOW_TEMPLATES).toHaveLength(16);
    expect(new Set(FLOW_TEMPLATES.map((t) => t.id)).size).toBe(16);
  });

  FLOW_TEMPLATES.forEach((t) => {
    describe(t.id, () => {
      const graph = normalizarGraph(t.graph);
      const problemas = validarFluxo(graph);

      it("passa na validação do publicador", () => {
        expect(problemas.filter((p) => p.nivel === "erro").map((p) => p.mensagem)).toEqual([]);
        expect(podePublicar(problemas)).toBe(true);
      });

      it("não fixa pessoa nenhuma: só papéis", () => {
        const comPessoa = graph.nodes.filter((n) => n.config.responsavel_advbox_user_id);
        expect(comPessoa).toEqual([]);
        expect(papeisDoModelo(t).length).toBeGreaterThan(0);
      });

      it("cada resultado tem pelo menos 5 frases de exemplo para a IA", () => {
        graph.nodes.forEach((n) =>
          n.outcomes.forEach((o) => {
            expect((o.exemplos ?? []).length, `${n.step_key}/${o.outcome_key}`).toBeGreaterThanOrEqual(5);
          }),
        );
      });
    });
  });
});
