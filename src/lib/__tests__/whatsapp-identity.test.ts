import { describe, expect, it } from "vitest";
import {
  formatBrPhone,
  isWhatsAppNumericIdentity,
  whatsappDisplayName,
} from "@/lib/whatsapp-identity";

describe("identidade do WhatsApp", () => {
  it("nunca exibe LID numérico nem texto de espera", () => {
    expect(isWhatsAppNumericIdentity("192148431474868")).toBe(true);
    const exibido = whatsappDisplayName("192148431474868", "192148431474868");
    expect(exibido).toBe("Contato do WhatsApp");
    expect(exibido).not.toContain("192148431474868");
    expect(exibido).not.toMatch(/aguardando/i);
  });

  it("mostra o telefone formatado quando não há nome", () => {
    expect(whatsappDisplayName(null, "5598987654321")).toBe("+55 98 98765-4321");
    expect(formatBrPhone("98987654321")).toBe("+55 98 98765-4321");
    expect(formatBrPhone("192148431474868")).toBeNull();
  });

  it("preserva nomes reais", () => {
    expect(whatsappDisplayName("Orlindina Oliveira", "5598987654321")).toBe("Orlindina Oliveira");
  });
});
