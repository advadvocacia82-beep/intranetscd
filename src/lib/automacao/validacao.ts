/**
 * Validação de um fluxo antes de publicar.
 *
 * As mensagens são escritas em português direto, sem jargão técnico:
 * quem lê é a Dra. Sueli, não um desenvolvedor.
 */

import type { FlowGraph, FlowNode } from "@/types/automacao";
import { aceitaResultados, alcancaveis, derivarEdges, rotuloTipo } from "./graph";
import { variaveisInvalidas } from "./variaveis";

export type NivelProblema = "erro" | "aviso";

export interface ProblemaValidacao {
  nivel: NivelProblema;
  mensagem: string;
  /** Bloco relacionado, quando o problema é de um bloco específico. */
  step_key?: string;
  comoResolver: string;
}

export function nomeDoBloco(node: FlowNode): string {
  return node.titulo?.trim() || rotuloTipo(node.tipo, node.config.evento);
}

/**
 * Problemas de configuração de UM bloco — usado também para marcar o aviso
 * amarelo no canvas, sem precisar rodar a validação inteira.
 */
export function problemasDoBloco(node: FlowNode): string[] {
  const p: string[] = [];

  if (node.tipo === "criar_tarefa") {
    if (!node.titulo?.trim()) p.push("Falta o nome da tarefa.");
    if (node.config.responsavel_modo === "colaborador" && !node.config.responsavel_advbox_user_id) {
      p.push("Falta escolher o colaborador responsável.");
    }
    if (!node.config.prazo_interno_dias || node.config.prazo_interno_dias < 1) {
      p.push("Falta o prazo interno em dias.");
    }
    if (!node.config.prazo_final_dias || node.config.prazo_final_dias < 1) {
      p.push("Falta o prazo final em dias.");
    }
    if (
      node.config.prazo_interno_dias &&
      node.config.prazo_final_dias &&
      node.config.prazo_interno_dias > node.config.prazo_final_dias
    ) {
      p.push("O prazo interno não pode ser maior que o prazo final.");
    }
    const invalidas = variaveisInvalidas(node.config.descricao ?? "");
    invalidas.forEach((v) => p.push(`A descrição usa a variável {{${v}}}, que não existe.`));
  }

  if (node.tipo === "condicao") {
    if (!node.config.campo) p.push("Falta escolher o que será verificado.");
    if (
      !["preenchido", "vazio"].includes(node.config.operador ?? "") &&
      !String(node.config.valor ?? "").trim()
    ) {
      p.push("Falta informar o valor da comparação.");
    }
    if (!node.config.caminho_verdadeiro) p.push("Falta definir o caminho para quando for Sim.");
    if (!node.config.caminho_falso) p.push("Falta definir o caminho para quando for Não.");
  }

  if (node.tipo === "ramificacao" && node.outcomes.length < 2) {
    p.push("Uma ramificação precisa de pelo menos dois caminhos.");
  }

  if (node.tipo === "aguardar_conclusao") {
    if (!node.config.dias_alerta || node.config.dias_alerta < 1) {
      p.push("Falta o prazo de alerta em dias.");
    }
  }

  if (node.tipo === "encerrar" && !String(node.config.motivo ?? "").trim()) {
    p.push("Falta o motivo do encerramento.");
  }

  if (aceitaResultados(node.tipo)) {
    node.outcomes.forEach((o, i) => {
      if (!o.rotulo.trim()) p.push(`O resultado ${i + 1} está sem nome.`);
      if (!o.proximo_step_key) {
        p.push(`O resultado "${o.rotulo || i + 1}" não aponta para uma próxima etapa.`);
      }
    });
  }

  // bloco de caminho único que não leva a lugar nenhum
  const semSaida =
    node.tipo !== "encerrar" &&
    node.tipo !== "condicao" &&
    node.tipo !== "ramificacao" &&
    node.outcomes.length === 0 &&
    !node.proximo_step_key;
  if (semSaida) p.push("Este bloco não leva a nenhuma próxima etapa.");

  return p;
}

export function blocoIncompleto(node: FlowNode): boolean {
  return problemasDoBloco(node).length > 0;
}

/**
 * Blocos que fazem o fluxo VOLTAR ATRÁS — ou seja, que apontam para uma etapa
 * que já passou no mesmo caminho (aresta de retorno) ou para si mesmos.
 * São estes que precisam de limite de repetições.
 */
export function nosQueVoltamAtras(graph: FlowGraph): Set<string> {
  const edges = graph.edges.length ? graph.edges : derivarEdges(graph.nodes);
  const adj = new Map<string, string[]>();
  graph.nodes.forEach((n) => adj.set(n.step_key, []));
  edges.forEach((e) => adj.get(e.de)?.push(e.para));

  const voltam = new Set<string>();
  const emPilha = new Set<string>();
  const visitado = new Set<string>();

  const dfs = (atual: string) => {
    visitado.add(atual);
    emPilha.add(atual);
    for (const prox of adj.get(atual) ?? []) {
      if (emPilha.has(prox)) voltam.add(atual);
      else if (!visitado.has(prox)) dfs(prox);
    }
    emPilha.delete(atual);
  };
  const inicio = graph.step_inicial ?? graph.nodes.find((n) => n.tipo === "gatilho")?.step_key;
  if (inicio) dfs(inicio);
  graph.nodes.forEach((n) => {
    if (!visitado.has(n.step_key)) dfs(n.step_key);
  });
  return voltam;
}



/** Encontra ciclos que não têm nenhuma saída para fora do próprio ciclo. */

function ciclosSemSaida(graph: FlowGraph): string[][] {
  const edges = graph.edges.length ? graph.edges : derivarEdges(graph.nodes);
  const adj = new Map<string, string[]>();
  graph.nodes.forEach((n) => adj.set(n.step_key, []));
  edges.forEach((e) => adj.get(e.de)?.push(e.para));

  const ciclos: string[][] = [];
  const emPilha = new Set<string>();
  const visitado = new Set<string>();
  const caminho: string[] = [];

  const dfs = (atual: string) => {
    visitado.add(atual);
    emPilha.add(atual);
    caminho.push(atual);
    for (const prox of adj.get(atual) ?? []) {
      if (emPilha.has(prox)) {
        const i = caminho.indexOf(prox);
        if (i >= 0) ciclos.push(caminho.slice(i));
      } else if (!visitado.has(prox)) {
        dfs(prox);
      }
    }
    emPilha.delete(atual);
    caminho.pop();
  };
  graph.nodes.forEach((n) => {
    if (!visitado.has(n.step_key)) dfs(n.step_key);
  });

  // mantém só os ciclos de onde não se consegue sair
  return ciclos.filter((ciclo) => {
    const dentro = new Set(ciclo);
    return !ciclo.some((k) => (adj.get(k) ?? []).some((p) => !dentro.has(p)));
  });
}

export function validarFluxo(graph: FlowGraph): ProblemaValidacao[] {
  const problemas: ProblemaValidacao[] = [];
  const nodes = graph.nodes;

  if (nodes.length === 0) {
    problemas.push({
      nivel: "erro",
      mensagem: "O fluxo está vazio.",
      comoResolver: "Adicione pelo menos um gatilho e uma tarefa usando os blocos da esquerda.",
    });
    return problemas;
  }

  // 1) gatilho
  const gatilhos = nodes.filter((n) => n.tipo === "gatilho");
  if (gatilhos.length === 0) {
    problemas.push({
      nivel: "erro",
      mensagem: "O fluxo não tem um ponto de partida.",
      comoResolver: 'Adicione o bloco "Processo ADVBOX criado" ou "Tarefa ADVBOX concluída".',
    });
  }
  if (gatilhos.length > 1) {
    problemas.push({
      nivel: "erro",
      mensagem: "O fluxo tem mais de um ponto de partida.",
      comoResolver: "Deixe apenas um bloco de gatilho e remova os outros.",
    });
  }

  // 2) configuração de cada bloco
  nodes.forEach((n) => {
    problemasDoBloco(n).forEach((msg) => {
      problemas.push({
        nivel: "erro",
        mensagem: `${nomeDoBloco(n)}: ${msg}`,
        step_key: n.step_key,
        comoResolver: "Clique no bloco no desenho e complete a configuração no painel da direita.",
      });
    });
  });

  // 3) blocos órfãos (sem ninguém apontando para eles)
  const edges = graph.edges.length ? graph.edges : derivarEdges(nodes);
  const comEntrada = new Set(edges.map((e) => e.para));
  nodes
    .filter((n) => n.tipo !== "gatilho" && !comEntrada.has(n.step_key))
    .forEach((n) => {
      problemas.push({
        nivel: "erro",
        mensagem: `${nomeDoBloco(n)} está solto no desenho: nenhum bloco leva até ele.`,
        step_key: n.step_key,
        comoResolver:
          "Ligue um bloco anterior a ele (pelo campo de próxima etapa) ou remova o bloco.",
      });
    });

  // 4) blocos inalcançáveis a partir do gatilho
  if (gatilhos.length === 1) {
    const alcance = alcancaveis(graph);
    nodes
      .filter((n) => !alcance.has(n.step_key) && comEntrada.has(n.step_key))
      .forEach((n) => {
        problemas.push({
          nivel: "aviso",
          mensagem: `${nomeDoBloco(n)} nunca será executado: não existe caminho do início até ele.`,
          step_key: n.step_key,
          comoResolver: "Refaça as ligações para que o caminho comece no gatilho.",
        });
      });

    // 5) precisa existir caminho até Encerrar
    const chegaAoFim = nodes.some((n) => n.tipo === "encerrar" && alcance.has(n.step_key));
    if (!chegaAoFim) {
      problemas.push({
        nivel: "erro",
        mensagem: "Nenhum caminho do fluxo chega ao fim.",
        comoResolver:
          'Adicione o bloco "Encerrar fluxo" e ligue os caminhos finais a ele, para o processo não ficar preso na automação.',
      });
    }
  }

  // 6) ciclo infinito
  ciclosSemSaida(graph).forEach((ciclo) => {
    const nomes = ciclo
      .map((k) => nodes.find((n) => n.step_key === k))
      .filter(Boolean)
      .map((n) => nomeDoBloco(n as FlowNode))
      .join(" → ");
    problemas.push({
      nivel: "erro",
      mensagem: `Existe um caminho que volta para si mesmo sem nunca terminar: ${nomes}.`,
      step_key: ciclo[0],
      comoResolver:
        'Acrescente uma condição de saída nesse trecho ou ligue um dos blocos ao "Encerrar fluxo".',
    });
  });

  // 7) etapa que volta atrás precisa de limite de repetições
  const ciclo = nosQueVoltamAtras(graph);
  nodes
    .filter((n) => ciclo.has(n.step_key) && n.tipo === "criar_tarefa")
    .filter((n) => !n.config.limite_ciclos || n.config.limite_ciclos < 1)
    .forEach((n) => {
      problemas.push({
        nivel: "erro",
        mensagem: `${nomeDoBloco(n)} faz o fluxo voltar atrás e está sem limite de repetições.`,
        step_key: n.step_key,
        comoResolver:
          'Informe quantas vezes esta etapa pode se repetir (sugestão: 3). Ao estourar, o fluxo abre a pendência "Limite de repetições atingido" em vez de rodar para sempre.',
      });
    });

  return problemas;

}

export function podePublicar(problemas: ProblemaValidacao[]): boolean {
  return !problemas.some((p) => p.nivel === "erro");
}
