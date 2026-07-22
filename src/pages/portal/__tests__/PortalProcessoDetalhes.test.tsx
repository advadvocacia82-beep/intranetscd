import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PortalProcessoDetalhes from "@/pages/portal/PortalProcessoDetalhes";

vi.mock("@/hooks/usePortalCliente", () => ({
  usePortalCliente: () => ({ cliente: { id: "cli-1" }, loading: false, refetch: vi.fn() }),
}));

// Fixtures controladas por teste
let processoFixture: any = null;
let movimentacoesFixture: any[] = [];

vi.mock("@/integrations/supabase/client", () => {
  const buildQuery = (table: string) => {
    const state: any = { table, filters: {} };
    const chain: any = {
      select: () => chain,
      eq: (col: string, val: any) => {
        state.filters[col] = val;
        return chain;
      },
      order: () => chain,
      single: async () => ({ data: processoFixture, error: null }),
      then: (resolve: any) =>
        resolve({
          data: table === "portal_movimentacoes" ? movimentacoesFixture : processoFixture,
          error: null,
        }),
    };
    return chain;
  };
  return {
    supabase: {
      from: (table: string) => buildQuery(table),
    },
  };
});

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/portal-cliente/processo/proc-1"]}>
        <Routes>
          <Route path="/portal-cliente/processo/:id" element={<PortalProcessoDetalhes />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  processoFixture = {
    id: "proc-1",
    numero_processo: "1234567-89.2024.8.10.0001",
    tipo_acao: "Ação de Cobrança",
  };
  movimentacoesFixture = [];
});

describe("PortalProcessoDetalhes — card sempre com conteúdo", () => {
  it("sempre exibe o texto do tribunal, mesmo sem explicação simples", async () => {
    movimentacoesFixture = [
      {
        id: "m1",
        data_movimentacao: "2026-07-20",
        tipo_movimentacao: "Despacho",
        texto_original: "Autos conclusos para despacho.",
        explicacao_status: "pendente",
        explicacao_cliente: null,
      },
    ];
    renderPage();
    await waitFor(() =>
      expect(screen.getByText(/O que o tribunal publicou/i)).toBeInTheDocument(),
    );
    expect(screen.getByText(/Autos conclusos para despacho\./i)).toBeInTheDocument();
    expect(
      screen.queryByText(/estará disponível em instantes/i),
    ).not.toBeInTheDocument();
  });

  it("mostra explicação simples acima e texto do tribunal abaixo quando ambos existem", async () => {
    movimentacoesFixture = [
      {
        id: "m3",
        data_movimentacao: "2026-07-18",
        tipo_movimentacao: "Sentença",
        texto_original: "Sentença proferida nos autos.",
        explicacao_status: "ok",
        explicacao_cliente: "O juiz decidiu esta etapa do seu processo.",
      },
    ];
    renderPage();
    await waitFor(() =>
      expect(screen.getByText(/O juiz decidiu esta etapa do seu processo\./i)).toBeInTheDocument(),
    );
    expect(screen.getByText(/Sentença proferida nos autos\./i)).toBeInTheDocument();
    expect(screen.getByText(/O que o tribunal publicou/i)).toBeInTheDocument();
  });

  it("mostra aviso discreto quando o tribunal não publicou texto algum", async () => {
    movimentacoesFixture = [
      {
        id: "m4",
        data_movimentacao: "2026-07-15",
        tipo_movimentacao: null,
        texto_original: null,
        explicacao_status: "sem_conteudo",
        explicacao_cliente: null,
      },
    ];
    renderPage();
    await waitFor(() =>
      expect(
        screen.getByText(/sem publicar o texto detalhado/i),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByText(/O que o tribunal publicou/i)).not.toBeInTheDocument();
  });
});
