// Faz o download binário de um arquivo do Google Drive (conexão global) e
// devolve os bytes para o navegador — usado para transcrever gravações do Meet.
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { getGlobalDriveAccessToken } from "../_shared/drive-global.ts";

const MAX_BYTES = 200 * 1024 * 1024; // 200 MB

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    let fileId = new URL(req.url).searchParams.get("fileId") || "";
    if (!fileId && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      fileId = String((body as any)?.fileId || "");
    }
    if (!fileId) return json({ error: "fileId é obrigatório" }, 400);

    const token = await getGlobalDriveAccessToken();
    const meta = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?fields=size,name,mimeType`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!meta.ok) {
      const t = await meta.text();
      console.error("[drive-media] meta error", meta.status, t);
      return json({ error: `Drive API ${meta.status}` }, meta.status);
    }
    const info = await meta.json();
    if (Number(info.size || 0) > MAX_BYTES) {
      return json({ error: "Arquivo maior que 200 MB — baixe manualmente e envie a transcrição" }, 413);
    }

    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok || !res.body) {
      const t = await res.text().catch(() => "");
      console.error("[drive-media] download error", res.status, t);
      return json({ error: `Falha ao baixar do Drive (${res.status})` }, 500);
    }

    return new Response(res.body, {
      headers: {
        ...corsHeaders,
        "Content-Type": info.mimeType || "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[drive-media] error", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
