import { requireApprovedUser } from "../_shared/auth.ts";
import { getGlobalDriveAccessToken } from "../_shared/drive-global.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DRIVE_API = "https://www.googleapis.com/drive/v3";

const FILE_FIELDS = "id,name,mimeType,size,modifiedTime,iconLink,thumbnailLink,webViewLink,parents,trashed,owners(displayName,emailAddress)";
const LIST_FIELDS = `nextPageToken,files(${FILE_FIELDS})`;

async function gfetch(token: string, path: string, init: RequestInit = {}) {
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
  try { json = text ? JSON.parse(text) : null; } catch { /* binary */ }
  if (!res.ok) {
    console.error("[drive-proxy] Google API error:", res.status, text);
    throw new Error(json?.error?.message || `Drive API ${res.status}`);
  }
  return json;
}

const SUBPASTAS_CLIENTE = [
  "Contratos", "Procuração", "Documentos", "Processo",
  "Petições", "Sentenças", "Recursos", "Financeiro",
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Qualquer usuário aprovado pode usar — token é GLOBAL.
  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const { op, params = {} } = await req.json();
    console.log("[drive-proxy] op:", op, "user:", ctx.userId);
    const token = await getGlobalDriveAccessToken();

    let result: any = null;

    switch (op) {
      case "list": {
        const folderId = params.folderId || "root";
        const filters = [`'${folderId}' in parents`, "trashed = false"];
        if (params.mimeType) {
          if (params.mimeType.endsWith("/")) {
            filters.push(`mimeType contains '${params.mimeType}'`);
          } else {
            filters.push(`mimeType = '${params.mimeType}'`);
          }
        }
        if (params.q) {
          filters.push(`name contains '${String(params.q).replace(/'/g, "\\'")}'`);
        }
        const q = encodeURIComponent(filters.join(" and "));
        const pageToken = params.pageToken ? `&pageToken=${params.pageToken}` : "";
        result = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent(LIST_FIELDS)}&pageSize=200&orderBy=folder,name${pageToken}`);
        break;
      }
      case "search": {
        const safe = String(params.query || "").replace(/'/g, "\\'");
        const filters = [`name contains '${safe}'`, "trashed = false"];
        if (params.mimeType) filters.push(params.mimeType.endsWith("/") ? `mimeType contains '${params.mimeType}'` : `mimeType = '${params.mimeType}'`);
        const q = encodeURIComponent(filters.join(" and "));
        result = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent(LIST_FIELDS)}&pageSize=100&orderBy=modifiedTime desc`);
        break;
      }
      case "recent": {
        const q = encodeURIComponent("trashed = false");
        result = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent(LIST_FIELDS)}&pageSize=50&orderBy=viewedByMeTime desc`);
        break;
      }
      case "trash": {
        const q = encodeURIComponent("trashed = true");
        result = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent(LIST_FIELDS)}&pageSize=200`);
        break;
      }
      case "createFolder": {
        result = await gfetch(token, `/files?fields=${encodeURIComponent(FILE_FIELDS)}`, {
          method: "POST",
          body: JSON.stringify({
            name: params.name,
            mimeType: "application/vnd.google-apps.folder",
            parents: params.parentId ? [params.parentId] : undefined,
          }),
        });
        break;
      }
      case "rename": {
        result = await gfetch(token, `/files/${params.fileId}?fields=${encodeURIComponent(FILE_FIELDS)}`, {
          method: "PATCH",
          body: JSON.stringify({ name: params.name }),
        });
        break;
      }
      case "move": {
        const q = `?addParents=${params.addParents}&removeParents=${params.removeParents}&fields=${encodeURIComponent(FILE_FIELDS)}`;
        result = await gfetch(token, `/files/${params.fileId}${q}`, {
          method: "PATCH",
          body: JSON.stringify({}),
        });
        break;
      }
      case "trashFile": {
        result = await gfetch(token, `/files/${params.fileId}?fields=${encodeURIComponent(FILE_FIELDS)}`, {
          method: "PATCH",
          body: JSON.stringify({ trashed: true }),
        });
        break;
      }
      case "restore": {
        result = await gfetch(token, `/files/${params.fileId}?fields=${encodeURIComponent(FILE_FIELDS)}`, {
          method: "PATCH",
          body: JSON.stringify({ trashed: false }),
        });
        break;
      }
      case "delete": {
        await gfetch(token, `/files/${params.fileId}`, { method: "DELETE" });
        result = { ok: true };
        break;
      }
      case "emptyTrash": {
        await gfetch(token, `/files/trash`, { method: "DELETE" });
        result = { ok: true };
        break;
      }
      case "downloadUrl": {
        // gera link curto-vida com token na query
        result = { url: `${DRIVE_API}/files/${params.fileId}?alt=media`, accessToken: token };
        break;
      }
      case "getFolderTree": {
        // lista todas as pastas (até 1000) para o seletor de mover
        const q = encodeURIComponent("mimeType = 'application/vnd.google-apps.folder' and trashed = false");
        result = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent("nextPageToken,files(id,name,parents)")}&pageSize=1000`);
        break;
      }
      case "createClientFolder": {
        const clientName = String(params.clientName || "").trim();
        const cpf = String(params.cpf || "").trim();
        if (!clientName || !cpf) throw new Error("Nome e CPF são obrigatórios");
        const folderName = `${clientName} - ${cpf}`;
        const parent = await gfetch(token, `/files?fields=${encodeURIComponent(FILE_FIELDS)}`, {
          method: "POST",
          body: JSON.stringify({
            name: folderName,
            mimeType: "application/vnd.google-apps.folder",
            parents: params.parentId ? [params.parentId] : undefined,
          }),
        });
        const subfolders = [];
        for (const sub of SUBPASTAS_CLIENTE) {
          const created = await gfetch(token, `/files?fields=${encodeURIComponent("id,name")}`, {
            method: "POST",
            body: JSON.stringify({
              name: sub,
              mimeType: "application/vnd.google-apps.folder",
              parents: [parent.id],
            }),
          });
          subfolders.push(created);
        }
        result = { folder: parent, subfolders };
        break;
      }
      default:
        throw new Error(`Unknown op: ${op}`);
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[drive-proxy] error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
