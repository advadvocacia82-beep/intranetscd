import { describe, it, expect } from "vitest";
import { podeEmitirParaCobranca, deveEmitirAutomatico, statusDoEvento } from "../../supabase/functions/_shared/nfse-regras";

const cfg = { emissao_automatica: true, descricao_padrao: "Honorários advocatícios", municipal_service_code: "17.14", municipal_service_id: null };

describe("NFS-e — duplicidade", () => {
  it("bloqueia nova nota quando já existe nota autorizada para a cobrança", () => {
    expect(podeEmitirParaCobranca([{ status: "AUTHORIZED" }])).toBe(false);
  });
  it("bloqueia enquanto a nota anterior ainda está sendo enviada", () => {
    expect(podeEmitirParaCobranca([{ status: "PENDENTE_ENVIO" }])).toBe(false);
  });
  it("permite nova nota quando a anterior foi cancelada ou deu erro", () => {
    expect(podeEmitirParaCobranca([{ status: "CANCELED" }, { status: "ERROR" }, { status: "FALHA_ENVIO" }])).toBe(true);
  });
});

describe("NFS-e — emissão automática", () => {
  it("não emite com a emissão automática desligada", () => {
    expect(deveEmitirAutomatico({ ...cfg, emissao_automatica: false }, "RECEIVED", []).emitir).toBe(false);
  });
  it("emite quando ligada e o pagamento foi recebido", () => {
    expect(deveEmitirAutomatico(cfg, "RECEIVED", []).emitir).toBe(true);
  });
  it("não emite para cobrança apenas pendente", () => {
    expect(deveEmitirAutomatico(cfg, "PENDING", []).emitir).toBe(false);
  });
  it("não emite sem código de serviço", () => {
    expect(deveEmitirAutomatico({ ...cfg, municipal_service_code: null }, "CONFIRMED", []).emitir).toBe(false);
  });
  it("não emite segunda nota para a mesma cobrança", () => {
    expect(deveEmitirAutomatico(cfg, "CONFIRMED", [{ status: "SCHEDULED" }]).emitir).toBe(false);
  });
});

describe("NFS-e — eventos", () => {
  it("INVOICE_AUTHORIZED vira autorizada e INVOICE_ERROR vira erro", () => {
    expect(statusDoEvento("INVOICE_AUTHORIZED")).toBe("AUTHORIZED");
    expect(statusDoEvento("INVOICE_ERROR")).toBe("ERROR");
  });
});
