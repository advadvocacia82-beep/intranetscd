const DOMINIO_OFICIAL = "https://intranetscd.lovable.app";

function semBarraFinal(valor: string): string {
  return valor.trim().replace(/\/+$/, "");
}

/**
 * Origem canônica dos links enviados a pessoas externas.
 * O fallback oficial impede que Preview, localhost ou iframe virem links públicos.
 */
export function publicAppUrl(): string {
  const configurada = semBarraFinal(String(import.meta.env.VITE_PUBLIC_APP_URL ?? ""));
  if (configurada && !/id-preview--/i.test(configurada)) return configurada;
  return DOMINIO_OFICIAL;
}

export function ehDominioPreview(hostname: string): boolean {
  return /^id-preview--.+\.lovable\.app$/i.test(hostname);
}

/** Mantém caminho, parâmetros e hash ao sair de um endereço Preview antigo. */
export function urlCanonicaDoLocal(local: Pick<Location, "pathname" | "search" | "hash">): string {
  return `${publicAppUrl()}${local.pathname}${local.search}${local.hash}`;
}
