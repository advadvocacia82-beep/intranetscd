import { describe, expect, it } from "vitest";
import { isWhatsAppNumericIdentity, whatsappDisplayName } from "@/lib/whatsapp-identity";

describe("identidade do WhatsApp", () => {
  it("não exibe LID numérico como nome ou telefone", () => {
    expect(isWhatsAppNumericIdentity("192148431474868")).toBe(true);
    expect(whatsappDisplayName("192148431474868", "192148431474868")).toBe("Contato aguardando identificação");
  });

  it("preserva nomes e telefones reais", () => {
    expect(whatsappDisplayName("Orlindina Oliveira", "5598987654321")).toBe("Orlindina Oliveira");
    expect(whatsappDisplayName(null, "5598987654321")).toBe("5598987654321");
  });
});