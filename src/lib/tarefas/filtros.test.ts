import { describe, it, expect } from "vitest";
import { aplicarFiltros, contarIndicadores, FILTROS_PADRAO, type TarefaFiltravel } from "./filtros";

const hoje = new Date(2026, 10, 17, 10, 0);
const d = (dia: number, mes = 10) => new Date(2026, mes, dia, 12);
const base = (o: Partial<TarefaFiltravel>): TarefaFiltravel => ({
  task: "Tarefa", customer: "Maria Silva", process: "0801777-08.2025.8.10.0082", responsible: "ANA",
  deadline: null, status: "pending", origem: "advbox", ...o,
});
const lista = [
  base({ task: "hoje", deadline: d(17) }),
  base({ task: "amanha", deadline: d(18) }),
  base({ task: "semana", deadline: d(24) }),
  base({ task: "atrasada", deadline: d(10) }),
  base({ task: "concluida-antiga", deadline: d(10), status: "completed" }),
  base({ task: "sem-prazo", customer: "José Conceição", process: "", origem: "interna" }),
];
const nomes = (f: Partial<typeof FILTROS_PADRAO>) => aplicarFiltros(lista, { ...FILTROS_PADRAO, ...f }, hoje).map((t) => t.task);

describe("filtros de tarefas", () => {
  it("hoje", () => expect(nomes({ data: "today" })).toEqual(["hoje"]));
  it("amanhã", () => expect(nomes({ data: "tomorrow" })).toEqual(["amanha"]));
  it("próximos 7 dias inclui hoje e o 7º dia", () => expect(nomes({ data: "next7" })).toEqual(["hoje", "amanha", "semana"]));
  it("atrasadas não inclui concluídas", () => expect(nomes({ data: "overdue" })).toEqual(["atrasada"]));
  it("sem prazo", () => expect(nomes({ data: "no_deadline" })).toEqual(["sem-prazo"]));
  it("período personalizado é inclusivo", () => expect(nomes({ data: "custom", de: "2026-11-17", ate: "2026-11-18" })).toEqual(["hoje", "amanha"]));
  it("status concluídas", () => expect(nomes({ status: "completed" })).toEqual(["concluida-antiga"]));
  it("processo por número sem pontuação", () => expect(nomes({ processo: "08017770820" }).length).toBe(5));
  it("cliente sem acento", () => expect(nomes({ cliente: "jose conceicao" })).toEqual(["sem-prazo"]));
  it("origem interna", () => expect(nomes({ origem: "interna" })).toEqual(["sem-prazo"]));
  it("filtros combinados", () => expect(nomes({ data: "next7", status: "pending", origem: "advbox", cliente: "maria" })).toEqual(["hoje", "amanha", "semana"]));
  it("indicadores", () => expect(contarIndicadores(lista, hoje)).toEqual({ total: 6, pendentes: 5, atrasadas: 1, hoje: 1, prox7: 3, semPrazo: 1 }));
});
