import { requireApprovedUser } from "../_shared/auth.ts";
import { getGlobalDriveAccessToken, adminClient } from "../_shared/drive-global.ts";
import {
  SUBPASTAS_PADRAO,
  garantirPastaCliente,
  garantirSubpastas,
  estruturaPasta,
  nomePastaCliente,
} from "../_shared/drive-client-folders.ts";
import { callAI } from "../_shared/ai-client.ts";


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DRIVE_API = "https://www.googleapis.com/drive/v3";

const FILE_FIELDS = "id,name,mimeType,size,modifiedTime,iconLink,thumbnailLink,webViewLink,parents,trashed,owners(displayName,emailAddress)";
// Listagem só com metadados leves: sem "owners", que obriga o Drive a resolver
// permissões de cada arquivo e é a parte mais lenta da resposta.
const LIST_FILE_FIELDS = "id,name,mimeType,size,modifiedTime,iconLink,thumbnailLink,webViewLink,parents,trashed";
const LIST_FIELDS = `nextPageToken,files(${LIST_FILE_FIELDS})`;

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

/**
 * Resolve a pasta OFICIAL do escritório.
 * NUNCA cria pasta: apenas localiza a já existente pelo nome configurado e
 * persiste o folderId. Depois disso usa sempre o ID salvo.
 */
async function resolveOfficialFolder(token: string, userId: string, force: boolean) {
  const sb = adminClient();
  const { data: cfg } = await sb
    .from("drive_office_settings")
    .select("official_drive_folder_id, official_drive_folder_name")
    .eq("id", true)
    .maybeSingle();

  const wantedName = cfg?.official_drive_folder_name || "ESCRITÓRIO SCD";

  // Já configurada → usa o ID (sem busca por nome a cada acesso)
  if (!force && cfg?.official_drive_folder_id) {
    try {
      const meta = await gfetch(
        token,
        `/files/${cfg.official_drive_folder_id}?fields=${encodeURIComponent("id,name,mimeType,trashed")}`,
      );
      if (!meta.trashed && meta.mimeType === "application/vnd.google-apps.folder") {
        return { folderId: meta.id, folderName: meta.name, configured: true };
      }
    } catch (e) {
      console.warn("[drive-proxy] pasta oficial salva inacessível, refazendo busca:", (e as Error).message);
    }
  }

  // Busca a pasta EXISTENTE pelo nome (não cria nada)
  const safe = wantedName.replace(/'/g, "\\'");
  const q = encodeURIComponent(
    `mimeType = 'application/vnd.google-apps.folder' and trashed = false and name = '${safe}'`,
  );
  const found = await gfetch(
    token,
    `/files?q=${q}&fields=${encodeURIComponent("files(id,name)")}&pageSize=10`,
  );
  const folder = found?.files?.[0];
  if (!folder) {
    return { folderId: null, folderName: wantedName, configured: false };
  }
  await sb.from("drive_office_settings").update({
    official_drive_folder_id: folder.id,
    official_drive_folder_name: folder.name,
    updated_by: userId === "service-role" ? null : userId,
  }).eq("id", true);
  return { folderId: folder.id, folderName: folder.name, configured: true };
}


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
        if (params.inParent) {
          filters.push(`'${String(params.inParent).replace(/'/g, "\\'")}' in parents`);
        }
        if (params.mimeType) filters.push(params.mimeType.endsWith("/") ? `mimeType contains '${params.mimeType}'` : `mimeType = '${params.mimeType}'`);
        const q = encodeURIComponent(filters.join(" and "));
        result = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent(LIST_FIELDS)}&pageSize=100&orderBy=folder,name`);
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
      // ─── Pastas de clientes (idempotente, com vínculo pelo cadastro) ───
      case "ensureClientFolder": {
        const clientId = Number(params.clientId);
        if (!Number.isFinite(clientId)) throw new Error("Selecione um cliente do cadastro para criar a pasta");
        let parentId = params.parentId as string | undefined;
        if (!parentId) {
          const oficial = await resolveOfficialFolder(token, ctx.userId, false);
          if (!oficial.folderId) throw new Error("A Pasta Oficial do Escritório ainda não foi configurada");
          parentId = oficial.folderId;
        }
        result = await garantirPastaCliente(token, {
          clientId,
          parentId,
          userId: ctx.userId,
          criarSubpastas: params.criarSubpastas !== false,
          source: "manual",
        });
        break;
      }
      case "folderStructure": {
        if (!params.folderId) throw new Error("Pasta não informada");
        result = await estruturaPasta(token, String(params.folderId));
        break;
      }
      case "ensureSubfolders": {
        if (!params.folderId) throw new Error("Pasta não informada");
        const nomes: string[] = Array.isArray(params.nomes) && params.nomes.length
          ? params.nomes.map((n: unknown) => String(n))
          : SUBPASTAS_PADRAO;
        result = await garantirSubpastas(token, {
          folderId: String(params.folderId),
          nomes,
          clientId: params.clientId ? Number(params.clientId) : null,
          userId: ctx.userId,
          source: params.source === "ia" ? "ia" : "manual",
        });
        break;
      }
      case "repairClientFolder": {
        const clientId = Number(params.clientId);
        const folderId = String(params.folderId || "");
        if (!Number.isFinite(clientId) || !folderId) throw new Error("Informe a pasta e o cliente correspondente");
        const sb = adminClient();
        const { data: cli } = await sb
          .from("advbox_clients")
          .select("advbox_id, name, document, cpf_digits")
          .eq("advbox_id", clientId)
          .maybeSingle();
        if (!cli) throw new Error("Cliente não encontrado no cadastro");
        const docCli = String((cli as any).cpf_digits || (cli as any).document || "").replace(/\D/g, "");
        // vincula esta pasta ao cliente antes de completar a estrutura
        await sb.from("docai_client_folders").upsert({
          client_id: clientId,
          client_name: cli.name,
          client_cpf: docCli || null,
          folder_id: folderId,
          folder_name: String(params.folderName || ""),
          matched_by: "reparo",
          updated_at: new Date().toISOString(),
        }, { onConflict: "client_id" });
        // padroniza o nome (NOME - CPF) sem mexer no conteúdo
        const nomeOficial = nomePastaCliente(String(cli.name), docCli);
        const meta = await gfetch(token, `/files/${folderId}?fields=${encodeURIComponent("id,name")}`);
        if (String(meta.name).trim() !== nomeOficial) {
          await gfetch(token, `/files/${folderId}?fields=${encodeURIComponent("id,name")}`, {
            method: "PATCH",
            body: JSON.stringify({ name: nomeOficial }),
          });
          await sb.from("docai_client_folders").update({ folder_name: nomeOficial }).eq("client_id", clientId);
        }
        const oficial = await resolveOfficialFolder(token, ctx.userId, false);
        result = await garantirPastaCliente(token, {
          clientId,
          parentId: params.parentId || oficial.folderId || folderId,
          userId: ctx.userId,
          source: "reparo",
        });
        result = { ...result, renomeada: String(meta.name).trim() !== nomeOficial };
        break;
      }
      case "suggestSubfolders": {
        if (!params.folderId) throw new Error("Pasta não informada");
        const estrutura = await estruturaPasta(token, String(params.folderId));
        const clientId = Number(params.clientId ?? estrutura.vinculo?.client_id);
        let contexto = "";
        if (Number.isFinite(clientId)) {
          const { data: acoes } = await adminClient()
            .from("advbox_lawsuits")
            .select("type_process, folder, protocol_number")
            .eq("customer_id", clientId)
            .limit(20);
          contexto = (acoes ?? [])
            .map((a: any) => [a.type_process, a.folder, a.protocol_number].filter(Boolean).join(" | "))
            .join("\n");
        }
        const existentes = estrutura.subpastas.map((s) => s.name);
        const ai = await callAI({
          system:
            "Você organiza pastas de clientes de um escritório de advocacia brasileiro (direitos do autismo, previdenciário, trabalhista e bancário). " +
            "Responda APENAS com um JSON no formato {\"subpastas\":[\"...\"]}, no máximo 8 nomes curtos em português, sem numeração e sem repetir pastas existentes.",
          prompt:
            `Pastas que já existem: ${existentes.join(", ") || "nenhuma"}\n` +
            `Estrutura padrão do escritório: ${SUBPASTAS_PADRAO.join(", ")}\n` +
            `Processos deste cliente:\n${contexto || "sem processos cadastrados"}`,
          maxTokens: 500,
          temperature: 0.2,
        });
        let sugestoes: string[] = [];
        try {
          const bruto = ai.text.match(/\{[\s\S]*\}/)?.[0] ?? "{}";
          sugestoes = (JSON.parse(bruto).subpastas ?? [])
            .map((s: unknown) => String(s).replace(/\s+/g, " ").trim())
            .filter(Boolean);
        } catch {
          sugestoes = [];
        }
        const jaExiste = new Set(existentes.map((n) => n.toLowerCase()));
        result = {
          faltantesPadrao: estrutura.faltantes,
          sugestoes: [...new Set(sugestoes)].filter((s) => !jaExiste.has(s.toLowerCase())).slice(0, 8),
          existentes,
        };
        break;
      }
      // ─── Gravações do Google Meet ───
      case "meetRecordings": {
        const folderName = String(params.folderName || "Meet Recordings").replace(/'/g, "\\'");
        const found = await gfetch(
          token,
          `/files?q=${encodeURIComponent(`mimeType = 'application/vnd.google-apps.folder' and trashed = false and name = '${folderName}'`)}&fields=${encodeURIComponent("files(id,name)")}&pageSize=5`,
        );
        const folder = found?.files?.[0];
        if (!folder) { result = { folderFound: false, files: [] }; break; }
        const listed = await gfetch(
          token,
          `/files?q=${encodeURIComponent(`'${folder.id}' in parents and trashed = false`)}&fields=${encodeURIComponent("files(id,name,mimeType,size,modifiedTime,createdTime,webViewLink,videoMediaMetadata(durationMillis))")}&pageSize=200&orderBy=modifiedTime desc`,
        );
        result = { folderFound: true, folderId: folder.id, folderName: folder.name, files: listed?.files ?? [] };
        break;
      }
      // Busca o texto da transcrição/legenda associada a uma gravação.
      case "meetTranscript": {
        const fileId = String(params.fileId || "");
        if (!fileId) throw new Error("fileId é obrigatório");
        const meta = await gfetch(token, `/files/${fileId}?fields=${encodeURIComponent("id,name,mimeType,parents,size,videoMediaMetadata(durationMillis)")}`);
        const baseName = String(meta.name || "").replace(/\.[^.]+$/, "");
        const isText = /^text\//.test(meta.mimeType) || meta.mimeType === "application/vnd.google-apps.document";

        async function readText(id: string, mime: string) {
          const path = mime === "application/vnd.google-apps.document"
            ? `/files/${id}/export?mimeType=text/plain`
            : `/files/${id}?alt=media`;
          const res = await fetch(`${DRIVE_API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
          if (!res.ok) throw new Error(`Falha ao baixar arquivo do Drive (${res.status})`);
          return await res.text();
        }

        if (isText) {
          result = { hasTranscript: true, text: await readText(meta.id, meta.mimeType), fileName: meta.name, fileId: meta.id };
          break;
        }

        // procura irmãos com nome parecido que sejam texto/legenda/doc
        const parent = meta.parents?.[0];
        let candidato: any = null;
        if (parent) {
          const nome = baseName.slice(0, 40).replace(/'/g, "\\'");
          const irmaos = await gfetch(
            token,
            `/files?q=${encodeURIComponent(`'${parent}' in parents and trashed = false and name contains '${nome}'`)}&fields=${encodeURIComponent("files(id,name,mimeType)")}&pageSize=50`,
          );
          candidato = (irmaos?.files ?? []).find((f: any) =>
            f.id !== meta.id && (
              /^text\//.test(f.mimeType) ||
              f.mimeType === "application/vnd.google-apps.document" ||
              /\.(txt|sbv|vtt|srt)$/i.test(f.name)
            ));
        }
        if (candidato) {
          result = { hasTranscript: true, text: await readText(candidato.id, candidato.mimeType), fileName: candidato.name, fileId: candidato.id };
        } else {
          result = {
            hasTranscript: false,
            fileId: meta.id,
            fileName: meta.name,
            mimeType: meta.mimeType,
            size: Number(meta.size || 0),
            durationMillis: Number(meta.videoMediaMetadata?.durationMillis || 0),
          };
        }
        break;
      }
      // ─── Pasta oficial do escritório (ESCRITÓRIO SCD) ───
      case "getOfficialFolder": {
        result = await resolveOfficialFolder(token, ctx.userId, false);
        break;
      }
      case "refreshOfficialFolder": {
        if (!ctx.isAdmin) throw new Error("Apenas administradores podem redefinir a pasta oficial");
        result = await resolveOfficialFolder(token, ctx.userId, true);
        break;
      }
      case "setOfficialFolder": {
        if (!ctx.isAdmin) throw new Error("Apenas administradores podem definir a pasta oficial");
        const folderId = String(params.folderId || "").trim();
        if (!folderId) throw new Error("folderId é obrigatório");
        const meta = await gfetch(token, `/files/${folderId}?fields=${encodeURIComponent("id,name,mimeType")}`);
        if (meta.mimeType !== "application/vnd.google-apps.folder") {
          throw new Error("O ID informado não é uma pasta");
        }
        await adminClient().from("drive_office_settings").update({
          official_drive_folder_id: meta.id,
          official_drive_folder_name: meta.name,
          updated_by: ctx.userId,
        }).eq("id", true);
        result = { folderId: meta.id, folderName: meta.name, configured: true };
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
