/**
 * Cliente único da Z-API (server-side).
 * Toda chamada à Z-API do projeto deve passar por aqui: os secrets ficam
 * centralizados, o header Client-Token é obrigatório e a falta de qualquer
 * credencial gera erro claro (nunca segue silenciosamente).
 *
 * Documentação: https://developer.z-api.io
 */

export type ZapiSector = "atendimento" | "comercial";

export interface ZapiCredentials {
  sector: ZapiSector;
  instanceId: string;
  token: string;
  clientToken: string;
}

export function normalizeSector(value: unknown): ZapiSector {
  return String(value || "atendimento").toLowerCase() === "comercial"
    ? "comercial"
    : "atendimento";
}

/** Nome dos secrets de cada setor (o escritório é o padrão do módulo). */
export function secretNames(sector: ZapiSector) {
  const sufixo = sector === "comercial" ? "_COMERCIAL" : "";
  return {
    instanceId: `ZAPI_INSTANCE_ID${sufixo}`,
    token: `ZAPI_TOKEN${sufixo}`,
    clientToken: `ZAPI_CLIENT_TOKEN${sufixo}`,
  };
}

/** Presença dos secrets (sem revelar valor) — usado na tela de diagnóstico. */
export function secretsPresence(sector: ZapiSector) {
  const nomes = secretNames(sector);
  return Object.entries(nomes).map(([campo, nome]) => ({
    campo,
    secret: nome,
    configurado: Boolean(Deno.env.get(nome)),
  }));
}

export function maskSecret(value: string | null | undefined): string {
  const v = String(value || "");
  if (!v) return "ausente";
  return `****${v.slice(-4)}`;
}

export class ZapiConfigError extends Error {
  missing: string[];
  sector: ZapiSector;
  constructor(sector: ZapiSector, missing: string[]) {
    super(
      `Credenciais da Z-API ausentes para o setor ${sector}: ${missing.join(", ")}`,
    );
    this.name = "ZapiConfigError";
    this.missing = missing;
    this.sector = sector;
  }
}

export function getZapiCredentials(sectorRaw: unknown = "atendimento"): ZapiCredentials {
  const sector = normalizeSector(sectorRaw);
  const nomes = secretNames(sector);
  const instanceId = Deno.env.get(nomes.instanceId) || "";
  const token = Deno.env.get(nomes.token) || "";
  const clientToken = Deno.env.get(nomes.clientToken) || "";

  const missing: string[] = [];
  if (!instanceId) missing.push(nomes.instanceId);
  if (!token) missing.push(nomes.token);
  if (!clientToken) missing.push(nomes.clientToken);
  if (missing.length) throw new ZapiConfigError(sector, missing);

  return { sector, instanceId, token, clientToken };
}

export function zapiBaseUrl(creds: ZapiCredentials): string {
  return `https://api.z-api.io/instances/${creds.instanceId}/token/${creds.token}`;
}

export function zapiHeaders(creds: ZapiCredentials): Record<string, string> {
  return {
    "Client-Token": creds.clientToken,
    "Content-Type": "application/json",
  };
}

export interface ZapiCallResult<T = any> {
  ok: boolean;
  http: number;
  data: T | null;
  latencyMs: number;
  endpoint: string;
  /** Corpo enviado, já sem qualquer credencial. */
  request: unknown;
  error?: string;
}

/** Chamada crua à Z-API. `path` começa com "/" (ex.: "/send-text"). */
export async function zapiCall<T = any>(
  creds: ZapiCredentials,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<ZapiCallResult<T>> {
  const started = Date.now();
  const method = init.method || (init.body ? "POST" : "GET");
  try {
    const res = await fetch(`${zapiBaseUrl(creds)}${path}`, {
      method,
      headers: zapiHeaders(creds),
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const data = (await res.json().catch(() => null)) as any;
    const semErroLogico = !data?.error;
    return {
      ok: res.ok && semErroLogico,
      http: res.status,
      data,
      latencyMs: Date.now() - started,
      endpoint: path,
      request: init.body ?? null,
      error: res.ok && semErroLogico ? undefined : String(data?.error || data?.message || `HTTP ${res.status}`),
    };
  } catch (e) {
    return {
      ok: false,
      http: 0,
      data: null,
      latencyMs: Date.now() - started,
      endpoint: path,
      request: init.body ?? null,
      error: String((e as Error)?.message || e),
    };
  }
}

/**
 * Confirma que o número existe no WhatsApp antes de enviar.
 * A Z-API aceita o envio e devolve messageId mesmo para número inexistente —
 * era esse o caso de "aparece enviado no sistema e não chega ao cliente".
 * Endpoint oficial: GET /phone-exists/{phone}
 */
export async function phoneExists(
  creds: ZapiCredentials,
  phone: string,
): Promise<{ checked: boolean; exists: boolean | null; data: any; http: number }> {
  const r = await zapiCall(creds, `/phone-exists/${encodeURIComponent(phone)}`);
  const bruto = r.data as any;
  const valor =
    typeof bruto?.exists === "boolean"
      ? bruto.exists
      : typeof bruto?.existsWhatsapp === "boolean"
        ? bruto.existsWhatsapp
        : null;
  return { checked: r.http > 0 && !!bruto, exists: valor, data: bruto, http: r.http };
}
