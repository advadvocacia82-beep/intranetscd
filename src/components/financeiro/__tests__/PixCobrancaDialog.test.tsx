import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) }, auth: { getSession: async () => ({ data: { session: null } }) } },
}));
vi.mock("@/lib/edge-function-error", () => ({ getEdgeFunctionErrorMessage: async (e: any, padrao: string) => e?.mensagem ?? padrao }));

import PixCobrancaDialog from "@/components/financeiro/PixCobrancaDialog";
import GerarPixButton from "@/components/financeiro/GerarPixButton";
import { montarFolhaPix } from "@/lib/pix-cobranca";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const pix = {
  asaas_id: "pay_1", status: "OVERDUE", billing_type: "BOLETO", payload: "00020126PIXCOPIAECOLA6304ABCD", qr_image: PNG,
  validade: "2026-12-21 23:59:59", gerado_em: "2026-12-15T20:00:00Z", valor: 1023.33, valor_original: 1000, valor_atualizado: true,
  valor_estimado: true, dias_atraso: 10, vencimento: "2026-12-05", descricao: "Honorários (2/5)", cliente_nome: "Maria da Silva",
  cliente_telefone: "98991234567", tem_boleto: true,
};
const montar = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}><TooltipProvider>{ui}</TooltipProvider></QueryClientProvider>);

beforeEach(() => { invoke.mockReset(); });

describe("Janela Pix da cobrança", () => {
  it("gera o Pix ao abrir e mostra QR Code, Copia e Cola, valor atualizado, vencimento, cliente e validade", async () => {
    invoke.mockResolvedValue({ data: { ok: true, pix }, error: null });
    montar(<PixCobrancaDialog open onOpenChange={() => {}} asaasId="pay_1" />);
    expect(await screen.findByAltText("QR Code do Pix")).toHaveAttribute("src", `data:image/png;base64,${PNG}`);
    expect(invoke).toHaveBeenCalledWith("asaas-pix-cobranca", { body: { action: "gerar", asaas_id: "pay_1" } });
    expect(screen.getByLabelText("Pix Copia e Cola")).toHaveValue(pix.payload);
    expect(screen.getByText("R$ 1.023,33")).toBeInTheDocument();
    expect(screen.getByText("Valor atualizado")).toBeInTheDocument();
    expect(screen.getByText("Maria da Silva")).toBeInTheDocument();
    expect(screen.getByText(/05\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText("21/12/2026 às 23:59")).toBeInTheDocument();
    for (const b of ["Copiar", "Imprimir", "Enviar no WhatsApp"]) expect(screen.getByRole("button", { name: new RegExp(b) })).toBeEnabled();
  });

  it("gera de novo a cada clique em 'Gerar novo código'", async () => {
    invoke.mockResolvedValue({ data: { ok: true, pix }, error: null });
    montar(<PixCobrancaDialog open onOpenChange={() => {}} asaasId="pay_1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Gerar novo código/ }));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
  });

  it("mostra a orientação quando falta chave Pix no Asaas", async () => {
    invoke.mockResolvedValue({ data: null, error: { mensagem: "Cadastre uma chave Pix no Asaas (Pix → Minhas chaves) para gerar Pix nas cobranças." } });
    montar(<PixCobrancaDialog open onOpenChange={() => {}} asaasId="pay_1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Cadastre uma chave Pix no Asaas (Pix → Minhas chaves) para gerar Pix nas cobranças.");
    expect(screen.queryByAltText("QR Code do Pix")).not.toBeInTheDocument();
  });

  it("só envia pelo WhatsApp depois de confirmar o telefone", async () => {
    invoke.mockImplementation(async (_fn: string, o: any) =>
      o.body.action === "gerar" ? { data: { ok: true, pix }, error: null } : { data: { ok: true, telefone: "5598991234567", pix }, error: null });
    montar(<PixCobrancaDialog open onOpenChange={() => {}} asaasId="pay_1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Enviar no WhatsApp/ }));
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(/Telefone do cliente/)).toHaveValue("98991234567");
    fireEvent.click(screen.getByRole("button", { name: /Confirmar envio/ }));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("asaas-pix-cobranca", { body: { action: "enviar_whatsapp", asaas_id: "pay_1", telefone: "98991234567" } }));
    expect(await screen.findByText(/Pix na fila de envio para 5598991234567/)).toBeInTheDocument();
  });
});

describe("Botão Gerar Pix", () => {
  it("fica desabilitado em cobrança paga ou cancelada e ativo em pendente ou vencida", () => {
    const { rerender } = montar(<GerarPixButton asaasId="pay_1" status="RECEIVED" />);
    const refazer = (s: string) => rerender(<QueryClientProvider client={new QueryClient()}><TooltipProvider><GerarPixButton asaasId="pay_1" status={s} /></TooltipProvider></QueryClientProvider>);
    expect(screen.getByRole("button", { name: "Gerar Pix" })).toBeDisabled();
    refazer("DELETED"); expect(screen.getByRole("button", { name: "Gerar Pix" })).toBeDisabled();
    refazer("PENDING"); expect(screen.getByRole("button", { name: "Gerar Pix" })).toBeEnabled();
    refazer("OVERDUE"); expect(screen.getByRole("button", { name: "Gerar Pix" })).toBeEnabled();
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("Folha de impressão do Pix", () => {
  it("monta um PDF de uma página em A4 e em meia folha", async () => {
    for (const formato of ["a4", "meia"] as const) {
      const bytes = await montarFolhaPix(pix as any, formato);
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
      const { PDFDocument } = await import("pdf-lib");
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    }
  });
});
