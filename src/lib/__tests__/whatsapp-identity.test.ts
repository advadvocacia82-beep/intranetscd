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
    // Sem nome e sem telefone real: nada é exibido (nem LID, nem texto genérico).
    expect(exibido).toBe("");
    expect(exibido).not.toContain("192148431474868");
    expect(exibido).not.toMatch(/aguardando|Contato do WhatsApp|Grupo do WhatsApp/i);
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
