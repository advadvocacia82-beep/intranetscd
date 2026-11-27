/**
 * RotaDoc — proteções de execução: timeout, trava contra execução duplicada e
 * validação de lote. Funções puras/testáveis, sem dependência de UI.
 */

export const TIMEOUT_PADRAO_MS = 8 * 60 * 1000;
export const MAX_ARQUIVOS_LOTE = 30;
export const MAX_BYTES_LOTE = 300 * 1024 * 1024;

export class TimeoutOperacaoError extends Error {
  constructor(rotulo: string) {
    super(`A operação "${rotulo}" demorou demais e foi interrompida. Tente com um arquivo menor ou menos páginas.`);
    this.name = "TimeoutOperacaoError";
  }
}

export class ExecucaoEmAndamentoError extends Error {
  constructor() {
    super("Já existe um processamento em andamento. Aguarde a conclusão.");
    this.name = "ExecucaoEmAndamentoError";
  }
}

/** Cancelamento pedido pelo usuário — não é erro, o arquivo original fica intacto. */
export class OperacaoCanceladaError extends Error {
  constructor() {
    super("Processamento cancelado. O arquivo original continua intacto.");
    this.name = "OperacaoCanceladaError";
  }
}

export function foiCancelado(e: unknown): boolean {
  return e instanceof OperacaoCanceladaError
    || (e as { name?: string })?.name === "OperacaoCanceladaError"
    || (e as { name?: string })?.name === "AbortError";
}

/** Interrompe o laço de processamento assim que o usuário clica em cancelar. */
export function checarCancelamento(signal?: AbortSignal) {
  if (signal?.aborted) throw new OperacaoCanceladaError();
}

/** Interrompe a promessa após `ms` com mensagem clara, sem travar a tela. */
export function comTimeout<T>(
  promessa: Promise<T>,
  rotulo: string,
  ms: number = TIMEOUT_PADRAO_MS,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new TimeoutOperacaoError(rotulo)), ms);
    promessa.then(
      (v) => { clearTimeout(id); resolve(v); },
      (e) => { clearTimeout(id); reject(e); },
    );
  });
}

/** Trava simples: uma execução por vez; chamadas concorrentes são recusadas. */
export function criarTrava() {
  let ocupado = false;
  return {
    get ocupado() { return ocupado; },
    async executar<T>(fn: () => Promise<T>): Promise<T> {
      if (ocupado) throw new ExecucaoEmAndamentoError();
      ocupado = true;
      // Sinal global: enquanto houver arquivo em processamento, o recarregamento automático por nova
      // publicação (main.tsx) NÃO recarrega a página — isso apagaria os arquivos e o trabalho do usuário.
      const g = globalThis as unknown as { __processandoArquivos?: number };
      g.__processandoArquivos = (g.__processandoArquivos || 0) + 1;
      try {
        return await fn();
      } finally {
        ocupado = false;
        g.__processandoArquivos = Math.max(0, (g.__processandoArquivos || 1) - 1);
      }
    },
  };
}

export interface ResultadoValidacaoLote {
  ok: boolean;
  erro?: string;
}

/** Valida quantidade e peso total do lote antes de começar o processamento. */
export function validarLote(
  arquivos: { name: string; size: number }[],
  opcoes: { maxArquivos?: number; maxBytesTotal?: number } = {},
): ResultadoValidacaoLote {
  const maxArquivos = opcoes.maxArquivos ?? MAX_ARQUIVOS_LOTE;
  const maxBytes = opcoes.maxBytesTotal ?? MAX_BYTES_LOTE;

  if (!arquivos.length) return { ok: false, erro: "Selecione pelo menos um arquivo." };
  if (arquivos.length > maxArquivos) {
    return { ok: false, erro: `Envie no máximo ${maxArquivos} arquivos por vez.` };
  }
  const total = arquivos.reduce((s, f) => s + (f.size || 0), 0);
  if (total > maxBytes) {
    return {
      ok: false,
      erro: `O total dos arquivos (${(total / 1024 / 1024).toFixed(0)} MB) passa do limite de ${(maxBytes / 1024 / 1024).toFixed(0)} MB.`,
    };
  }
  const vazio = arquivos.find((f) => !f.size);
  if (vazio) return { ok: false, erro: `O arquivo "${vazio.name}" está vazio.` };

  return { ok: true };
}

/** Mensagem amigável para qualquer falha vinda das bibliotecas de PDF. */
export function mensagemErro(e: unknown): string {
  const bruta = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  const t = bruta.toLowerCase();
  if (!bruta) return "Não foi possível concluir a operação.";
  if (t.includes("password")) return "Este PDF está protegido por senha. Remova a senha primeiro.";
  if (
    t.includes("invalid pdf") ||
    t.includes("failed to parse") ||
    t.includes("corrupt") ||
    t.includes("reading 'pages'") ||
    t.includes("no pdf header") ||
    t.includes("cannot read properties of undefined")
  ) {
    return "O arquivo parece corrompido ou não é um PDF válido. Tente abrir e salvar o PDF novamente antes de enviar.";
  }
  if (t.includes("vazio") || t.includes("empty")) return "O arquivo está vazio. Selecione outro PDF.";
  // OCR (tesseract) baixa seus arquivos de reconhecimento da internet: falha de rede não é "recarregue a página".
  if (t.includes("tesseract") || t.includes("importscripts") || t.includes("traineddata") || t.includes("jsdelivr")) {
    return "O reconhecimento de texto (OCR) não conseguiu baixar os arquivos de leitura. Verifique a internet (ou o bloqueio da rede) e tente de novo.";
  }
  if (t.includes("worker") || t.includes("dynamically imported module")) {
    return "O leitor de PDF não carregou. Recarregue a página e tente de novo.";
  }
  if (t.includes("out of memory") || t.includes("allocation")) {
    return "O arquivo é grande demais para o navegador. Divida em partes menores.";
  }
  return bruta;
}
