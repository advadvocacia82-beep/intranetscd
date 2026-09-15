import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIGNATURE,
  applySignature,
  buildSignatureLine,
  hasSignature,
} from "@/lib/whatsapp-signature";

describe("identificação do colaborador", () => {
  it("usa o primeiro nome no padrão *Nome disse:*", () => {
    expect(buildSignatureLine(DEFAULT_SIGNATURE, { full_name: "Sabrina Souza Lima" })).toBe(
      "*Sabrina disse:*",
    );
  });

  it("usa nome completo quando configurado", () => {
    const line = buildSignatureLine(
      { ...DEFAULT_SIGNATURE, use_full_name: true },
      { full_name: "Sabrina Souza" },
    );
    expect(line).toBe("*Sabrina Souza disse:*");
  });

  it("inclui o setor quando pedido", () => {
    const line = buildSignatureLine(
      { ...DEFAULT_SIGNATURE, include_cargo: true },
      { full_name: "Sabrina Souza", cargo: "Atendimento" },
    );
    expect(line).toBe("*Sabrina (Atendimento) disse:*");
  });

  it("usa o mesmo padrão para a Dra. Sueli", () => {
    expect(buildSignatureLine(DEFAULT_SIGNATURE, { full_name: "Sueli Pereira Dias" })).toBe(
      "*Sueli disse:*",
    );
  });

  it("usa a identificação própria das mensagens automáticas", () => {
    expect(buildSignatureLine(DEFAULT_SIGNATURE, { full_name: "Sabrina" }, true)).toBe(
      "*Assistente Virtual disse:*",
    );
  });

  it("não identifica quando desligado ou sem nome", () => {
    expect(buildSignatureLine({ ...DEFAULT_SIGNATURE, enabled: false }, { full_name: "Ana" })).toBeNull();
    expect(buildSignatureLine(DEFAULT_SIGNATURE, { full_name: "  " })).toBeNull();
  });

  it("monta o texto final com linha em branco", () => {
    expect(applySignature("Olá!", "*Sabrina disse:*")).toBe("*Sabrina disse:*\n\nOlá!");
  });

  it("não duplica a identificação em reenvio", () => {
    const assinado = applySignature("Olá!", "*Sabrina disse:*");
    expect(applySignature(assinado, "*Sabrina disse:*")).toBe(assinado);
    expect(hasSignature(assinado, "*Sabrina disse:*")).toBe(true);
  });

  it("mantém o texto quando não há identificação", () => {
    expect(applySignature("Olá!", null)).toBe("Olá!");
  });
});
