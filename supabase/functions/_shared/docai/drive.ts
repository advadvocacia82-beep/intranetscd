// docai/drive.ts — acesso ao Google Drive para o índice documental.
import { getGlobalDriveAccessToken, adminClient } from "../drive-global.ts";

const DRIVE_API = "https://www.googleapis.com/drive/v3";

export const FILE_FIELDS =
  "id,name,mimeType,size,md5Checksum,modifiedTime,webViewLink,parents,trashed";

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  md5Checksum?: string;
  modifiedTime?: string;
  webViewLink?: string;
  trashed?: boolean;
}

export const FOLDER_MIME = "application/vnd.google-apps.folder";

export async function driveToken(): Promise<string> {
  return await getGlobalDriveAccessToken();
}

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
  try { json = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  if (!res.ok) {
    throw new Error(json?.error?.message || `Drive API ${res.status}`);
  }
  return json;
}

/** Lista o conteúdo imediato de uma pasta (paginado). */
export async function listChildren(token: string, folderId: string): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
    const res = await gfetch(
      token,
      `/files?q=${q}&fields=${encodeURIComponent(`nextPageToken,files(${FILE_FIELDS})`)}` +
      `&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true` +
      (pageToken ? `&pageToken=${pageToken}` : ""),
    );
    out.push(...((res?.files ?? []) as DriveFile[]));
    pageToken = res?.nextPageToken;
  } while (pageToken && out.length < 5000);
  return out;
}

export interface WalkedFile extends DriveFile {
  path: string;
  parentFolderId: string;
}

/** Percorre recursivamente uma pasta e devolve todos os arquivos (não-pastas). */
export async function walkFolder(
  token: string,
  rootId: string,
  opts: { maxDepth?: number; maxFiles?: number } = {},
): Promise<WalkedFile[]> {
  const maxDepth = opts.maxDepth ?? 6;
  const maxFiles = opts.maxFiles ?? 2000;
  const files: WalkedFile[] = [];
  const queue: Array<{ id: string; path: string; depth: number }> = [
    { id: rootId, path: "", depth: 0 },
  ];
  const seen = new Set<string>([rootId]);

  while (queue.length && files.length < maxFiles) {
    const node = queue.shift()!;
    let children: DriveFile[] = [];
    try {
      children = await listChildren(token, node.id);
    } catch (e) {
      console.warn("[docai/drive] falha ao listar", node.id, (e as Error).message);
      continue;
    }
    for (const c of children) {
      if (c.mimeType === FOLDER_MIME) {
        if (node.depth < maxDepth && !seen.has(c.id)) {
          seen.add(c.id);
          queue.push({ id: c.id, path: node.path ? `${node.path}/${c.name}` : c.name, depth: node.depth + 1 });
        }
        continue;
      }
      files.push({ ...c, path: node.path ? `${node.path}/${c.name}` : c.name, parentFolderId: node.id });
      if (files.length >= maxFiles) break;
    }
  }
  return files;
}

/** Baixa os bytes de um arquivo do Drive (exportando Google Docs quando necessário). */
export async function downloadFile(
  token: string,
  file: DriveFile,
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const GOOGLE_EXPORT: Record<string, string> = {
    "application/vnd.google-apps.document": "text/plain",
    "application/vnd.google-apps.presentation": "text/plain",
    "application/vnd.google-apps.spreadsheet": "text/csv",
  };
  const exportMime = GOOGLE_EXPORT[file.mimeType];
  const url = exportMime
    ? `${DRIVE_API}/files/${file.id}/export?mimeType=${encodeURIComponent(exportMime)}`
    : `${DRIVE_API}/files/${file.id}?alt=media&supportsAllDrives=true`;

  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Download falhou (${res.status}): ${t.slice(0, 200)}`);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  return { bytes: buf, mimeType: exportMime || file.mimeType };
}

/** Pasta oficial do escritório — apenas leitura da configuração salva. */
export async function pastaOficialId(): Promise<string | null> {
  const sb = adminClient();
  const { data } = await sb
    .from("drive_office_settings")
    .select("official_drive_folder_id")
    .eq("id", true)
    .maybeSingle();
  return (data?.official_drive_folder_id as string) || null;
}
