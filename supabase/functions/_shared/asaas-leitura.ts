// TRAVA ESTRUTURAL: tudo que emite 2ª via/carnê só pode LER a API do Asaas.
// Qualquer tentativa de POST/PUT/PATCH/DELETE por essas rotas falha aqui,
// antes de sair da função — assim nenhuma cobrança é criada ou alterada.
import { asaasFetch, asaasFetchBinary } from "./asaas-client.ts";

const METODOS_PROIBIDOS = /^(POST|PUT|PATCH|DELETE)$/i;

export class AsaasEscritaBloqueadaError extends Error {
  constructor(metodo: string, path: string) {
    super(
      `Operação bloqueada: a rota de consulta/2ª via tentou ${metodo.toUpperCase()} em ${path}. ` +
        "Segunda via é somente leitura — nenhuma cobrança pode ser criada ou alterada aqui.",
    );
    this.name = "AsaasEscritaBloqueadaError";
  }
}

function garantirLeitura(path: string, init: RequestInit) {
  const metodo = String(init.method ?? "GET");
  if (METODOS_PROIBIDOS.test(metodo)) throw new AsaasEscritaBloqueadaError(metodo, path);
  if (init.body) throw new AsaasEscritaBloqueadaError("com corpo", path);
}

/** GET no Asaas, com trava de escrita. */
export function asaasLer<T = any>(path: string, init: RequestInit = {}) {
  garantirLeitura(path, init);
  return asaasFetch<T>(path, { ...init, method: "GET", body: undefined });
}

/** GET binário (PDF do boleto/carnê) no Asaas, com trava de escrita. */
export function asaasLerBinario(path: string, init: RequestInit = {}) {
  garantirLeitura(path, init);
  return asaasFetchBinary(path, { ...init, method: "GET", body: undefined });
}

/** GET binário para URL oficial devolvida pelo próprio Asaas, sem credenciais. */
export function asaasLerUrlBinario(url: string, init: RequestInit = {}) {
  garantirLeitura(url, init);
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || (parsed.hostname !== "asaas.com" && !parsed.hostname.endsWith(".asaas.com"))) {
    throw new Error("URL de boleto não pertence ao Asaas.");
  }
  return fetch(parsed.toString(), {
    ...init,
    method: "GET",
    body: undefined,
    headers: { Accept: "application/pdf", "User-Agent": "IntranetSCD/1.0", ...(init.headers ?? {}) },
    redirect: "follow",
  });
}
