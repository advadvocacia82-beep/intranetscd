import { afterEach, describe, expect, it, vi } from "vitest";
import { paginateAll } from "../../../supabase/functions/_shared/advbox";

function apiFalsa(lista: () => Array<{ id: number }>, maxPorPagina: number, aoChamar?: (n: number) => void) {
  let n = 0;
  return vi.fn(async (url: string) => {
    n++;
    aoChamar?.(n);
    const u = new URL(url);
    const limit = Math.min(Number(u.searchParams.get("limit")), maxPorPagina);
    const offset = Number(u.searchParams.get("offset"));
    const atual = lista();
    return new Response(JSON.stringify({ totalCount: atual.length, data: atual.slice(offset, offset + limit) }), { status: 200 });
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("paginateAll", () => {
  it("anda no tamanho real da página quando o ADVBox devolve menos que o pedido", async () => {
    const todos = Array.from({ length: 250 }, (_, i) => ({ id: i + 1 }));
    vi.stubGlobal("fetch", apiFalsa(() => todos, 100));
    const r = await paginateAll("posts", "t", { pageSize: 200 });
    expect(r.items).toHaveLength(250);
    expect(r.complete).toBe(true);
  }, 20000);

  it("recupera itens que escorregam quando a lista anda no meio da coleta", async () => {
    let todos = Array.from({ length: 30 }, (_, i) => ({ id: i + 1 }));
    // depois da 1ª página, 3 itens do começo são concluídos e saem da lista
    vi.stubGlobal("fetch", apiFalsa(() => todos, 10, (n) => { if (n === 1) setTimeout(() => {}, 0); if (n === 2) todos = todos.slice(3); }));
    const r = await paginateAll("posts", "t", { pageSize: 10 });
    const ids = new Set(r.items.map((x: any) => x.id));
    // todos os que continuam abertos foram recebidos, sem repetição
    for (const t of todos) expect(ids.has(t.id)).toBe(true);
    expect(r.items.length).toBe(ids.size);
  }, 20000);

  it("marca incompleta quando uma página falha sempre", async () => {
    const todos = Array.from({ length: 30 }, (_, i) => ({ id: i + 1 }));
    const base = apiFalsa(() => todos, 10);
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      url.includes("offset=10") ? new Response("erro", { status: 500 }) : base(url)));
    const r = await paginateAll("posts", "t", { pageSize: 10 });
    expect(r.complete).toBe(false);
  }, 60000);
});

import { dataAdvbox } from "../../../supabase/functions/_shared/advbox";
describe("dataAdvbox", () => {
  it("data sem hora vira meio-dia de Fortaleza (não volta um dia)", () => {
    const v = dataAdvbox("2026-12-11")!;
    expect(new Date(v).toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" })).toBe("2026-12-11");
  });
  it("hora sem fuso é hora de Fortaleza", () => {
    expect(new Date(dataAdvbox("2026-12-11 22:30:00")!).toISOString()).toBe("2026-12-12T01:30:00.000Z");
  });
  it("mantém fuso explícito e ignora vazio", () => {
    expect(dataAdvbox("2026-12-11T10:00:00Z")).toBe("2026-12-11T10:00:00Z");
    expect(dataAdvbox("")).toBeNull();
    expect(dataAdvbox("0000-00-00")).toBeNull();
  });
});
