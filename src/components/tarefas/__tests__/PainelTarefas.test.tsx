import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/integrations/supabase/client", () => {
  const q: any = { select: () => q, eq: () => q, is: () => q, maybeSingle: async () => ({ data: null }) };
  return { supabase: { from: () => q, functions: { invoke: vi.fn() } } };
});

import { PainelTarefas } from "../PainelTarefas";
import { diaFortaleza, somarDias } from "../../../../supabase/functions/_shared/tarefas-painel-core";

class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || RO;

const hoje = diaFortaleza();
const colabs = [
  { id: "a", nome: "ANA SOUZA", advbox_user_id: 1 },
  { id: "b", nome: "BIA LIMA", advbox_user_id: 2 },
];
const tarefas = [
  { id: "1", task: "PRAZO", customers_display: "JOÃO", responsible_user_ids: [1], date_deadline: somarDias(hoje, -3), status: "pending", alterado_em: "2026-01-01T12:00:00Z" },
  { id: "2", task: "AUDIÊNCIA", responsible_user_ids: [2], date_deadline: hoje, status: "pending" },
  { id: "3", task: "PETIÇÃO", responsible_user_ids: [1], status: "completed", concluida_em: new Date().toISOString() },
];

const montar = (props: any) =>
  render(<QueryClientProvider client={new QueryClient()}><PainelTarefas tarefas={tarefas} colaboradores={colabs} {...props} /></QueryClientProvider>);

describe("PainelTarefas", () => {
  it("administrador vê a equipe e a tabela por colaborador", () => {
    montar({ isAdmin: true, meuColaborador: null });
    expect(screen.getByText("Por colaborador")).toBeTruthy();
    expect(screen.getAllByText("ANA SOUZA").length).toBeGreaterThan(0);
    expect(screen.getByText("BIA LIMA")).toBeTruthy();
    expect(screen.getByText("Paradas há muito tempo")).toBeTruthy();
    expect(screen.getByText("Agenda da próxima semana")).toBeTruthy();
  });
  it("colaborador comum vê só os próprios dados", () => {
    montar({ isAdmin: false, meuColaborador: colabs[1] });
    expect(screen.queryByText("ANA SOUZA")).toBeNull();
    expect(screen.getAllByText("BIA LIMA").length).toBeGreaterThan(0);
  });
  it("sem vínculo mostra aviso", () => {
    montar({ isAdmin: false, meuColaborador: null });
    expect(screen.getByText(/não está vinculado/)).toBeTruthy();
  });
});
