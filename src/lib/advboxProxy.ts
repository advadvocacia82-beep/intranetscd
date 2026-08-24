/**
 * Cliente de leitura da API ADVBox pela edge function `advbox-proxy`.
 *
 * O token do ADVBox nunca chega ao navegador: o proxy é que o injeta.
 * Toda chamada vai com o JWT do usuário logado (o proxy exige usuário aprovado).
 */

import { supabase } from "@/integrations/supabase/client";

export class AdvboxProxyError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "AdvboxProxyError";
  }
}

export async function advboxProxyGet<T = unknown>(
  endpoint: string,
  params?: Record<string, string>,
): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) throw new AdvboxProxyError("Sessão expirada. Entre novamente para continuar.");

  const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
  const query = new URLSearchParams({ endpoint, ...(params ?? {}) });
  const url = `https://${projectId}.supabase.co/functions/v1/advbox-proxy?${query.toString()}`;

  let resposta: Response;
  try {
    resposta = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
    });
  } catch (e) {
    throw new AdvboxProxyError(
      "Não foi possível falar com o ADVBOX agora. Verifique a conexão e tente de novo.",
    );
  }

  const contentType = resposta.headers.get("content-type") ?? "";
  const bruto = await resposta.text();
  let parsed: unknown = null;
  if (contentType.includes("application/json") && bruto) {
    try {
      parsed = JSON.parse(bruto);
    } catch {
      parsed = null;
    }
  }

  if (!resposta.ok || parsed === null) {
    const msg =
      (parsed as { error?: string; message?: string })?.error ??
      (parsed as { message?: string })?.message ??
      "O ADVBOX não respondeu como esperado. Tente novamente em alguns instantes.";
    console.error("[advboxProxyGet] falha", {
      endpoint,
      status: resposta.status,
      previa: bruto.slice(0, 200),
    });
    throw new AdvboxProxyError(msg, resposta.status);
  }

  return parsed as T;
}
