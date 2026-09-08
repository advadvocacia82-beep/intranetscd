// Classificação documental jurídica com IA + organização automática no Google Drive.
// Nunca apaga arquivos. Nunca renomeia/apaga pastas criadas pela equipe.
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { getGlobalDriveAccessToken, adminClient } from "../_shared/drive-global.ts";
import {
  DOCUMENT_CATEGORIES, categoryFolderName, normalizeFolderName,
  CONFIDENCE_AUTO,
} from "../_shared/drive-categories.ts";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const MODEL = "claude-haiku-4-5";
const MAX_BYTES = 8 * 1024 * 1024;

const FILE_FIELDS = "id,name,mimeType,size,modifiedTime,parents,trashed,webViewLink,thumbnailLink,iconLink";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function gfetch(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${DRIVE_API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* noop */ }
  if (!res.ok) {
    console.error("[drive-classify] Drive API error:", res.status, text.slice(0, 500));
    throw new Error(data?.error?.message || `Drive API ${res.status}`);
  }
  return data;
}

function b64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(s);
}

/** Baixa conteúdo do arquivo em formato utilizável pela IA (limitado). */
async function buildContentBlocks(token: string, file: any): Promise<any[]> {
  const size = Number(file.size || 0);
  const mime: string = file.mimeType || "";
  try {
    if (mime === "application/pdf" && size > 0 && size <= MAX_BYTES) {
      const res = await fetch(`${DRIVE_API}/files/${file.id}?alt=media`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`download ${res.status}`);
      return [{
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: b64(await res.arrayBuffer()) },
      }];
    }
    if (/^image\/(png|jpe?g|webp|gif)$/.test(mime) && size > 0 && size <= 5 * 1024 * 1024) {
      const res = await fetch(`${DRIVE_API}/files/${file.id}?alt=media`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`download ${res.status}`);
      const media = mime === "image/jpg" ? "image/jpeg" : mime;
      return [{
        type: "image",
        source: { type: "base64", media_type: media, data: b64(await res.arrayBuffer()) },
      }];
    }
    if (mime.startsWith("text/") && size <= 2 * 1024 * 1024) {
      const res = await fetch(`${DRIVE_API}/files/${file.id}?alt=media`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const txt = (await res.text()).slice(0, 12000);
      return [{ type: "text", text: `Conteúdo extraído:\n${txt}` }];
    }
    if (mime === "application/vnd.google-apps.document") {
      const res = await fetch(`${DRIVE_API}/files/${file.id}/export?mimeType=text/plain`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const txt = (await res.text()).slice(0, 12000);
        return [{ type: "text", text: `Conteúdo extraído:\n${txt}` }];
      }
    }
  } catch (e) {
    console.warn("[drive-classify] extração falhou, seguindo por metadados:", (e as Error).message);
  }
  return [];
}

const CATEGORY_LIST = DOCUMENT_CATEGORIES.map((c) => `- ${c.key} (${c.label})`).join("\n");

const SYSTEM_PROMPT = `Você é um classificador documental de um escritório de advocacia brasileiro (autismo/BPC, previdenciário, trabalhista, cível, família).
Analise o documento (conteúdo, título, palavras-chave, contexto jurídico) e não apenas o nome do arquivo.

Escolha EXATAMENTE uma categoria desta lista fechada:
${CATEGORY_LIST}

Regras:
- Se o documento se encaixa em duas categorias, escolha a mais específica para o contexto jurídico.
- Use "outros" apenas quando realmente não for possível identificar.
- Nunca invente categorias fora da lista.
- confidence é sua confiança real entre 0 e 1 (seja conservador quando o conteúdo for ilegível ou insuficiente).

Responda APENAS com JSON válido, sem markdown:
{"document_type":"...","category":"...","confidence":0.0,"reason":"..."}`;

async function classifyWithAI(token: string, file: any) {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY não configurada");

  const blocks = await buildContentBlocks(token, file);
  const content = [
    ...blocks,
    {
      type: "text",
      text: `Metadados do arquivo:\nNome: ${file.name}\nMIME: ${file.mimeType}\nTamanho: ${file.size || "?"} bytes\n${
        blocks.length ? "" : "Obs.: não foi possível extrair o conteúdo; classifique pelos metadados e reduza a confiança."
      }`,
    },
  ];

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 400,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    console.error("[drive-classify] Anthropic error:", res.status, JSON.stringify(data).slice(0, 500));
    throw new Error(data?.error?.message || `IA indisponível (${res.status})`);
  }
  const raw = (data?.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("A IA não retornou JSON válido");
  const parsed = JSON.parse(match[0]);
  const valid = DOCUMENT_CATEGORIES.some((c) => c.key === parsed.category);
  return {
    document_type: String(parsed.document_type || "documento"),
    category: valid ? String(parsed.category) : "outros",
    confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
    reason: String(parsed.reason || ""),
  };
}

/** Localiza (com normalização) ou cria UMA única vez a subpasta da categoria. */
async function getOrCreateCategoryFolder(token: string, clientFolderId: string, category: string) {
  const sb = adminClient();
  const wanted = categoryFolderName(category);

  const { data: mapped } = await sb
    .from("drive_category_folders")
    .select("drive_folder_id, folder_name")
    .eq("client_folder_id", clientFolderId)
    .eq("category", category)
    .maybeSingle();

  if (mapped?.drive_folder_id) {
    try {
      const meta = await gfetch(token, `/files/${mapped.drive_folder_id}?fields=id,name,trashed,mimeType`);
      if (!meta.trashed && meta.mimeType === FOLDER_MIME) {
        return { id: meta.id, name: meta.name, created: false };
      }
    } catch { /* refaz abaixo */ }
  }

  // procura entre as subpastas existentes (comparação normalizada)
  const q = encodeURIComponent(`'${clientFolderId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`);
  const list = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent("files(id,name)")}&pageSize=200`);
  const target = normalizeFolderName(wanted);
  const existing = (list?.files ?? []).find((f: any) => normalizeFolderName(f.name) === target);

  let folder = existing;
  let created = false;
  if (!folder) {
    folder = await gfetch(token, `/files?fields=${encodeURIComponent("id,name")}`, {
      method: "POST",
      body: JSON.stringify({ name: wanted, mimeType: FOLDER_MIME, parents: [clientFolderId] }),
    });
    created = true;
  }

  await sb.from("drive_category_folders").upsert({
    client_folder_id: clientFolderId,
    category,
    drive_folder_id: folder.id,
    folder_name: folder.name,
    managed_by_ai: created,
  }, { onConflict: "client_folder_id,category" });

  return { id: folder.id, name: folder.name, created };
}

async function moveFile(token: string, fileId: string, addParent: string, removeParents: string[]) {
  const remove = removeParents.filter((p) => p && p !== addParent).join(",");
  const qs = `?addParents=${addParent}${remove ? `&removeParents=${remove}` : ""}&fields=${encodeURIComponent(FILE_FIELDS)}`;
  return await gfetch(token, `/files/${fileId}${qs}`, { method: "PATCH", body: JSON.stringify({}) });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx;
  try { ctx = await requireApprovedUser(req); }
  catch (resp) { if (resp instanceof Response) return resp; throw resp; }

  const sb = adminClient();

  try {
    const { op, params = {} } = await req.json();
    const token = await getGlobalDriveAccessToken();
    console.log("[drive-classify] op:", op, "user:", ctx.userId);

    // ─────────── classificar 1 arquivo (opcionalmente aplicar) ───────────
    if (op === "classify") {
      const fileId = String(params.fileId || "");
      if (!fileId) throw new Error("fileId é obrigatório");
      const file = await gfetch(token, `/files/${fileId}?fields=${encodeURIComponent(FILE_FIELDS)}`);
      if (file.mimeType === FOLDER_MIME) throw new Error("Pastas não são classificadas");

      const clientFolderId = String(params.clientFolderId || file.parents?.[0] || "");
      if (!clientFolderId) throw new Error("Pasta de origem não identificada");

      // idempotência: evita duas classificações simultâneas do mesmo arquivo
      const { data: running } = await sb
        .from("drive_classification_log")
        .select("id, created_at")
        .eq("file_id", fileId)
        .eq("status", "processing")
        .gte("created_at", new Date(Date.now() - 3 * 60_000).toISOString())
        .maybeSingle();
      if (running) return json({ busy: true, message: "Este arquivo já está sendo classificado." });

      const { data: log } = await sb.from("drive_classification_log").insert({
        file_id: fileId,
        file_name: file.name,
        mime_type: file.mimeType,
        source_folder_id: clientFolderId,
        source_folder_name: params.clientFolderName || null,
        status: "processing",
        performed_by: params.manual ? "USER" : "AI",
        user_id: ctx.userId === "service-role" ? null : ctx.userId,
      }).select("id").single();

      let cls;
      try {
        cls = await classifyWithAI(token, file);
      } catch (e) {
        // Falha da IA nunca perde o arquivo — apenas marca pendente
        await sb.from("drive_classification_log").update({
          status: "failed", error: (e as Error).message,
        }).eq("id", log!.id);
        return json({
          ok: false, pending: true, logId: log!.id,
          error: (e as Error).message,
          message: "Classificação pendente — o arquivo permanece salvo.",
        });
      }

      // Só move/cria subpasta quando o usuário pediu expressamente (apply === true).
      // Sem isso, a pasta escolhida no upload é definitiva.
      const auto = params.apply === true && cls.confidence >= CONFIDENCE_AUTO;
      if (!auto) {
        await sb.from("drive_classification_log").update({
          status: "needs_review",
          document_type: cls.document_type,
          category: cls.category,
          confidence: cls.confidence,
          reason: cls.reason,
        }).eq("id", log!.id);
        return json({ ok: true, moved: false, needsReview: true, logId: log!.id, ...cls });
      }

      const dest = await getOrCreateCategoryFolder(token, clientFolderId, cls.category);
      await moveFile(token, fileId, dest.id, file.parents || []);
      await sb.from("drive_classification_log").update({
        status: "classified",
        moved: true,
        document_type: cls.document_type,
        category: cls.category,
        confidence: cls.confidence,
        reason: cls.reason,
        destination_folder_id: dest.id,
        destination_folder_name: dest.name,
      }).eq("id", log!.id);

      return json({
        ok: true, moved: true, logId: log!.id,
        destinationFolderId: dest.id, destinationFolderName: dest.name, ...cls,
      });
    }

    // ─────────── aplicar categoria (confirmação/manual) ───────────
    if (op === "applyCategory") {
      const fileId = String(params.fileId || "");
      const category = String(params.category || "");
      if (!fileId || !category) throw new Error("fileId e category são obrigatórios");
      if (!DOCUMENT_CATEGORIES.some((c) => c.key === category)) throw new Error("Categoria inválida");

      const file = await gfetch(token, `/files/${fileId}?fields=${encodeURIComponent(FILE_FIELDS)}`);
      const clientFolderId = String(params.clientFolderId || file.parents?.[0] || "");
      if (!clientFolderId) throw new Error("Pasta de origem não identificada");

      const dest = await getOrCreateCategoryFolder(token, clientFolderId, category);
      if (dest.id === (file.parents?.[0] || "")) {
        return json({ ok: true, moved: false, alreadyThere: true, destinationFolderName: dest.name });
      }
      await moveFile(token, fileId, dest.id, file.parents || []);

      const { data: log } = await sb.from("drive_classification_log").insert({
        action: params.source === "ai_confirm" ? "ai_confirmed_classification" : "manual_classification",
        file_id: fileId,
        file_name: file.name,
        mime_type: file.mimeType,
        document_type: params.documentType || null,
        category,
        confidence: params.confidence ?? null,
        reason: params.reason || null,
        source_folder_id: clientFolderId,
        source_folder_name: params.clientFolderName || null,
        destination_folder_id: dest.id,
        destination_folder_name: dest.name,
        status: "classified",
        moved: true,
        performed_by: params.source === "ai_confirm" ? "AI+USER" : "USER",
        user_id: ctx.userId === "service-role" ? null : ctx.userId,
      }).select("id").single();

      if (params.replaceLogId) {
        await sb.from("drive_classification_log")
          .update({ status: "classified" })
          .eq("id", params.replaceLogId);
      }

      return json({
        ok: true, moved: true, logId: log?.id,
        destinationFolderId: dest.id, destinationFolderName: dest.name,
      });
    }

    // ─────────── desfazer movimentação ───────────
    if (op === "undo") {
      const logId = String(params.logId || "");
      if (!logId) throw new Error("logId é obrigatório");
      const { data: log } = await sb.from("drive_classification_log").select("*").eq("id", logId).maybeSingle();
      if (!log) throw new Error("Registro não encontrado");
      if (!log.moved || log.undone) throw new Error("Nada para desfazer");
      if (!log.source_folder_id) throw new Error("Pasta de origem desconhecida");

      const file = await gfetch(token, `/files/${log.file_id}?fields=${encodeURIComponent(FILE_FIELDS)}`);
      await moveFile(token, log.file_id, log.source_folder_id, file.parents || []);
      await sb.from("drive_classification_log").update({ undone: true, moved: false }).eq("id", logId);
      await sb.from("drive_classification_log").insert({
        action: "undo_move",
        file_id: log.file_id,
        file_name: log.file_name,
        category: log.category,
        source_folder_id: log.destination_folder_id,
        source_folder_name: log.destination_folder_name,
        destination_folder_id: log.source_folder_id,
        destination_folder_name: log.source_folder_name,
        status: "classified",
        moved: true,
        performed_by: "USER",
        user_id: ctx.userId === "service-role" ? null : ctx.userId,
      });
      return json({ ok: true });
    }

    // ─────────── organizar pasta (proposta, sem mover) ───────────
    if (op === "organizeFolder") {
      const folderId = String(params.folderId || "");
      if (!folderId) throw new Error("folderId é obrigatório");
      const q = encodeURIComponent(`'${folderId}' in parents and trashed = false and mimeType != '${FOLDER_MIME}'`);
      const list = await gfetch(token, `/files?q=${q}&fields=${encodeURIComponent(`files(${FILE_FIELDS})`)}&pageSize=60`);
      const files = (list?.files ?? []).slice(0, Number(params.limit) || 40);

      const proposals: any[] = [];
      for (const f of files) {
        try {
          const cls = await classifyWithAI(token, f);
          proposals.push({
            fileId: f.id, fileName: f.name, mimeType: f.mimeType,
            ...cls, folderName: categoryFolderName(cls.category),
          });
        } catch (e) {
          proposals.push({
            fileId: f.id, fileName: f.name, mimeType: f.mimeType,
            category: null, confidence: 0, document_type: null,
            error: (e as Error).message,
          });
        }
      }
      return json({ ok: true, total: files.length, proposals });
    }

    throw new Error(`Operação desconhecida: ${op}`);
  } catch (err) {
    console.error("[drive-classify] error:", err);
    return json({ error: (err as Error).message }, 500);
  }
});
