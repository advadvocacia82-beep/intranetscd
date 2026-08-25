/**
 * Gera os arquivos JSON dos modelos em src/data/flow-templates/
 * e valida cada um com as mesmas regras do publicador.
 *
 * Uso: node scripts/flow-templates/gerar.mjs
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { TEMPLATES } from "./templates.mjs";

const DIR = "src/data/flow-templates";

function adjacencia(graph) {
  const adj = new Map();
  graph.nodes.forEach((n) => adj.set(n.step_key, []));
  for (const n of graph.nodes) {
    if (n.proximo_step_key) adj.get(n.step_key).push(n.proximo_step_key);
    for (const out of n.outcomes ?? []) {
      if (out.proximo_step_key) adj.get(n.step_key).push(out.proximo_step_key);
    }
  }
  return adj;
}

function validar(t) {
  const erros = [];
  const g = t.graph;
  const keys = new Set(g.nodes.map((n) => n.step_key));
  const adj = adjacencia(g);

  const gatilhos = g.nodes.filter((n) => n.tipo === "gatilho");
  if (gatilhos.length !== 1) erros.push(`precisa de exatamente 1 gatilho (tem ${gatilhos.length})`);

  // destinos existentes e sem ponta solta
  for (const n of g.nodes) {
    if (n.proximo_step_key && !keys.has(n.proximo_step_key)) {
      erros.push(`${n.step_key}: aponta para etapa inexistente ${n.proximo_step_key}`);
    }
    for (const out of n.outcomes ?? []) {
      if (!out.proximo_step_key) erros.push(`${n.step_key}/${out.outcome_key}: sem próxima etapa`);
      else if (!keys.has(out.proximo_step_key)) {
        erros.push(`${n.step_key}/${out.outcome_key}: destino inexistente ${out.proximo_step_key}`);
      }
      if ((out.exemplos?.length ?? 0) < 5) {
        erros.push(`${n.step_key}/${out.outcome_key}: menos de 5 frases de exemplo`);
      }
    }
    if (n.tipo === "criar_tarefa") {
      const c = n.config;
      if (!n.titulo?.trim()) erros.push(`${n.step_key}: sem título`);
      if (!c.papel_template) erros.push(`${n.step_key}: sem papel do modelo`);
      if (!c.prazo_interno_dias || !c.prazo_final_dias) erros.push(`${n.step_key}: sem prazos`);
      if (c.prazo_interno_dias > c.prazo_final_dias) erros.push(`${n.step_key}: prazo interno > final`);
      if (!c.descricao?.trim()) erros.push(`${n.step_key}: sem descrição`);
      if (!n.outcomes?.length) erros.push(`${n.step_key}: tarefa sem resultados esperados`);
      if (c.responsavel_advbox_user_id) erros.push(`${n.step_key}: modelo não pode ter usuário fixo`);
    }
    if (n.tipo === "encerrar" && !n.config.motivo?.trim()) {
      erros.push(`${n.step_key}: encerramento sem motivo`);
    }
  }

  // alcance a partir do gatilho
  const inicio = g.step_inicial;
  const vistos = new Set();
  const pilha = [inicio];
  while (pilha.length) {
    const k = pilha.pop();
    if (!k || vistos.has(k)) continue;
    vistos.add(k);
    (adj.get(k) ?? []).forEach((p) => pilha.push(p));
  }
  g.nodes.forEach((n) => {
    if (!vistos.has(n.step_key)) erros.push(`${n.step_key}: nunca será executado (fora do caminho)`);
  });
  if (!g.nodes.some((n) => n.tipo === "encerrar" && vistos.has(n.step_key))) {
    erros.push("nenhum caminho chega ao fim");
  }

  // etapas que voltam atrás precisam de limite de repetições
  const emPilha = new Set();
  const visit = new Set();
  const voltam = new Set();
  const dfs = (k) => {
    visit.add(k);
    emPilha.add(k);
    for (const p of adj.get(k) ?? []) {
      if (emPilha.has(p)) voltam.add(k);
      else if (!visit.has(p)) dfs(p);
    }
    emPilha.delete(k);
  };
  dfs(inicio);
  g.nodes.forEach((n) => {
    if (!visit.has(n.step_key)) dfs(n.step_key);
  });
  for (const n of g.nodes) {
    if (n.tipo === "criar_tarefa" && voltam.has(n.step_key) && !(n.config.limite_ciclos >= 1)) {
      erros.push(`${n.step_key}: volta atrás e está sem limite de repetições`);
    }
  }

  return erros;
}

mkdirSync(DIR, { recursive: true });

let falhas = 0;
const indice = [];

for (const t of TEMPLATES) {
  const erros = validar(t);
  const tarefas = t.graph.nodes.filter((n) => n.tipo === "criar_tarefa").length;
  if (erros.length) {
    falhas += erros.length;
    console.log(`\n✗ ${t.id}`);
    erros.forEach((e) => console.log(`   - ${e}`));
  } else {
    console.log(`✓ ${t.id.padEnd(36)} ${String(tarefas).padStart(2)} tarefas · ${t.graph.nodes.length} blocos`);
  }
  writeFileSync(`${DIR}/${t.id}.json`, JSON.stringify(t, null, 2) + "\n");
  indice.push(t.id);
}

const ts =
  `// Arquivo gerado por scripts/flow-templates/gerar.mjs — não editar à mão.\n` +
  `import type { FlowTemplate } from "@/types/automacao";\n\n` +
  indice.map((id, i) => `import t${i} from "./${id}.json";`).join("\n") +
  `\n\nexport const FLOW_TEMPLATES = [\n` +
  indice.map((_, i) => `  t${i},`).join("\n") +
  `\n] as unknown as FlowTemplate[];\n\n` +
  `export const AREAS_TEMPLATES = Array.from(new Set(FLOW_TEMPLATES.map((t) => t.area)));\n`;
writeFileSync(`${DIR}/index.ts`, ts);

console.log(`\n${TEMPLATES.length} modelos gerados. ${falhas ? `${falhas} problema(s).` : "Nenhum problema."}`);
process.exit(falhas ? 1 : 0);
