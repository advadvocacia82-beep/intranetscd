// Pastas de clientes no Drive: criação idempotente, subpastas padrão e reparo.
// Toda a lógica roda no servidor para garantir o vínculo pelo client_id e evitar
// pastas duplicadas quando o usuário clica mais de uma vez.
import { adminClient } from "./drive-global.ts";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
export const FOLDER_MIME = "application/vnd.google-apps.folder";

/** Estrutura padrão da pasta de cada cliente (ordem alfabética do escritório). */
export const SUBPASTAS_PADRAO = [
  "Contratos",
  "Documentos",
  "Financeiro",
  "Petições",
  "Processo",
  "Procuração",
  "Recursos",
  "Sentenças",
];

export async function gfetch(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${DRIVE_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* binário */ }
  if (!res.ok) {
    console.error("[drive-pastas] Google API:", res.status, text);
    throw new Error(json?.error?.message || `Drive API ${res.status}`);
  }
  return json;
}

export const digitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");

export function normalizar(v: unknown) {
  return String(v ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/** CPF 000.000.000-00 · CNPJ 00.000.000/0000-00 · demais: só dígitos. */
export function formatarDoc(doc: unknown) {
  const d = digitos(doc);
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  return d;
}

/** Nome oficial da pasta: NOME COMPLETO DO CLIENTE - CPF */
export function nomePastaCliente(nome: string, doc?: string | null) {
  const limpo = String(nome || "").replace(/\s+/g, " ").trim();
  const d = formatarDoc(doc);
  return d ? `${limpo} - ${d}` : limpo;
}

async function auditar(rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  try {
    await adminClient().from("drive_folder_audit").insert(rows);
  } catch (e) {
    console.warn("[drive-pastas] histórico não gravado:", (e as Error).message);
  }
}

const semAcento = (v: string) => normalizar(v);

/** Subpastas (pastas filhas diretas) de uma pasta. */
export async function listarSubpastas(token: string, folderId: string) {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false and mimeType = '${FOLDER_MIME}'`);
  const res = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent("files(id,name)")}&pageSize=200&orderBy=name`);
  return (res?.files ?? []) as Array<{ id: string; name: string }>;
}

export interface ResultadoSubpastas {
  criadas: string[];
  existentes: string[];
  erros: Array<{ nome: string; erro: string }>;
  subpastas: Array<{ id: string; name: string }>;
}

/**
 * Cria só as subpastas ausentes — nunca duplica e nunca apaga as existentes.
 * Falhas parciais são devolvidas para o usuário concluir apenas o que faltou.
 */
export async function garantirSubpastas(
  token: string,
  opts: { folderId: string; nomes: string[]; clientId?: number | null; userId: string; source: string },
): Promise<ResultadoSubpastas> {
  const atuais = await listarSubpastas(token, opts.folderId);
  const mapa = new Map(atuais.map((f) => [semAcento(f.name), f]));
  const criadas: string[] = [];
  const existentes: string[] = [];
  const erros: Array<{ nome: string; erro: string }> = [];
  const audit: Array<Record<string, unknown>> = [];

  for (const nome of opts.nomes) {
    const limpo = String(nome || "").replace(/\s+/g, " ").trim();
    if (!limpo) continue;
    const chave = semAcento(limpo);
    if (mapa.has(chave)) { existentes.push(mapa.get(chave)!.name); continue; }
    try {
      const criada = await gfetch(token, `/files?fields=${encodeURIComponent("id,name")}`, {
        method: "POST",
        body: JSON.stringify({ name: limpo, mimeType: FOLDER_MIME, parents: [opts.folderId] }),
      });
      mapa.set(chave, { id: criada.id, name: criada.name });
      criadas.push(criada.name);
      audit.push({
        client_id: opts.clientId ?? null,
        folder_id: criada.id,
        folder_name: criada.name,
        parent_folder_id: opts.folderId,
        kind: "subpasta",
        source: opts.source,
        created_by: opts.userId === "service-role" ? null : opts.userId,
      });
    } catch (e) {
      erros.push({ nome: limpo, erro: (e as Error).message });
    }
  }

  await auditar(audit);
  return { criadas, existentes, erros, subpastas: [...mapa.values()] };
}

interface Cliente { advbox_id: number; name: string; doc: string | null }

async function carregarCliente(clientId: number): Promise<Cliente> {
  const { data, error } = await adminClient()
    .from("advbox_clients")
    .select("advbox_id, name, document, cpf_digits")
    .eq("advbox_id", clientId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Cliente não encontrado no cadastro. Selecione um cliente já cadastrado.");
  const doc = digitos((data as any).cpf_digits) || digitos((data as any).document);
  return { advbox_id: data.advbox_id as number, name: String(data.name || "").trim(), doc: doc || null };
}

/** Procura a pasta do cliente já existente na pasta oficial (por CPF ou nome). */
async function procurarPasta(token: string, parentId: string, cliente: Cliente) {
  const q = encodeURIComponent(`'${parentId}' in parents and trashed = false and mimeType = '${FOLDER_MIME}'`);
  const res = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent("nextPageToken,files(id,name)")}&pageSize=1000&orderBy=name`);
  const pastas = (res?.files ?? []) as Array<{ id: string; name: string }>;
  const alvoNome = normalizar(cliente.name);
  const alvoDoc = cliente.doc || "";

  if (alvoDoc.length >= 11) {
    const porDoc = pastas.find((p) => digitos(p.name).includes(alvoDoc));
    if (porDoc) return porDoc;
  }
  if (alvoNome.length >= 6) {
    return pastas.find((p) => {
      const n = normalizar(String(p.name).replace(/[-–—]\s*[\d.\-/]+\s*$/, ""));
      return n === alvoNome;
    }) ?? null;
  }
  return null;
}

export interface ResultadoPastaCliente {
  clientId: number;
  folderId: string;
  folderName: string;
  criada: boolean;
  vinculoCriado: boolean;
  subpastas: ResultadoSubpastas;
  duplicadaInterna: Array<{ id: string; name: string }>;
}

/**
 * Abre ou cria a pasta do cliente e garante as 8 subpastas padrão.
 * Idempotente: o vínculo em docai_client_folders é a fonte da verdade, então
 * cliques repetidos devolvem sempre a mesma pasta.
 */
export async function garantirPastaCliente(
  token: string,
  opts: { clientId: number; parentId: string; userId: string; criarSubpastas?: boolean; source?: string },
): Promise<ResultadoPastaCliente> {
  const sb = adminClient();
  const cliente = await carregarCliente(opts.clientId);
  const nomeOficial = nomePastaCliente(cliente.name, cliente.doc);
  const source = opts.source || "manual";

  let folderId: string | null = null;
  let folderName = nomeOficial;
  let criada = false;
  let vinculoCriado = false;

  // 1) vínculo já gravado
  const { data: vinculo } = await sb
    .from("docai_client_folders")
    .select("folder_id, folder_name")
    .eq("client_id", cliente.advbox_id)
    .maybeSingle();

  if (vinculo?.folder_id) {
    try {
      const meta = await gfetch(token, `/files/${vinculo.folder_id}?fields=${encodeURIComponent("id,name,mimeType,trashed")}`);
      if (!meta.trashed && meta.mimeType === FOLDER_MIME) {
        folderId = meta.id;
        folderName = meta.name;
      }
    } catch {
      console.warn("[drive-pastas] pasta vinculada inacessível, procurando novamente");
    }
  }

  // 2) pasta já existente no Drive (evita duplicar pasta antiga)
  if (!folderId) {
    const achada = await procurarPasta(token, opts.parentId, cliente);
    if (achada) { folderId = achada.id; folderName = achada.name; }
  }

  // 3) cria uma única vez
  if (!folderId) {
    const nova = await gfetch(token, `/files?fields=${encodeURIComponent("id,name")}`, {
      method: "POST",
      body: JSON.stringify({ name: nomeOficial, mimeType: FOLDER_MIME, parents: [opts.parentId] }),
    });
    folderId = nova.id;
    folderName = nova.name;
    criada = true;
  }

  // 4) vínculo pelo identificador interno do cliente (idempotente)
  const { data: gravado, error: erroVinculo } = await sb
    .from("docai_client_folders")
    .upsert({
      client_id: cliente.advbox_id,
      client_name: cliente.name,
      client_cpf: cliente.doc,
      folder_id: folderId,
      folder_name: folderName,
      matched_by: source === "reparo" ? "reparo" : "manual",
      updated_at: new Date().toISOString(),
    }, { onConflict: "client_id" })
    .select("folder_id, folder_name")
    .maybeSingle();
  if (erroVinculo) throw new Error(`Pasta criada, mas o vínculo com o cliente falhou: ${erroVinculo.message}`);
  vinculoCriado = !vinculo?.folder_id;
  folderId = (gravado?.folder_id as string) || folderId!;
  folderName = (gravado?.folder_name as string) || folderName;

  if (criada) {
    await auditar([{
      client_id: cliente.advbox_id,
      folder_id: folderId,
      folder_name: folderName,
      parent_folder_id: opts.parentId,
      kind: "cliente",
      source,
      created_by: opts.userId === "service-role" ? null : opts.userId,
    }]);
  }

  // 5) subpastas padrão
  const subpastas = opts.criarSubpastas === false
    ? { criadas: [], existentes: [], erros: [], subpastas: await listarSubpastas(token, folderId!) }
    : await garantirSubpastas(token, {
      folderId: folderId!,
      nomes: SUBPASTAS_PADRAO,
      clientId: cliente.advbox_id,
      userId: opts.userId,
      source: criada ? "automatico" : source,
    });

  // pasta duplicada dentro da própria pasta (ex.: CLIENTE > CLIENTE)
  const alvo = normalizar(String(folderName).replace(/[-–—]\s*[\d.\-/]+\s*$/, ""));
  const duplicadaInterna = subpastas.subpastas.filter((s) => {
    const n = normalizar(String(s.name).replace(/[-–—]\s*[\d.\-/]+\s*$/, ""));
    return alvo.length >= 6 && n === alvo;
  });

  return {
    clientId: cliente.advbox_id,
    folderId: folderId!,
    folderName,
    criada,
    vinculoCriado,
    subpastas,
    duplicadaInterna,
  };
}

/** Diagnóstico da pasta: subpastas presentes, faltantes e vínculo com o cliente. */
export async function estruturaPasta(token: string, folderId: string) {
  const sb = adminClient();
  const meta = await gfetch(token, `/files/${folderId}?fields=${encodeURIComponent("id,name,parents")}`);
  const subpastas = await listarSubpastas(token, folderId);
  const presentes = new Set(subpastas.map((s) => normalizar(s.name)));
  const faltantes = SUBPASTAS_PADRAO.filter((n) => !presentes.has(normalizar(n)));

  const { data: vinculo } = await sb
    .from("docai_client_folders")
    .select("client_id, client_name, client_cpf")
    .eq("folder_id", folderId)
    .maybeSingle();

  const alvo = normalizar(String(meta.name).replace(/[-–—]\s*[\d.\-/]+\s*$/, ""));
  const duplicadaInterna = subpastas.filter((s) => {
    const n = normalizar(String(s.name).replace(/[-–—]\s*[\d.\-/]+\s*$/, ""));
    return alvo.length >= 6 && n === alvo;
  });

  const temDoc = digitos(meta.name).length >= 11;
  return {
    folderId: meta.id,
    folderName: meta.name,
    parentId: meta.parents?.[0] ?? null,
    subpastas,
    faltantes,
    duplicadaInterna,
    vinculo: vinculo ?? null,
    ehPastaCliente: !!vinculo || temDoc,
    precisaReparo: !vinculo || !temDoc || faltantes.length > 0 || duplicadaInterna.length > 0,
  };
}
