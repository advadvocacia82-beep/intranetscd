/**
 * Comparação entre duas versões de um fluxo, em linguagem natural.
 * Nada aqui altera dados: é só leitura para a tela de histórico de versões.
 */

import type { FlowGraph, FlowNode } from "@/types/automacao";

export interface MudancaVersao {
  tipo: "adicionada" | "removida" | "alterada";
  etapa: string;
  descricao: string;
  detalhes: string[];
}

function porChave(graph?: FlowGraph | null): Map<string, FlowNode> {
  const mapa = new Map<string, FlowNode>();
  (graph?.nodes ?? []).forEach((n) => mapa.set(n.step_key, n));
  return mapa;
}

function rotuloResponsavel(n: FlowNode): string {
  return n.config.responsavel_nome || (n.config.responsavel_advbox_user_id ? `ADVBOX #${n.config.responsavel_advbox_user_id}` : "sem responsável");
}

/** Lista o que mudou de `antes` para `depois`, em frases que qualquer pessoa entende. */
export function compararVersoes(antes?: FlowGraph | null, depois?: FlowGraph | null): MudancaVersao[] {
  const a = porChave(antes);
  const b = porChave(depois);
  const mudancas: MudancaVersao[] = [];

  b.forEach((novo, key) => {
    const velho = a.get(key);
    if (!velho) {
      mudancas.push({
        tipo: "adicionada",
        etapa: novo.titulo || key,
        descricao: `Etapa "${novo.titulo || key}" foi criada`,
        detalhes: [`Responsável: ${rotuloResponsavel(novo)}`],
      });
      return;
    }
    const detalhes: string[] = [];
    if (velho.titulo !== novo.titulo) detalhes.push(`Título: "${velho.titulo}" → "${novo.titulo}"`);
    if (rotuloResponsavel(velho) !== rotuloResponsavel(novo))
      detalhes.push(`Responsável: ${rotuloResponsavel(velho)} → ${rotuloResponsavel(novo)}`);
    if ((velho.config.prazo_interno_dias ?? null) !== (novo.config.prazo_interno_dias ?? null))
      detalhes.push(
        `Prazo interno: ${velho.config.prazo_interno_dias ?? "—"} → ${novo.config.prazo_interno_dias ?? "—"} dia(s)`,
      );
    if ((velho.config.prazo_final_dias ?? null) !== (novo.config.prazo_final_dias ?? null))
      detalhes.push(
        `Prazo final: ${velho.config.prazo_final_dias ?? "—"} → ${novo.config.prazo_final_dias ?? "—"} dia(s)`,
      );
    if ((velho.config.descricao ?? "") !== (novo.config.descricao ?? ""))
      detalhes.push("Texto da tarefa foi alterado");
    if ((velho.proximo_step_key ?? null) !== (novo.proximo_step_key ?? null))
      detalhes.push(`Próxima etapa: ${velho.proximo_step_key ?? "—"} → ${novo.proximo_step_key ?? "—"}`);

    const outAntes = velho.outcomes.map((o) => o.outcome_key).sort().join(", ");
    const outDepois = novo.outcomes.map((o) => o.outcome_key).sort().join(", ");
    if (outAntes !== outDepois)
      detalhes.push(`Resultados possíveis: ${outAntes || "—"} → ${outDepois || "—"}`);

    if (detalhes.length > 0) {
      mudancas.push({
        tipo: "alterada",
        etapa: novo.titulo || key,
        descricao: `Etapa "${novo.titulo || key}" foi alterada`,
        detalhes,
      });
    }
  });

  a.forEach((velho, key) => {
    if (!b.has(key)) {
      mudancas.push({
        tipo: "removida",
        etapa: velho.titulo || key,
        descricao: `Etapa "${velho.titulo || key}" foi removida`,
        detalhes: [],
      });
    }
  });

  if ((antes?.step_inicial ?? null) !== (depois?.step_inicial ?? null)) {
    mudancas.unshift({
      tipo: "alterada",
      etapa: "Início do fluxo",
      descricao: "A etapa inicial do fluxo mudou",
      detalhes: [`${antes?.step_inicial ?? "—"} → ${depois?.step_inicial ?? "—"}`],
    });
  }

  return mudancas;
}
