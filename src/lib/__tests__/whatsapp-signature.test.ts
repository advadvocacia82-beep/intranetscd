import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIGNATURE,
  applySignature,
  buildSignatureLine,
  hasSignature,
} from "@/lib/whatsapp-signature";

describe("identificação do colaborador", () => {
  it("usa o primeiro nome por padrão", () => {
    expect(buildSignatureLine(DEFAULT_SIGNATURE, { full_name: "Sabrina Souza Lima" })).toBe(
      "*Sabrina | Equipe Dra. Sueli:*",
    );
  });

  it("usa nome completo quando configurado", () => {
    const line = buildSignatureLine(
      { ...DEFAULT_SIGNATURE, use_full_name: true },
      { full_name: "Sabrina Souza" },
    );
    expect(line).toBe("*Sabrina Souza | Equipe Dra. Sueli:*");
  });

  it("inclui o setor quando pedido", () => {
    const line = buildSignatureLine(
      { ...DEFAULT_SIGNATURE, include_cargo: true },
      { full_name: "Sabrina Souza", cargo: "Atendimento" },
    );
    expect(line).toBe("*Sabrina (Atendimento) | Equipe Dra. Sueli:*");
  });

  it("assina a Dra. Sueli com o nome profissional", () => {
    expect(buildSignatureLine(DEFAULT_SIGNATURE, { full_name: "Sueli Pereira Dias" })).toBe(
      "*Dra. Sueli Pereira Dias:*",
    );
  });

  it("usa a identificação própria das mensagens automáticas", () => {
    expect(buildSignatureLine(DEFAULT_SIGNATURE, { full_name: "Sabrina" }, true)).toBe(
      "*Assistente Virtual | Equipe Dra. Sueli:*",
    );
  });

  it("não identifica quando desligado ou sem nome", () => {
    expect(buildSignatureLine({ ...DEFAULT_SIGNATURE, enabled: false }, { full_name: "Ana" })).toBeNull();
    expect(buildSignatureLine(DEFAULT_SIGNATURE, { full_name: "  " })).toBeNull();
  });

  it("monta o texto final com linha em branco", () => {
    expect(applySignature("Olá!", "*Sabrina | Equipe Dra. Sueli:*")).toBe(
      "*Sabrina | Equipe Dra. Sueli:*\n\nOlá!",
    );
  });

  it("não duplica a identificação em reenvio", () => {
    const assinado = applySignature("Olá!", "*Sabrina | Equipe Dra. Sueli:*");
    expect(applySignature(assinado, "*Sabrina | Equipe Dra. Sueli:*")).toBe(assinado);
    expect(hasSignature(assinado, "*Sabrina | Equipe Dra. Sueli:*")).toBe(true);
  });

  it("mantém o texto quando não há identificação", () => {
    expect(applySignature("Olá!", null)).toBe("Olá!");
  });
});
