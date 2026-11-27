import { describe, expect, it, vi } from "vitest";
import {
  ExecucaoEmAndamentoError,
  TimeoutOperacaoError,
  comTimeout,
  criarTrava,
  mensagemErro,
  validarLote,
} from "@/lib/rotadoc-guard";

describe("comTimeout", () => {
  it("resolve normalmente antes do prazo", async () => {
    await expect(comTimeout(Promise.resolve("ok"), "teste", 50)).resolves.toBe("ok");
  });

  it("interrompe com mensagem clara ao estourar o prazo", async () => {
    vi.useFakeTimers();
    const nunca = new Promise<void>(() => {});
    const p = comTimeout(nunca, "juntar PDFs", 1000);
    const assercao = expect(p).rejects.toBeInstanceOf(TimeoutOperacaoError);
    await vi.advanceTimersByTimeAsync(1001);
    await assercao;
    vi.useRealTimers();
  });

  it("propaga o erro original", async () => {
    await expect(comTimeout(Promise.reject(new Error("falhou")), "x", 50)).rejects.toThrow("falhou");
  });
});

describe("criarTrava", () => {
  it("recusa execução duplicada enquanto a primeira roda", async () => {
    const trava = criarTrava();
    let liberar: () => void = () => {};
    const primeira = trava.executar(() => new Promise<string>((r) => { liberar = () => r("um"); }));
    await expect(trava.executar(async () => "dois")).rejects.toBeInstanceOf(ExecucaoEmAndamentoError);
    liberar();
    await expect(primeira).resolves.toBe("um");
  });

  it("libera a trava mesmo quando a operação falha", async () => {
    const trava = criarTrava();
    await expect(trava.executar(async () => { throw new Error("erro"); })).rejects.toThrow("erro");
    expect(trava.ocupado).toBe(false);
    await expect(trava.executar(async () => "ok")).resolves.toBe("ok");
  });
});

describe("validarLote", () => {
  const f = (name: string, size: number) => ({ name, size });

  it("aceita lote válido", () => {
    expect(validarLote([f("a.pdf", 1000)]).ok).toBe(true);
  });

  it("recusa lote vazio, arquivo vazio, excesso de arquivos e peso total", () => {
    expect(validarLote([]).ok).toBe(false);
    expect(validarLote([f("a.pdf", 0)]).ok).toBe(false);
    expect(validarLote([f("a.pdf", 1), f("b.pdf", 1)], { maxArquivos: 1 }).ok).toBe(false);
    expect(validarLote([f("a.pdf", 10)], { maxBytesTotal: 5 }).ok).toBe(false);
  });
});

describe("mensagemErro", () => {
  it("traduz falhas conhecidas das bibliotecas de PDF", () => {
    expect(mensagemErro(new Error("Invalid PDF structure"))).toMatch(/corrompido/);
    expect(mensagemErro(new Error("No password given"))).toMatch(/senha/);
    expect(mensagemErro(new Error("Failed to fetch dynamically imported module"))).toMatch(/leitor de PDF/);
    expect(mensagemErro(undefined)).toMatch(/Não foi possível/);
  });
});

import { mensagemErro as mensagemErroOcr } from "@/lib/rotadoc-guard";
describe("mensagemErro — OCR sem rede", () => {
  it("falha do tesseract não manda recarregar a página", () => {
    const m = mensagemErroOcr(new Error("importScripts failed: https://cdn.jsdelivr.net/npm/tesseract.js@v7.0.0/dist/worker.min.js"));
    expect(m).toMatch(/OCR/);
    expect(m).not.toMatch(/Recarregue/);
  });
});
