// docai/clientFolder.ts — vínculo entre clientes (advbox_clients) e pastas do Drive.
import { adminClient } from "../drive-global.ts";
import { driveToken, listChildren, pastaOficialId, FOLDER_MIME, gfetch } from "./drive.ts";

export function normalizarNome(s: string): string {
  return String(s || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function digitos(s: string): string {
  return String(s || "").replace(/\D/g, "");
}

interface Cliente { advbox_id: number; name: string; document: string | null }

/**
 * Varre a Pasta Oficial do Escritório e vincula cada subpasta ao cliente
 * correspondente (por CPF/CNPJ e, na ausência, por nome normalizado).
 */
export async function sincronizarPastas(opts: { profundidade?: number } = {}) {
  const sb = adminClient();
  const raiz = await pastaOficialId();
  if (!raiz) throw new Error("Pasta Oficial do Escritório não configurada");

  const token = await driveToken();

  // clientes (paginado — a base tem milhares)
  const clientes: Cliente[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb
      .from("advbox_clients")
      .select("advbox_id, name, document")
      .range(de, de + 999);
    if (error) throw new Error(error.message);
    clientes.push(...((data ?? []) as Cliente[]));
    if (!data || data.length < 1000) break;
  }

  const porDoc = new Map<string, Cliente>();
  const porNome = new Map<string, Cliente[]>();
  for (const c of clientes) {
    const d = digitos(c.document || "");
    if (d.length === 11 || d.length === 14) if (!porDoc.has(d)) porDoc.set(d, c);
    const n = normalizarNome(c.name);
    if (n) porNome.set(n, [...(porNome.get(n) ?? []), c]);
  }

  // pastas candidatas: filhas diretas da raiz e, opcionalmente, um nível abaixo
  const profundidade = opts.profundidade ?? 2;
  const candidatas: Array<{ id: string; name: string }> = [];
  const nivel1 = (await listChildren(token, raiz)).filter((f) => f.mimeType === FOLDER_MIME);
  candidatas.push(...nivel1.map((f) => ({ id: f.id, name: f.name })));

  if (profundidade >= 2) {
    for (const pasta of nivel1) {
      // subpastas de agrupamento (ex.: "CLIENTES", "A-E") também são varridas
      try {
        const filhas = (await listChildren(token, pasta.id)).filter((f) => f.mimeType === FOLDER_MIME);
        candidatas.push(...filhas.map((f) => ({ id: f.id, name: f.name })));
      } catch { /* ignora pasta inacessível */ }
    }
  }

  let vinculadas = 0, semCliente = 0;
  const usados = new Set<number>();
  const linhas: any[] = [];

  for (const pasta of candidatas) {
    const doc = digitos(pasta.name);
    let cliente: Cliente | undefined;
    let via = "";

    const docLimpo = doc.length > 14 ? doc.slice(-11) : doc;
    if ((docLimpo.length === 11 || docLimpo.length === 14) && porDoc.has(docLimpo)) {
      cliente = porDoc.get(docLimpo);
      via = "cpf";
    }
    if (!cliente) {
      const nomePasta = normalizarNome(pasta.name.replace(/[-–—]?\s*\d[\d.\-\/]{8,}\s*$/, ""));
      if (nomePasta.length >= 6) {
        const exato = porNome.get(nomePasta);
        if (exato && exato.length === 1) { cliente = exato[0]; via = "nome"; }
        else if (!exato) {
          const parciais = [...porNome.entries()].filter(([n]) => n === nomePasta || n.startsWith(nomePasta + " ") || nomePasta.startsWith(n + " "));
          if (parciais.length === 1 && parciais[0][1].length === 1) { cliente = parciais[0][1][0]; via = "nome_parcial"; }
        }
      }
    }

    if (!cliente || usados.has(cliente.advbox_id)) { semCliente++; continue; }
    usados.add(cliente.advbox_id);
    vinculadas++;
    linhas.push({
      client_id: cliente.advbox_id,
      client_name: cliente.name,
      client_cpf: digitos(cliente.document || "") || null,
      folder_id: pasta.id,
      folder_name: pasta.name,
      matched_by: via,
      updated_at: new Date().toISOString(),
    });
  }

  for (let i = 0; i < linhas.length; i += 200) {
    const { error } = await sb
      .from("docai_client_folders")
      .upsert(linhas.slice(i, i + 200), { onConflict: "client_id" });
    if (error) throw new Error(error.message);
  }

  return { pastasVarridas: candidatas.length, vinculadas, semCliente };
}

/** Garante o vínculo de um cliente específico, criando-o na hora se preciso. */
export async function pastaDoCliente(clientId: number): Promise<{ folderId: string; folderName: string } | null> {
  const sb = adminClient();
  const { data } = await sb
    .from("docai_client_folders")
    .select("folder_id, folder_name")
    .eq("client_id", clientId)
    .maybeSingle();
  if (data?.folder_id) return { folderId: data.folder_id, folderName: data.folder_name ?? "" };

  const { data: cliente } = await sb
    .from("advbox_clients")
    .select("advbox_id, name, document")
    .eq("advbox_id", clientId)
    .maybeSingle();
  if (!cliente) return null;

  const raiz = await pastaOficialId();
  if (!raiz) return null;
  const token = await driveToken();

  const alvoDoc = digitos(cliente.document || "");
  const alvoNome = normalizarNome(cliente.name);

  const filas: string[] = [raiz];
  for (let nivel = 0; nivel < 2 && filas.length; nivel++) {
    const atual = [...filas];
    filas.length = 0;
    for (const id of atual) {
      let pastas: Array<{ id: string; name: string }> = [];
      try {
        pastas = (await listChildren(token, id))
          .filter((f) => f.mimeType === FOLDER_MIME)
          .map((f) => ({ id: f.id, name: f.name }));
      } catch { continue; }
      for (const p of pastas) {
        const d = digitos(p.name);
        const n = normalizarNome(p.name.replace(/[-–—]?\s*\d[\d.\-\/]{8,}\s*$/, ""));
        const bate = (alvoDoc.length >= 11 && d.includes(alvoDoc)) ||
          (alvoNome.length >= 6 && (n === alvoNome || n.startsWith(alvoNome + " ") || alvoNome.startsWith(n + " ")));
        if (bate) {
          await sb.from("docai_client_folders").upsert({
            client_id: cliente.advbox_id,
            client_name: cliente.name,
            client_cpf: alvoDoc || null,
            folder_id: p.id,
            folder_name: p.name,
            matched_by: alvoDoc && d.includes(alvoDoc) ? "cpf" : "nome",
            updated_at: new Date().toISOString(),
          }, { onConflict: "client_id" });
          return { folderId: p.id, folderName: p.name };
        }
        filas.push(p.id);
      }
    }
  }

  // Fallback: pasta do cliente mais funda que 2 níveis (ex.: Raiz/2025/Empresas/Cliente).
  // Busca no Drive pelo CPF/CNPJ ou nome e confirma que está dentro da Pasta Oficial.
  const achada = await buscarPastaNoDrive(token, raiz, alvoDoc, alvoNome, cliente.name);
  if (achada) {
    await sb.from("docai_client_folders").upsert({
      client_id: cliente.advbox_id,
      client_name: cliente.name,
      client_cpf: alvoDoc || null,
      folder_id: achada.id,
      folder_name: achada.name,
      matched_by: achada.via,
      updated_at: new Date().toISOString(),
    }, { onConflict: "client_id" });
    console.log(`[docai/clientFolder] pasta localizada por busca (${achada.via}): ${achada.name} → cliente ${clientId}`);
    return { folderId: achada.id, folderName: achada.name };
  }
  console.warn(`[docai/clientFolder] nenhuma pasta encontrada para cliente ${clientId} (${cliente.name})`);
  return null;
}

async function dentroDaRaiz(token: string, folderId: string, raiz: string): Promise<boolean> {
  let atual: string | undefined = folderId;
  for (let i = 0; i < 10 && atual; i++) {
    if (atual === raiz) return true;
    try {
      const r: any = await gfetch(token, `/files/${atual}?fields=parents&supportsAllDrives=true`);
      atual = r?.parents?.[0];
    } catch { return false; }
  }
  return false;
}

async function buscarPastaNoDrive(
  token: string, raiz: string, alvoDoc: string, alvoNome: string, nomeOriginal: string,
): Promise<{ id: string; name: string; via: string } | null> {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const termos: Array<{ q: string; via: string }> = [];
  if (alvoDoc.length >= 11) termos.push({ q: `name contains '${alvoDoc}'`, via: "cpf_busca" });
  const palavras = alvoNome.split(" ").filter((p) => p.length >= 3).slice(0, 3);
  if (palavras.length) termos.push({ q: palavras.map((p) => `name contains '${esc(p)}'`).join(" and "), via: "nome_busca" });
  const bruto = String(nomeOriginal || "").trim();
  if (bruto.length >= 6) termos.push({ q: `name contains '${esc(bruto.slice(0, 60))}'`, via: "nome_busca" });

  for (const t of termos) {
    let res: any;
    try {
      const q = encodeURIComponent(`mimeType = '${FOLDER_MIME}' and trashed = false and (${t.q})`);
      res = await gfetch(token, `/files?q=${q}&fields=files(id,name)&pageSize=50&supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives`);
    } catch (e) {
      console.warn("[docai/clientFolder] busca no Drive falhou:", (e as Error).message);
      continue;
    }
    const candidatas = ((res?.files ?? []) as Array<{ id: string; name: string }>).filter((p) => {
      const d = digitos(p.name);
      const n = normalizarNome(p.name.replace(/[-–—]?\s*\d[\d.\-\/]{8,}\s*$/, ""));
      return (alvoDoc.length >= 11 && d.includes(alvoDoc)) ||
        (alvoNome.length >= 6 && (n === alvoNome || n.startsWith(alvoNome + " ") || alvoNome.startsWith(n + " ")));
    });
    for (const c of candidatas) {
      if (await dentroDaRaiz(token, c.id, raiz)) return { ...c, via: t.via };
    }
  }
  return null;
}
