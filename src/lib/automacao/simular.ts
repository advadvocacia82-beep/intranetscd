/**
 * Simulação do caminho no desenho, só para conferência na tela.
 * NÃO chama a API do ADVBOX e não cria nada: apenas percorre o grafo
 * escolhendo sempre o primeiro resultado de cada bifurcação.
 */

import type { FlowGraph } from "@/types/automacao";
import { rotuloTipo } from "./graph";

export interface PassoSimulado {
  step_key: string;
  rotulo: string;
  /** Por qual saída o caminho seguiu a partir daqui. */
  seguiuPor?: string;
}

export interface Simulacao {
  passos: PassoSimulado[];
  /** Mensagem em linguagem simples sobre como a simulação terminou. */
  desfecho: string;
}

export function simularCaminho(graph: FlowGraph): Simulacao {
  const porKey = new Map(graph.nodes.map((n) => [n.step_key, n]));
  const inicio =
    graph.step_inicial ?? graph.nodes.find((n) => n.tipo === "gatilho")?.step_key ?? null;

  if (!inicio || !porKey.has(inicio)) {
    return { passos: [], desfecho: "O fluxo não tem um ponto de partida para simular." };
  }

  const passos: PassoSimulado[] = [];
  const visitados = new Set<string>();
  let atual: string | null = inicio;
  let desfecho = "";

  while (atual) {
    const node = porKey.get(atual);
    if (!node) {
      desfecho = "O caminho aponta para um bloco que não existe mais no desenho.";
      break;
    }
    if (visitados.has(atual)) {
      desfecho = "O caminho voltou para uma etapa já percorrida e a simulação foi interrompida.";
      break;
    }
    visitados.add(atual);

    const passo: PassoSimulado = {
      step_key: atual,
      rotulo: node.titulo?.trim() || rotuloTipo(node.tipo, node.config.evento),
    };
    passos.push(passo);

    if (node.tipo === "encerrar") {
      desfecho = "A simulação chegou ao fim do fluxo.";
      break;
    }

    if (node.tipo === "condicao") {
      passo.seguiuPor = "Sim";
      atual = node.config.caminho_verdadeiro ?? null;
    } else if (node.outcomes.length > 0) {
      const escolhido = node.outcomes[0];
      passo.seguiuPor = escolhido.rotulo || escolhido.outcome_key;
      atual = escolhido.proximo_step_key ?? null;
    } else {
      atual = node.proximo_step_key ?? null;
    }

    if (!atual && !desfecho) {
      desfecho = `A simulação parou em "${passo.rotulo}", porque essa etapa não aponta para nenhuma próxima.`;
    }
  }

  return { passos, desfecho };
}
