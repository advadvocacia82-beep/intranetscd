/**
 * Manipulação do grafo de um fluxo (formato de `flow_versions.graph`).
 *
 * Regra de projeto: as arestas são SEMPRE derivadas dos nós
 * (`proximo_step_key`, `outcomes[].proximo_step_key`, caminhos da condição).
 * Isso evita o clássico problema de arestas órfãs apontando para blocos que não existem mais.
 */

import type {
  FlowEdge,
  FlowGraph,
  FlowNode,
  FlowNodeConfig,
  FlowOutcome,
  FlowStepTipo,
} from "@/types/automacao";

// ─────────────────────────────────────────────────────────────
// Metadados dos tipos de bloco
// ─────────────────────────────────────────────────────────────

export interface BlocoMeta {
  tipo: FlowStepTipo;
  /** Subtipo, quando o mesmo tipo de banco atende a mais de um bloco da paleta. */
  evento?: "processo_criado" | "tarefa_concluida";
  grupo: "Gatilhos" | "Tarefas" | "Decisões" | "Controle";
  rotulo: string;
  descricao: string;
  /** Nome do ícone em lucide-react. */
  icone: string;
}

export const BLOCOS_DISPONIVEIS: BlocoMeta[] = [
  {
    tipo: "gatilho",
    evento: "processo_criado",
    grupo: "Gatilhos",
    rotulo: "Processo ADVBOX criado",
    descricao: "O fluxo começa quando um processo novo aparece no ADVBOX.",
    icone: "FolderPlus",
  },
  {
    tipo: "gatilho",
    evento: "tarefa_concluida",
    grupo: "Gatilhos",
    rotulo: "Tarefa ADVBOX concluída",
    descricao: "O fluxo começa quando uma tarefa é concluída no ADVBOX.",
    icone: "CheckCheck",
  },
  {
    tipo: "criar_tarefa",
    grupo: "Tarefas",
    rotulo: "Criar tarefa ADVBOX",
    descricao: "Cria uma tarefa para um colaborador, com prazo e descrição.",
    icone: "ListPlus",
  },
  {
    tipo: "condicao",
    grupo: "Decisões",
    rotulo: "Condição",
    descricao: "Segue por um caminho quando a regra é verdadeira e por outro quando é falsa.",
    icone: "GitCompare",
  },
  {
    tipo: "ramificacao",
    grupo: "Decisões",
    rotulo: "Ramificação",
    descricao: "Abre vários caminhos com nomes, um para cada situação prevista.",
    icone: "GitBranch",
  },
  {
    tipo: "aguardar_conclusao",
    grupo: "Controle",
    rotulo: "Aguardar conclusão",
    descricao: "Espera a tarefa anterior ser concluída antes de seguir.",
    icone: "Hourglass",
  },
  {
    tipo: "encerrar",
    grupo: "Controle",
    rotulo: "Encerrar fluxo",
    descricao: "Finaliza a automação deste processo.",
    icone: "CircleStop",
  },
];

/** Ícone do bloco a partir do tipo (e do evento, no caso dos gatilhos). */
export function iconeDoTipo(tipo: FlowStepTipo, evento?: string): string {
  const achado = BLOCOS_DISPONIVEIS.find(
    (b) => b.tipo === tipo && (!b.evento || !evento || b.evento === evento),
  );
  return achado?.icone ?? "Square";
}

export const GRUPOS_BLOCOS: BlocoMeta["grupo"][] = ["Gatilhos", "Tarefas", "Decisões", "Controle"];

/** Tipos de bloco que aceitam lista de resultados esperados. */
export function aceitaResultados(tipo: FlowStepTipo): boolean {
  return tipo === "criar_tarefa" || tipo === "aguardar_conclusao" || tipo === "ramificacao";
}

export function rotuloTipo(tipo: FlowStepTipo, evento?: string): string {
  if (tipo === "gatilho") {
    return evento === "tarefa_concluida" ? "Tarefa ADVBOX concluída" : "Processo ADVBOX criado";
  }
  return BLOCOS_DISPONIVEIS.find((b) => b.tipo === tipo)?.rotulo ?? tipo;
}

// ─────────────────────────────────────────────────────────────
// Criação e edição
// ─────────────────────────────────────────────────────────────

export function criarGraphVazio(): FlowGraph {
  return { versao_formato: 1, step_inicial: null, nodes: [], edges: [] };
}

/** Garante que um grafo lido do banco tenha todos os campos esperados. */
export function normalizarGraph(bruto: unknown): FlowGraph {
  const g = (bruto ?? {}) as Partial<FlowGraph>;
  const nodes: FlowNode[] = Array.isArray(g.nodes)
    ? g.nodes.map((n, i) => ({
        step_key: String((n as FlowNode)?.step_key ?? `bloco_${i + 1}`),
        tipo: ((n as FlowNode)?.tipo ?? "criar_tarefa") as FlowStepTipo,
        titulo: String((n as FlowNode)?.titulo ?? ""),
        ordem: Number((n as FlowNode)?.ordem ?? i),
        proximo_step_key: (n as FlowNode)?.proximo_step_key ?? null,
        config: ((n as FlowNode)?.config ?? {}) as FlowNodeConfig,
        outcomes: Array.isArray((n as FlowNode)?.outcomes)
          ? (n as FlowNode).outcomes.map((o, j) => ({
              outcome_key: String(o?.outcome_key ?? `resultado_${j + 1}`),
              rotulo: String(o?.rotulo ?? ""),
              sinonimos: Array.isArray(o?.sinonimos) ? o.sinonimos : [],
              exemplos: Array.isArray(o?.exemplos) ? o.exemplos : [],
              proximo_step_key: o?.proximo_step_key ?? null,
              ordem: Number(o?.ordem ?? j),
            }))
          : [],
      }))
    : [];
  const step_inicial =
    g.step_inicial ?? nodes.find((n) => n.tipo === "gatilho")?.step_key ?? null;
  return { versao_formato: 1, step_inicial, nodes, edges: derivarEdges(nodes) };
}

function slugTipo(tipo: FlowStepTipo): string {
  switch (tipo) {
    case "gatilho":
      return "gatilho";
    case "criar_tarefa":
      return "tarefa";
    case "aguardar_conclusao":
      return "aguardar";
    case "condicao":
      return "condicao";
    case "ramificacao":
      return "ramificacao";
    case "encerrar":
      return "encerrar";
    default:
      return "bloco";
  }
}

export function novoStepKey(tipo: FlowStepTipo, nodes: FlowNode[]): string {
  const base = slugTipo(tipo);
  const usados = new Set(nodes.map((n) => n.step_key));
  let i = 1;
  while (usados.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

function configPadrao(meta: BlocoMeta): FlowNodeConfig {
  switch (meta.tipo) {
    case "gatilho":
      return { evento: meta.evento ?? "processo_criado" };
    case "criar_tarefa":
      return {
        advbox_task_type_id: null,
        advbox_task_nome: null,
        responsavel_modo: "colaborador",
        responsavel_advbox_user_id: null,
        responsavel_nome: null,
        prazo_interno_dias: 5,
        prazo_final_dias: 10,
        prioridade: "normal",
        descricao: "",
      };
    case "aguardar_conclusao":
      return { dias_alerta: 3, acao_se_estourar: "abrir_excecao" };
    case "condicao":
      return {
        campo: "",
        operador: "igual",
        valor: "",
        caminho_verdadeiro: null,
        caminho_falso: null,
      };
    case "encerrar":
      return { motivo: "" };
    default:
      return {};
  }
}

/**
 * Adiciona um bloco. Quando existe um bloco final sem próxima etapa, liga
 * automaticamente nele — assim a Dra. Sueli monta o fluxo só clicando.
 */
export function adicionarNode(
  graph: FlowGraph,
  meta: BlocoMeta,
  opts?: { ligarDe?: string | null },
): { graph: FlowGraph; step_key: string } {
  const step_key = novoStepKey(meta.tipo, graph.nodes);
  const node: FlowNode = {
    step_key,
    tipo: meta.tipo,
    titulo: meta.tipo === "gatilho" ? meta.rotulo : "",
    ordem: graph.nodes.length,
    proximo_step_key: null,
    config: configPadrao(meta),
    outcomes: [],
  };

  let nodes = [...graph.nodes, node];

  const origem =
    opts?.ligarDe !== undefined ? opts.ligarDe : ultimoNodeLivre(graph)?.step_key ?? null;

  if (origem && origem !== step_key) {
    nodes = nodes.map((n) =>
      n.step_key === origem && podeTerSequencia(n) && !n.proximo_step_key
        ? { ...n, proximo_step_key: step_key }
        : n,
    );
  }

  const step_inicial =
    graph.step_inicial ?? (meta.tipo === "gatilho" ? step_key : graph.step_inicial);

  return { graph: { ...graph, nodes, step_inicial, edges: derivarEdges(nodes) }, step_key };
}

/** Blocos que têm caminho único de saída (não ramificam). */
export function podeTerSequencia(node: FlowNode): boolean {
  if (node.tipo === "encerrar" || node.tipo === "condicao" || node.tipo === "ramificacao") {
    return false;
  }
  // criar_tarefa e aguardar_conclusao só usam sequência quando não têm resultados
  if (aceitaResultados(node.tipo) && node.outcomes.length > 0) return false;
  return true;
}

/** Último bloco do grafo que ainda pode receber uma próxima etapa. */
export function ultimoNodeLivre(graph: FlowGraph): FlowNode | null {
  for (let i = graph.nodes.length - 1; i >= 0; i--) {
    const n = graph.nodes[i];
    if (podeTerSequencia(n) && !n.proximo_step_key) return n;
  }
  return null;
}

export function atualizarNode(
  graph: FlowGraph,
  step_key: string,
  patch: Partial<Omit<FlowNode, "step_key">>,
): FlowGraph {
  const nodes = graph.nodes.map((n) => (n.step_key === step_key ? { ...n, ...patch } : n));
  return { ...graph, nodes, edges: derivarEdges(nodes) };
}

export function atualizarConfig(
  graph: FlowGraph,
  step_key: string,
  patch: Partial<FlowNodeConfig>,
): FlowGraph {
  const nodes = graph.nodes.map((n) =>
    n.step_key === step_key ? { ...n, config: { ...n.config, ...patch } } : n,
  );
  return { ...graph, nodes, edges: derivarEdges(nodes) };
}

/** Remove o bloco e limpa toda referência a ele. */
export function removerNode(graph: FlowGraph, step_key: string): FlowGraph {
  const limpa = (v: string | null | undefined) => (v === step_key ? null : v ?? null);
  const nodes = graph.nodes
    .filter((n) => n.step_key !== step_key)
    .map((n) => ({
      ...n,
      proximo_step_key: limpa(n.proximo_step_key),
      config: {
        ...n.config,
        caminho_verdadeiro: limpa(n.config.caminho_verdadeiro),
        caminho_falso: limpa(n.config.caminho_falso),
      },
      outcomes: n.outcomes.map((o) => ({ ...o, proximo_step_key: limpa(o.proximo_step_key) })),
    }));
  const step_inicial =
    graph.step_inicial === step_key
      ? nodes.find((n) => n.tipo === "gatilho")?.step_key ?? null
      : graph.step_inicial;
  return { ...graph, nodes, step_inicial, edges: derivarEdges(nodes) };
}

export function novoOutcome(existentes: FlowOutcome[]): FlowOutcome {
  const usados = new Set(existentes.map((o) => o.outcome_key));
  let i = existentes.length + 1;
  while (usados.has(`resultado_${i}`)) i++;
  return {
    outcome_key: `resultado_${i}`,
    rotulo: "",
    sinonimos: [],
    exemplos: [],
    proximo_step_key: null,
    ordem: existentes.length,
  };
}

/** Transforma um rótulo em chave interna estável (sem acento, maiúsculo com _). */
export function chaveDeRotulo(rotulo: string): string {
  const base = rotulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base || "RESULTADO";
}

// ─────────────────────────────────────────────────────────────
// Arestas derivadas
// ─────────────────────────────────────────────────────────────

export function derivarEdges(nodes: FlowNode[]): FlowEdge[] {
  const existe = new Set(nodes.map((n) => n.step_key));
  const edges: FlowEdge[] = [];

  for (const n of nodes) {
    if (n.proximo_step_key && existe.has(n.proximo_step_key)) {
      edges.push({ de: n.step_key, para: n.proximo_step_key, tipo: "sequencia" });
    }
    for (const o of n.outcomes) {
      if (o.proximo_step_key && existe.has(o.proximo_step_key)) {
        edges.push({
          de: n.step_key,
          para: o.proximo_step_key,
          rotulo: o.rotulo || o.outcome_key,
          tipo: "resultado",
        });
      }
    }
    if (n.tipo === "condicao") {
      const v = n.config.caminho_verdadeiro;
      const f = n.config.caminho_falso;
      if (v && existe.has(v)) edges.push({ de: n.step_key, para: v, rotulo: "Sim", tipo: "verdadeiro" });
      if (f && existe.has(f)) edges.push({ de: n.step_key, para: f, rotulo: "Não", tipo: "falso" });
    }
  }
  return edges;
}

// ─────────────────────────────────────────────────────────────
// Layout automático vertical
// ─────────────────────────────────────────────────────────────

export const NODE_W = 240;
export const NODE_H = 96;
export const GAP_X = 36;
export const GAP_Y = 76;
const PAD = 40;

export interface LayoutResultado {
  posicoes: Record<string, { x: number; y: number }>;
  /** Arestas já resolvidas, para o canvas desenhar as setas sem recalcular. */
  edges: FlowEdge[];
  largura: number;
  altura: number;
}

/**
 * Layout em camadas de cima para baixo. A Dra. Sueli não precisa arrastar nada:
 * a profundidade vem do caminho mais longo até o bloco e cada linha é centralizada.
 */
export function layoutVertical(graph: FlowGraph): LayoutResultado {
  const nodes = graph.nodes;
  const posicoes: Record<string, { x: number; y: number }> = {};
  if (nodes.length === 0) return { posicoes, edges: [], largura: PAD * 2, altura: PAD * 2 };

  const edges = graph.edges.length ? graph.edges : derivarEdges(nodes);
  const filhos = new Map<string, string[]>();
  const grauEntrada = new Map<string, number>();
  nodes.forEach((n) => {
    filhos.set(n.step_key, []);
    grauEntrada.set(n.step_key, 0);
  });
  edges.forEach((e) => {
    filhos.get(e.de)?.push(e.para);
    grauEntrada.set(e.para, (grauEntrada.get(e.para) ?? 0) + 1);
  });

  // profundidade = caminho mais longo, com trava contra ciclo
  const depth = new Map<string, number>();
  const inicio =
    graph.step_inicial && nodes.some((n) => n.step_key === graph.step_inicial)
      ? [graph.step_inicial]
      : [];
  const raizes = [
    ...inicio,
    ...nodes.filter((n) => (grauEntrada.get(n.step_key) ?? 0) === 0).map((n) => n.step_key),
  ];
  nodes.forEach((n) => depth.set(n.step_key, 0));
  const fila: string[] = [...new Set(raizes.length ? raizes : [nodes[0].step_key])];
  let guarda = nodes.length * (edges.length + 1) + nodes.length;
  while (fila.length && guarda-- > 0) {
    const atual = fila.shift()!;
    const d = depth.get(atual) ?? 0;
    for (const f of filhos.get(atual) ?? []) {
      if ((depth.get(f) ?? 0) < d + 1) {
        depth.set(f, d + 1);
        fila.push(f);
      }
    }
  }

  // agrupa por camada, ordenando pela posição do pai para as setas não se cruzarem
  const maxDepth = Math.max(...nodes.map((n) => depth.get(n.step_key) ?? 0));
  const ordemNaLinha = new Map<string, number>();
  const linhas: string[][] = [];
  for (let d = 0; d <= maxDepth; d++) {
    const daLinha = nodes
      .filter((n) => (depth.get(n.step_key) ?? 0) === d)
      .map((n) => {
        const pais = edges.filter((e) => e.para === n.step_key).map((e) => e.de);
        const refs = pais.map((p) => ordemNaLinha.get(p) ?? 0);
        const ref = refs.length ? refs.reduce((a, b) => a + b, 0) / refs.length : n.ordem;
        return { key: n.step_key, ref, ordem: n.ordem };
      })
      .sort((a, b) => a.ref - b.ref || a.ordem - b.ordem)
      .map((x) => x.key);
    daLinha.forEach((k, i) => ordemNaLinha.set(k, i));
    linhas.push(daLinha);
  }

  const maiorLinha = Math.max(...linhas.map((l) => l.length), 1);
  const largura = maiorLinha * NODE_W + (maiorLinha - 1) * GAP_X + PAD * 2;

  linhas.forEach((linha, d) => {
    const total = linha.length * NODE_W + (linha.length - 1) * GAP_X;
    const inicioX = (largura - total) / 2;
    linha.forEach((key, i) => {
      posicoes[key] = { x: inicioX + i * (NODE_W + GAP_X), y: PAD + d * (NODE_H + GAP_Y) };
    });
  });

  const altura = PAD * 2 + (maxDepth + 1) * NODE_H + maxDepth * GAP_Y;
  return { posicoes, edges, largura, altura };
}

/** Blocos alcançáveis a partir do gatilho. */
export function alcancaveis(graph: FlowGraph): Set<string> {
  const edges = graph.edges.length ? graph.edges : derivarEdges(graph.nodes);
  const visitados = new Set<string>();
  const raiz = graph.step_inicial ?? graph.nodes.find((n) => n.tipo === "gatilho")?.step_key;
  if (!raiz) return visitados;
  const pilha = [raiz];
  while (pilha.length) {
    const atual = pilha.pop()!;
    if (visitados.has(atual)) continue;
    visitados.add(atual);
    edges.filter((e) => e.de === atual).forEach((e) => pilha.push(e.para));
  }
  return visitados;
}

/** Todas as saídas de um bloco (para simulação e validação). */
export function saidasDoNode(graph: FlowGraph, step_key: string): FlowEdge[] {
  const edges = graph.edges.length ? graph.edges : derivarEdges(graph.nodes);
  return edges.filter((e) => e.de === step_key);
}
