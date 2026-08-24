/**
 * Tradução dos eventos gravados em `flow_run_events` para linguagem natural.
 *
 * A linha do tempo é somente leitura e imutável: aqui só interpretamos o que já foi gravado.
 * Nada é editado, recalculado ou completado com suposição — quando falta informação, o texto
 * diz o que existe e o detalhe bruto fica disponível para expandir.
 */

export interface EventoBruto {
  id: string;
  run_id: string;
  tipo: string;
  payload: Record<string, any> | null;
  ocorrido_em: string;
}

export interface EventoNarrado {
  id: string;
  tipo: string;
  quando: string;
  /** Quem provocou o evento: nome da pessoa ou "Automação". */
  autor: string;
  titulo: string;
  linhas: string[];
  stepKey: string | null;
  advboxPostId: number | null;
  destaque: "normal" | "atencao" | "sucesso";
  payload: Record<string, any> | null;
}

const AUTOMACAO = "Automação";

function fmtData(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDataCurta(valor?: string | null): string | null {
  if (!valor) return null;
  const d = new Date(valor.length <= 10 ? `${valor}T12:00:00` : valor);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function prazos(p: Record<string, any> | null): string | null {
  const interno = fmtDataCurta(p?.prazo_interno);
  const final = fmtDataCurta(p?.prazo_final);
  if (!interno && !final) return null;
  return [interno ? `Prazo interno ${interno}` : null, final ? `Prazo final ${final}` : null]
    .filter(Boolean)
    .join(" · ");
}

function etapa(p: Record<string, any> | null): string {
  return p?.titulo || p?.step_titulo || p?.step_key || "etapa";
}

function pct(v: unknown): string | null {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return `${Math.round(n * 100)}%`;
}

/** Converte um evento bruto em texto que a Dra. Sueli entende sem tradutor. */
export function narrarEvento(ev: EventoBruto): EventoNarrado {
  const p = ev.payload ?? {};
  const base = {
    id: ev.id,
    tipo: ev.tipo,
    quando: fmtData(ev.ocorrido_em),
    stepKey: (p.step_key as string) ?? null,
    advboxPostId: Number(p.advbox_post_id) || null,
    payload: ev.payload,
  };
  const linhas: string[] = [];
  let autor = AUTOMACAO;
  let titulo: string;
  let destaque: EventoNarrado["destaque"] = "normal";

  switch (ev.tipo) {
    case "run_criada":
      titulo = "Processo detectado no ADVBOX e fluxo iniciado";
      if (p.processo_numero) linhas.push(`Processo ${p.processo_numero}`);
      if (p.fluxo_nome) linhas.push(`Fluxo ${p.fluxo_nome}`);
      if (p.motivo_gatilho) linhas.push(`Entrou pelo gatilho: ${p.motivo_gatilho}`);
      break;
    case "etapa_entrada":
      titulo = `Chegou na etapa "${etapa(p)}"`;
      break;
    case "tarefa_criada":
      titulo = `Tarefa "${etapa(p)}" criada no ADVBOX`;
      if (p.responsavel_nome) linhas.push(`Responsável: ${p.responsavel_nome}`);
      break;
    case "tarefa_simulada":
      titulo = `Tarefa "${etapa(p)}" simulada (nada foi criado no ADVBOX)`;
      break;
    case "tarefa_na_fila":
      titulo = `Tarefa "${etapa(p)}" ficou na fila`;
      linhas.push("O limite de chamadas ao ADVBOX foi atingido; ela entra no próximo ciclo.");
      destaque = "atencao";
      break;
    case "tarefa_concluida":
    case "tarefa_concluida_simulada":
      autor = p.concluido_por_nome || p.responsavel_nome || AUTOMACAO;
      titulo = `Tarefa "${etapa(p)}" concluída`;
      if (p.texto_conclusao || p.texto) linhas.push(`Resposta: "${p.texto_conclusao ?? p.texto}"`);
      destaque = "sucesso";
      break;
    case "tarefa_reatribuida":
      titulo = `Tarefa "${etapa(p)}" mudou de responsável no ADVBOX`;
      break;
    case "classificacao_ia": {
      const conf = pct(p.confianca);
      titulo = `Leitura automática da resposta: ${p.outcome_key ?? "sem conclusão"}${
        conf ? ` (certeza ${conf})` : ""
      }`;
      if (p.acao && p.acao !== "seguir") linhas.push(`Decisão: ${p.acao}`);
      if (p.modelo) linhas.push(`Modelo: ${p.modelo}${p.cache ? " (resposta reaproveitada)" : ""}`);
      break;
    }
    case "condicao_avaliada":
      titulo = `Condição da etapa "${etapa(p)}" avaliada`;
      linhas.push(p.resultado ? "Resultado: sim" : "Resultado: não");
      break;
    case "caminho_decidido":
      titulo = `Caminho escolhido: ${p.outcome_key ?? "—"}`;
      if (p.proximo_step_key) linhas.push(`Próxima etapa: ${p.proximo_step_key}`);
      if (p.origem) linhas.push(`Como foi decidido: ${p.origem}`);
      break;
    case "excecao_aberta":
      titulo = `Pendência aberta: ${p.mensagem ?? p.tipo ?? "requer decisão humana"}`;
      destaque = "atencao";
      break;
    case "excecao_resolvida":
      autor = p.resolvido_por_nome || "Pessoa da equipe";
      titulo = `Pendência resolvida: ${p.acao ?? "decisão aplicada"}`;
      if (p.justificativa) linhas.push(`Motivo: ${p.justificativa}`);
      destaque = "sucesso";
      break;
    case "execucao_pausada":
      autor = p.actor_nome || "Pessoa da equipe";
      titulo = "Execução pausada";
      if (p.justificativa) linhas.push(`Motivo: ${p.justificativa}`);
      destaque = "atencao";
      break;
    case "execucao_retomada":
      autor = p.actor_nome || "Pessoa da equipe";
      titulo = "Execução retomada";
      if (p.justificativa) linhas.push(`Motivo: ${p.justificativa}`);
      break;
    case "run_concluida":
      titulo = "Fluxo concluído";
      destaque = "sucesso";
      break;
    default:
      titulo = ev.tipo.replace(/_/g, " ");
  }

  const pz = prazos(p);
  if (pz) linhas.push(pz);

  return { ...base, autor, titulo, linhas, destaque };
}

export function narrarEventos(eventos: EventoBruto[]): EventoNarrado[] {
  return eventos.map(narrarEvento);
}

/** Etapas já percorridas pela execução, na ordem em que aconteceram. */
export function etapasPercorridas(eventos: EventoBruto[]): string[] {
  const vistas: string[] = [];
  eventos.forEach((ev) => {
    const key = ev.payload?.step_key;
    if (typeof key === "string" && key && !vistas.includes(key)) vistas.push(key);
  });
  return vistas;
}

/** URL utilizável da tarefa no ADVBOX, quando o id do post é conhecido. */
export function urlTarefaAdvbox(postId?: number | null): string | null {
  if (!postId) return null;
  return `https://app.advbox.com.br/tasks/${postId}`;
}
