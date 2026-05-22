import { requireApprovedUser } from "../_shared/auth.ts";
import { getGlobalDriveAccessToken } from "../_shared/drive-global.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try { await requireApprovedUser(req); }
  catch (resp) { if (resp instanceof Response) return resp; throw resp; }

  try {
    const form = await req.formData();
    const file = form.get("file") as File | null;
    const parentId = form.get("parentId") as string | null;
    if (!file) {
      return new Response(JSON.stringify({ error: "Arquivo ausente" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = await getGlobalDriveAccessToken();
    const metadata = {
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      ...(parentId ? { parents: [parentId] } : {}),
    };

    const boundary = "--lovable-" + crypto.randomUUID();
    const arrayBuf = await file.arrayBuffer();
    const meta = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`;
    const fileHeader = `--${boundary}\r\nContent-Type: ${metadata.mimeType}\r\n\r\n`;
    const closing = `\r\n--${boundary}--`;

    const encoder = new TextEncoder();
    const head = encoder.encode(meta + fileHeader);
    const tail = encoder.encode(closing);
    const body = new Uint8Array(head.length + arrayBuf.byteLength + tail.length);
    body.set(head, 0);
    body.set(new Uint8Array(arrayBuf), head.length);
    body.set(tail, head.length + arrayBuf.byteLength);

    const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,iconLink,thumbnailLink,webViewLink,parents", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    const data = await res.json();
    if (!res.ok) {
      console.error("[drive-upload] error:", data);
      return new Response(JSON.stringify({ error: data?.error?.message || "Upload falhou" }), {
        status: res.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[drive-upload] error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
