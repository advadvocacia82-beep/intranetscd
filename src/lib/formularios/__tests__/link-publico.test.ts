import { describe, expect, it, vi } from "vitest";
import { linkPublico } from "@/lib/formularios/tipos";
import { ehDominioPreview, urlCanonicaDoLocal } from "@/config/publicAppUrl";

describe("links públicos dos formulários", () => {
  it("sempre usa o domínio oficial e preserva o token", () => {
    const token = "ed72eeb2e89cfbf0cca9bf2ec4e71d208fba3b983ee8787a";
    expect(linkPublico(token)).toBe(`https://intranetscd.lovable.app/f/${token}`);
  });

  it("reconhece somente hosts Preview e preserva caminho, busca e hash", () => {
    expect(ehDominioPreview("id-preview--9d6623ef-93ac-42f4-83ea-d0729d983bbe.lovable.app")).toBe(true);
    expect(ehDominioPreview("intranetscd.lovable.app")).toBe(false);
    expect(urlCanonicaDoLocal({ pathname: "/f/token-original", search: "?origem=qr", hash: "#inicio" } as Location))
      .toBe("https://intranetscd.lovable.app/f/token-original?origem=qr#inicio");
  });
});