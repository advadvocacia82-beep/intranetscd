// Conector OPCIONAL do PrintNode (impressão direta numa impressora do escritório, sem clique).
// Fica DESLIGADO: só funciona se os três segredos existirem no servidor —
//   PRINTNODE_ATIVO=1, PRINTNODE_API_KEY e PRINTNODE_PRINTER_ID.
// Sem eles a função devolve null e a nota segue para a fila "Para imprimir" da tela.

export function printNodeConfigurado(): boolean {
  return Deno.env.get("PRINTNODE_ATIVO") === "1" && !!Deno.env.get("PRINTNODE_API_KEY") && !!Deno.env.get("PRINTNODE_PRINTER_ID");
}

function base64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function imprimirNoPrintNode(pdf: Uint8Array, titulo: string): Promise<{ ok: boolean; erro?: string } | null> {
  if (!printNodeConfigurado()) return null;
  try {
    const res = await fetch("https://api.printnode.com/printjobs", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${Deno.env.get("PRINTNODE_API_KEY")}:`)}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        printerId: Number(Deno.env.get("PRINTNODE_PRINTER_ID")), title: titulo, contentType: "pdf_base64",
        content: base64(pdf), source: "Intranet ScD — NFS-e",
      }),
    });
    if (!res.ok) return { ok: false, erro: `PrintNode HTTP ${res.status}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: (e as Error).message };
  }
}
