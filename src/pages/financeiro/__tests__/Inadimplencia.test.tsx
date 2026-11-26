import { describe, it, expect, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
const diasAtras = (n: number) => {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
const tx = (o: any) => ({
  id: "x", source: "asaas", tipo: "receita", descricao: "Honorários", cliente_nome: "ANA", categoria: "Honorários",
  valor: 100, status: "atrasado", data_vencimento: diasAtras(10), data_pagamento: null, data_lancamento: null,
  competencia: null, asaas_charge_id: null, invoice_url: null, bank_slip_url: null, customer_email: null,
  raw: { origem: "asaas", customer_cpf_cnpj: "057.130.833-30", customer_phone: "85999990000" }, ...o,
});

vi.mock("@/hooks/useUnifiedTransacoes", () => ({
  useUnifiedTransacoes: () => ({
    isLoading: false,
    unified: [
      tx({ id: "a1", cliente_nome: "Walace da Silva Moura", valor: 300, data_vencimento: diasAtras(400), asaas_charge_id: "pay_1" }),
      tx({ id: "a2", cliente_nome: "Walace da Silva Moura", valor: 200, data_vencimento: diasAtras(20), asaas_charge_id: "pay_2" }),
      tx({ id: "b1", cliente_nome: "Martins Construcoes", valor: 500, data_vencimento: diasAtras(45), raw: { origem: "manual" } }),
      tx({ id: "f1", cliente_nome: "Futuro", valor: 99999, data_vencimento: diasAtras(-30) }),        // ainda não venceu
      tx({ id: "p1", cliente_nome: "Pago", valor: 777, status: "recebido", data_pagamento: diasAtras(5) }),
    ],
  }),
}));

vi.mock("@/integrations/supabase/client", () => {
  const chain: any = {
    select: () => chain, in: () => chain, eq: () => chain, order: () => chain, limit: () => chain, contains: () => chain,
    then: (resolve: any) => resolve({ data: [], error: null }),
  };
  return { supabase: { from: () => chain, functions: { invoke: vi.fn() } } };
});

import InadimplenciaPage from "@/pages/financeiro/Inadimplencia";

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <InadimplenciaPage />
    </QueryClientProvider>,
  );

describe("Inadimplência — tela", () => {
  it("mostra só o que venceu e não foi pago, com indicadores de rótulo completo", () => {
    renderPage();
    expect(screen.getByText("Total em atraso")).toBeTruthy();
    expect(screen.getByText("Clientes devedores")).toBeTruthy();
    expect(screen.getByText("Títulos vencidos")).toBeTruthy();
    // 300 + 200 + 500 = 1.000 (o futuro e o pago ficam de fora)
    expect(screen.getAllByText(/1\.000,00/).length).toBeGreaterThan(0);
    expect(screen.queryByText("Futuro")).toBeNull();
    expect(screen.queryByText("Pago")).toBeNull();
  });

  it("junta os títulos do mesmo cliente e permite abrir o detalhe", () => {
    renderPage();
    expect(screen.getByText("2 cliente(s)")).toBeTruthy();
    const walace = screen.getByText("Walace da Silva Moura");
    expect(screen.getByText(/^2 título\(s\) · desde /)).toBeTruthy();
    fireEvent.click(walace);
    expect(screen.getAllByText("Título").length).toBeGreaterThan(0); // linhas filhas apareceram
  });

  it("faixas de atraso filtram a lista", () => {
    renderPage();
    const faixa = screen.getByRole("button", { name: /Mais de 90 dias/ });
    fireEvent.click(faixa);
    expect(screen.getByText("1 cliente(s)")).toBeTruthy();
    expect(screen.getByText("Walace da Silva Moura")).toBeTruthy();
    expect(screen.queryByText("Martins Construcoes")).toBeNull();
  });

  it("alterna para a visão por título", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Por título" }));
    expect(screen.getByText("de 2 cliente(s)")).toBeTruthy(); // cabeçalho da visão por título
  });
});
