// Conector OPCIONAL do PrintNode (impressão direta numa impressora do escritório, sem clique).
// Fica DESLIGADO: só funciona se PRINTNODE_ATIVO="true" e as credenciais PRINTNODE_API_KEY e
// PRINTNODE_PRINTER_ID forem cadastradas nos segredos do projeto. Sem isso, nunca chama a rede.
declare const Deno: any;

export function printNodeLigado(): boolean {
  try {
    return Deno.env.get("PRINTNODE_ATIVO") === "true" && !!Deno.env.get("PRINTNODE_API_KEY") && !!Deno.env.get("PRINTNODE_PRINTER_ID");
  } catch { return false; }
}

export async function imprimirNoPrintNode(pdfBase64: string, titulo: string): Promise<{ ok: boolean; motivo?: string; id?: number }> {
  if (!printNodeLigado()) return { ok: false, motivo: "PrintNode desligado" };
  try {
    const r = await fetch("https://api.printnode.com/printjobs", {
      method: "POST", signal: AbortSignal.timeout(8_000),
      headers: { Authorization: "Basic " + btoa(`${Deno.env.get("PRINTNODE_API_KEY")}:`), "Content-Type": "application/json" },
      body: JSON.stringify({ printerId: Number(Deno.env.get("PRINTNODE_PRINTER_ID")), title: titulo, contentType: "pdf_base64", content: pdfBase64, source: "Intranet SCD" }),
    });
    if (!r.ok) return { ok: false, motivo: `PrintNode respondeu ${r.status}` };
    return { ok: true, id: Number(await r.text()) || undefined };
  } catch (e) {
    return { ok: false, motivo: (e as Error).message };
  }
}
