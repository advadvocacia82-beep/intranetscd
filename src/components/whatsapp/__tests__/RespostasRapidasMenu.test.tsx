import { describe, expect, it, vi } from "vitest";
import { createRef } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { RespostasRapidasMenu, type RespostasRapidasMenuHandle } from "../RespostasRapidasMenu";
import type { RespostaRapida } from "@/lib/whatsapp/respostasRapidas";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});

const r = (o: Partial<RespostaRapida>): RespostaRapida => ({
  id: o.codigo!, setor: "comercial", etapa_id: "e1", titulo: null, tipo: "texto", conteudo: "", arquivo_path: null,
  arquivo_nome: null, arquivo_mime: null, ordem: 0, ativo: true, codigo: "X", ...o,
});
const respostas = [
  r({ codigo: "D1-T1-M1.1", ordem: 1, conteudo: "Olá, {primeiro_nome}!" }),
  r({ codigo: "D1-AUDIO", ordem: 2, tipo: "audio", arquivo_path: "comercial/a.ogg", arquivo_nome: "boas-vindas.ogg" }),
];
const etapas = [{ id: "e1", setor: "comercial", nome: "Cadência SDR", ordem: 1 }];
const tecla = (ref: any, key: string) => {
  let usou = false;
  act(() => { usou = ref.current!.tecla({ key, shiftKey: false, preventDefault: () => {} } as any); });
  return usou;
};

describe("RespostasRapidasMenu", () => {
  it("mostra grupo, prévia com variável e escolhe com Enter", () => {
    const ref = createRef<RespostasRapidasMenuHandle>();
    const onEscolher = vi.fn();
    render(<RespostasRapidasMenu ref={ref} termo="" etapas={etapas} respostas={respostas}
      variaveis={{ nome: "MAURO RAMOS" }} onEscolher={onEscolher} onFechar={() => {}} onGerenciar={() => {}} />);
    expect(screen.getByText("Cadência SDR")).toBeTruthy();
    expect(screen.getByText("Olá, Mauro!")).toBeTruthy();
    expect(tecla(ref, "ArrowDown")).toBe(true);
    expect(tecla(ref, "Enter")).toBe(true);
    expect(onEscolher).toHaveBeenCalledWith(expect.objectContaining({ codigo: "D1-AUDIO" }));
  });
  it("filtra pelo termo, Esc fecha e letras comuns seguem para o campo", () => {
    const ref = createRef<RespostasRapidasMenuHandle>();
    const onFechar = vi.fn();
    render(<RespostasRapidasMenu ref={ref} termo="audio" etapas={etapas} respostas={respostas}
      variaveis={{}} onEscolher={() => {}} onFechar={onFechar} onGerenciar={() => {}} />);
    expect(screen.queryByText("/D1-T1-M1.1")).toBeNull();
    expect(tecla(ref, "a")).toBe(false);
    expect(tecla(ref, "Escape")).toBe(true);
    expect(onFechar).toHaveBeenCalled();
  });
  it("clique escolhe e lista vazia oferece cadastro", () => {
    const onGerenciar = vi.fn();
    const { rerender } = render(<RespostasRapidasMenu termo="" etapas={etapas} respostas={[]} variaveis={{}}
      onEscolher={() => {}} onFechar={() => {}} onGerenciar={onGerenciar} />);
    fireEvent.mouseDown(screen.getByText("Cadastrar respostas"));
    expect(onGerenciar).toHaveBeenCalled();
    const onEscolher = vi.fn();
    rerender(<RespostasRapidasMenu termo="" etapas={etapas} respostas={respostas} variaveis={{}}
      onEscolher={onEscolher} onFechar={() => {}} onGerenciar={() => {}} />);
    fireEvent.mouseDown(screen.getAllByText("/D1-T1-M1.1")[0]);
    expect(onEscolher).toHaveBeenCalledWith(expect.objectContaining({ codigo: "D1-T1-M1.1" }));
  });
});
