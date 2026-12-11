import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const agora = Date.now();
const lead = { nome: "MARIA DAS DORES", telefone: "5585999990000", etapa: "followup_1", whatsapp_conversation_id: "c1" };
const linhas = [
  { id: "a", lead_id: "l1", agendado_para: new Date(agora - 3600_000).toISOString(), resposta_id: "r1", mensagem: null, observacao: null,
    status: "pendente", motivo: null, origem: "funil", etapa: "followup_1", automatico: false, concluido_em: null, crm_leads: lead },
  { id: "b", lead_id: "l2", agendado_para: new Date(agora + 3 * 86400_000).toISOString(), resposta_id: null, mensagem: "Oi {primeiro_nome}", observacao: "ligar",
    status: "pendente", motivo: null, origem: "manual", etapa: null, automatico: false, concluido_em: null, crm_leads: { ...lead, nome: "JOSÉ" } },
];
vi.mock("@/lib/supabase-paginate", () => ({ fetchAllPaginated: vi.fn(async (fn: any) => (fn.toString().includes("gte") ? [] : linhas)) }));
vi.mock("@/integrations/supabase/client", () => {
  const q: any = { select: () => q, in: () => q, not: () => q, gte: () => q, order: () => q, range: () => q, eq: () => q, maybeSingle: async () => ({ data: null }) };
  return { supabase: { from: () => q, functions: { invoke: vi.fn() } } };
});
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/hooks/useProfile", () => ({ useProfile: () => ({ profile: { full_name: "Sueli" } }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true }) }));
vi.mock("@/hooks/useWhatsapp", () => ({ useSendMessage: () => ({ mutateAsync: vi.fn() }) }));
vi.mock("@/hooks/useRespostasRapidas", () => ({
  useRespostasRapidas: () => ({ respostas: [{ id: "r1", codigo: "FU1", tipo: "texto", conteudo: "Oi, sumiu?", ativo: true }], etapas: [] }),
  arquivoComoBase64: vi.fn(),
}));

import { FollowupsPainel } from "../FollowupsPainel";

describe("FollowupsPainel", () => {
  it("mostra vencidos e próximos com a mensagem e as ações", async () => {
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <FollowupsPainel stageLabels={{ followup_1: "Follow-up 1 - parou de responder (24h)" }} />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText("MARIA DAS DORES")).toBeTruthy());
    expect(screen.getByText("Atrasados / vencidos")).toBeTruthy();
    expect(screen.getByText("Oi, sumiu?")).toBeTruthy();
    expect(screen.getAllByText("Follow-up 1 - parou de responder (24h)").length).toBeGreaterThan(0);
    expect(screen.getByText("JOSÉ")).toBeTruthy();
    expect(screen.getAllByText("Enviar").length).toBe(2);
    expect(screen.getByText("Automação do funil")).toBeTruthy();
  });
});
