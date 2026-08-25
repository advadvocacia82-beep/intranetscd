// Sincroniza a planilha oficial de Precatórios / RPV / Alvarás (Google Drive)
// para a tabela precat_sheet_registros. Nunca expõe credenciais ao frontend.
import * as XLSX from "npm:xlsx@0.18.5";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { getGlobalDriveAccessToken, adminClient } from "../_shared/drive-global.ts";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DEFAULT_FILE_ID = Deno.env.get("PRECATORIOS_SHEET_FILE_ID") || "1AOsRA2mmPFN4eRlY5vvmiZt1oWBwfk0e";

async function downloadWorkbook(fileId: string) {
  const token = await getGlobalDriveAccessToken();
  const metaRes = await fetch(
    `${DRIVE_API}/files/${fileId}?fields=${encodeURIComponent("id,name,mimeType,modifiedTime")}&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const metaTxt = await metaRes.text();
  if (!metaRes.ok) throw new Error(`Drive metadata ${metaRes.status}: ${metaTxt}`);
  const meta = JSON.parse(metaTxt);

  const isNative = meta.mimeType === "application/vnd.google-apps.spreadsheet";
  const url = isNative
    ? `${DRIVE_API}/files/${fileId}/export?mimeType=${encodeURIComponent("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}`
    : `${DRIVE_API}/files/${fileId}?alt=media&supportsAllDrives=true`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Drive download ${res.status}: ${await res.text()}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  return { meta, wb };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }
  try {
    const body = await req.json().catch(() => ({}));
    const op = body.op || "sync";
    const fileId = String(body.fileId || DEFAULT_FILE_ID);

    if (op === "inspect") {
      const { meta, wb } = await downloadWorkbook(fileId);
      const sheets = wb.SheetNames.map((name) => {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: "" }) as any[][];
        return { name, totalRows: rows.length, preview: rows.slice(0, 8) };
      });
      return new Response(JSON.stringify({ meta, sheets }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: `op desconhecida: ${op}` }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[precatorios-sheet-sync]", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
