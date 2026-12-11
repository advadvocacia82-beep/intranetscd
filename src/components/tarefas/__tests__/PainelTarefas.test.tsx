import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/integrations/supabase/client", () => {
  const q: any = {
    select: () => q, eq: () => q, is: () => q, gte: () => q, order: () => q, limit: async () => ({ data: [] }),
    maybeSingle: async () => ({ data: null }),
  };
  return { supabase: { from: () => q, functions: { invoke: vi.fn() } } };
});

import { PainelTarefas } from "../PainelTarefas";
import { MinhasTarefas } from "../MinhasTarefas";
import { diaFortaleza, somarDias } from "../../../../supabase/functions/_shared/tarefas-painel-core";

class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || RO;

const hoje = diaFortaleza();
const colabs = [
  { id: "a", nome: "ANA SOUZA", advbox_user_id: 1 },
  { id: "b", nome: "BIA LIMA", advbox_user_id: 2 },
];
const tarefas = [
  { id: "1", advbox_task_id: "9001", lawsuit_id: 77, task: "IMPUGNAÇÃO À CONTESTAÇÃO", customers_display: "JOÃO DA SILVA", responsible_user_ids: [1], date_deadline: somarDias(hoje, -3), status: "pending", alterado_em: "2026-01-01T12:00:00Z" },
  { id: "2", task: "AUDIÊNCIA", responsible_user_ids: [2], date_deadline: hoje, status: "pending" },
  { id: "3", task: "PETIÇÃO", responsible_user_ids: [1], status: "completed", concluida_em: new Date().toISOString() },
  { id: "4", task: "COMENTÁRIO", responsible_user_ids: [1], date_deadline: hoje, status: "pending" },
  { id: "5", task: "ALERTA DE TAREFA EXCLUÍDA", responsible_user_ids: [1], date_deadline: hoje, status: "pending" },
];
const dados = (o: any) => ({
  hoje, tarefas, colaboradores: colabs, todosColaboradores: colabs, meuColaborador: null, isAdmin: false, carregando: false, erro: null, ...o,
}) as any;
const montar = (el: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{el}</QueryClientProvider>);

describe("Painel da gestão", () => {
  it("administrador vê a equipe, a agenda e as paradas — com nomes curtos e título inteiro", () => {
    montar(<PainelTarefas dados={dados({ isAdmin: true })} />);
    expect(screen.getByText("Por colaborador")).toBeTruthy();
    expect(screen.getAllByText("Ana Souza").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Bia Lima").length).toBeGreaterThan(0);
    expect(screen.getByText(/Paradas há mais de 15 dias/)).toBeTruthy();
    expect(screen.getByText(/Agenda da semana/)).toBeTruthy();
    expect(screen.getAllByText("IMPUGNAÇÃO À CONTESTAÇÃO").length).toBeGreaterThan(0); // sem "IMPUGNA…"
    expect(screen.getByText("Pergunte à IA")).toBeTruthy();
  });
  it("comentário e alerta não entram nos indicadores", () => {
    montar(<PainelTarefas dados={dados({ isAdmin: true })} />);
    const hojeCard = screen.getByText("Vencem hoje").parentElement!;
    expect(hojeCard.textContent).toContain("1"); // só a AUDIÊNCIA (comentário e alerta de hoje ficam fora)
    expect(screen.queryByText("ALERTA DE TAREFA EXCLUÍDA")).toBeNull();
  });
  it("colaborador comum vê só os próprios dados", () => {
    montar(<PainelTarefas dados={dados({ meuColaborador: colabs[1] })} />);
    expect(screen.queryByText("Ana Souza")).toBeNull();
    expect(screen.getAllByText(/Bia Lima|BIA LIMA/).length).toBeGreaterThan(0);
  });
  it("sem vínculo mostra aviso", () => {
    montar(<PainelTarefas dados={dados({})} />);
    expect(screen.getByText(/não está vinculado/)).toBeTruthy();
  });
});

describe("Minhas tarefas", () => {
  it("abre na visão do usuário, em blocos, sem comentários nem alertas", () => {
    montar(<MinhasTarefas dados={dados({ meuColaborador: colabs[0] })} />);
    expect(screen.getAllByText("ATRASADAS").length).toBeGreaterThan(0);
    expect(screen.getAllByText("HOJE").length).toBeGreaterThan(0);
    expect(screen.getAllByText("AMANHÃ").length).toBeGreaterThan(0);
    expect(screen.getAllByText("PRÓXIMOS 3 DIAS").length).toBeGreaterThan(0);
    expect(screen.getByText("IMPUGNAÇÃO À CONTESTAÇÃO")).toBeTruthy();
    expect(screen.getByText("JOÃO DA SILVA")).toBeTruthy();
    expect(screen.getAllByText(/concluir no ADVBox/).length).toBe(1);
    expect(screen.getAllByText("Responder").length).toBe(1);
    expect(screen.queryByText("AUDIÊNCIA")).toBeNull();            // é da Bia
    expect(screen.queryByText("COMENTÁRIO")).toBeNull();            // vai para Comentários e menções
    expect(screen.getByText(/aguardando resposta/)).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();              // colaborador comum não escolhe outra pessoa
  });
  it("administrador tem o seletor de colaborador", () => {
    montar(<MinhasTarefas dados={dados({ isAdmin: true, meuColaborador: colabs[0] })} />);
    expect(screen.getByRole("combobox", { name: "Colaborador" })).toBeTruthy();
  });
});
