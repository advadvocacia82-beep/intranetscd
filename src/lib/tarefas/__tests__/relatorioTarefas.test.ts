import { describe, it, expect } from "vitest";
import { filtrarLinhas, montarLinhas, periodoMes, situacao, indicadores } from "../relatorioTarefas";

const hoje = "2026-10-08";
const nomes = new Map([[1, "Ana"], [2, "Bruno"]]);
const historico = [{ raw: { id: 10, task: "PETIÇÃO", date_deadline: "2026-09-10", created_at: "2026-09-01 10:00",
  lawsuit: { customers: [{ name: "Cliente X" }] },
  users: [{ user_id: 1, name: "ANA", completed: "2026-09-09 11:00" }, { user_id: 2, name: "BRUNO", completed: null }] } }];
const cache = [
  { advbox_task_id: "20", task: "LIGAR", date_deadline: "2026-10-01", responsible_user_ids: [2], status: "pending" },
  { advbox_task_id: "21", task: "DOCS", date_deadline: null, responsible_user_ids: [1], status: "pending" },
];
const linhas = montarLinhas(cache, historico, nomes);

describe("relatório de tarefas", () => {
  it("cria uma linha por tarefa e responsável", () => expect(linhas).toHaveLength(4));
  it("classifica concluída, atrasada e sem prazo", () => {
    const s = linhas.map((l) => `${l.taskId}:${l.colaboradorId}:${situacao(l, hoje)}`).sort();
    expect(s).toEqual(["10:1:concluida", "10:2:atrasada", "20:2:atrasada", "21:1:sem_prazo"]);
  });
  it("filtra por colaborador", () => {
    expect(filtrarLinhas(linhas, { colaboradorId: 1, status: "todas", periodo: { de: null, ate: null } }, hoje)).toHaveLength(2);
  });
  it("filtra por mês", () => {
    const r = filtrarLinhas(linhas, { colaboradorId: null, status: "todas", periodo: periodoMes(2026, 9) }, hoje);
    expect(r.map((l) => l.taskId)).toEqual(["10", "10"]);
  });
  it("filtra só atrasadas", () => {
    const r = filtrarLinhas(linhas, { colaboradorId: null, status: "atrasadas", periodo: { de: null, ate: null } }, hoje);
    expect(indicadores(r, hoje).atrasadas).toBe(2);
    expect(r).toHaveLength(2);
  });
});
