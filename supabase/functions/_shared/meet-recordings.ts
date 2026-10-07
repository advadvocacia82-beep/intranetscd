// Lista TODAS as gravações do Google Meet: todas as pastas "Meet Recordings"
// (podem existir várias), com paginação, drives compartilhados e busca global
// por vídeos com nome de gravação do Meet.
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const FIELDS = "id,name,mimeType,size,modifiedTime,createdTime,webViewLink,parents,videoMediaMetadata(durationMillis)";
const ALL = "supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives";

async function listAll(token: string, q: string, fields: string): Promise<any[]> {
  const out: any[] = [];
  let pageToken = "";
  for (let i = 0; i < 50; i++) {
    const url = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(`nextPageToken,files(${fields})`)}&pageSize=1000&${ALL}${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j?.error?.message || `Drive API ${res.status}`);
    out.push(...(j.files ?? []));
    if (!j.nextPageToken) break;
    pageToken = j.nextPageToken;
  }
  return out;
}

export async function listarGravacoesMeet(token: string, folderName = "Meet Recordings") {
  const safe = folderName.replace(/'/g, "\\'");
  const pastas = await listAll(token,
    `mimeType = 'application/vnd.google-apps.folder' and trashed = false and name = '${safe}'`, "id,name");
  const porId = new Map<string, any>();
  for (const p of pastas) {
    const files = await listAll(token, `'${p.id}' in parents and trashed = false and mimeType contains 'video/'`, FIELDS);
    for (const f of files) porId.set(f.id, { ...f, folderId: p.id });
  }
  // Gravações fora da pasta (movidas ou compartilhadas por outro organizador)
  try {
    const soltas = await listAll(token,
      `trashed = false and mimeType contains 'video/' and (name contains 'Recording' or name contains 'Gravação' or name contains 'GMT')`, FIELDS);
    for (const f of soltas) if (!porId.has(f.id)) porId.set(f.id, { ...f, folderId: f.parents?.[0] ?? null });
  } catch (e) { console.warn("[meet] busca global falhou:", (e as Error).message); }
  const files = [...porId.values()].sort((a, b) =>
    new Date(b.modifiedTime || b.createdTime || 0).getTime() - new Date(a.modifiedTime || a.createdTime || 0).getTime());
  return { folderFound: pastas.length > 0, folders: pastas.length, files };
}

export async function salvarGravacoes(sb: any, files: any[]) {
  const agora = new Date().toISOString();
  const linhas = files.map((f) => ({
    file_id: f.id, name: f.name, mime_type: f.mimeType, size: f.size ? Number(f.size) : null,
    created_time: f.createdTime ?? null, modified_time: f.modifiedTime ?? null,
    web_view_link: f.webViewLink ?? null,
    duration_millis: f.videoMediaMetadata?.durationMillis ? Number(f.videoMediaMetadata.durationMillis) : null,
    folder_id: f.folderId ?? null, synced_at: agora, removed: false,
  }));
  for (let i = 0; i < linhas.length; i += 500) {
    const { error } = await sb.from("drive_meet_recordings").upsert(linhas.slice(i, i + 500), { onConflict: "file_id" });
    if (error) throw new Error(error.message);
  }
  // marca como removidas as que sumiram do Drive (não apaga)
  await sb.from("drive_meet_recordings").update({ removed: true }).lt("synced_at", agora).eq("removed", false);
  return linhas.length;
}
