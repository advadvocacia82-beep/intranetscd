// Edge function: process-documents
// Receives images/PDFs, applies rotation, embeds into a single PDF per call
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { decode as base64Decode, encode as base64Encode } from "https://deno.land/std@0.168.0/encoding/base64.ts";
import { PDFDocument, degrees } from "npm:pdf-lib@1.17.1";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface FileInput { data: string; type: string; name: string; }

const MAX_IMAGE_DIMENSION = 1500;
const MAX_FILE_SIZE_MB = 20;

function b64ToBytes(b64: string): Uint8Array { return base64Decode(b64); }
function bytesToB64(bytes: Uint8Array): string {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return base64Encode(buf as ArrayBuffer);
}
function sizeMB(b64: string): number { return (b64.length * 3 / 4) / (1024 * 1024); }

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  // Onda 2 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const { files, mergeAll = false } = await req.json();
    if (!files || !Array.isArray(files) || files.length === 0) {
      throw new Error('Nenhum arquivo fornecido');
    }

    console.log(`[process-documents] Processando ${files.length} arquivo(s)`);

    const validFiles: FileInput[] = [];
    // Posição de cada arquivo válido no pedido original: devolvida em `sourceIndex` para o cliente casar
    // cada resultado com o arquivo certo (descartar um arquivo deslocava os índices e embaralhava a ordem).
    const origem = new Map<FileInput, number>();
    const warnings: string[] = [];

    for (const [idx, f] of files.entries()) {
      const s = sizeMB(f.data);
      if (s > MAX_FILE_SIZE_MB) {
        warnings.push(`${f.name}: arquivo muito grande (${s.toFixed(1)}MB)`);
        continue;
      }
      validFiles.push(f);
      origem.set(f, idx);
    }

    if (validFiles.length === 0) throw new Error('Nenhum arquivo válido');

    const documents: { name: string; url: string; pageCount: number; sourceIndex: number | null }[] = [];
    const groups = mergeAll ? [validFiles] : validFiles.map(f => [f]);

    for (let g = 0; g < groups.length; g++) {
      const group = groups[g];
      const pdf = await PDFDocument.create();

      for (const file of group) {
        try {
          if (file.type === 'application/pdf') {
            const src = await PDFDocument.load(b64ToBytes(file.data));
            const max = Math.min(src.getPageCount(), 30);
            for (let i = 0; i < max; i++) {
              const [p] = await pdf.copyPages(src, [i]);
              pdf.addPage(p);
            }
            continue;
          }

          const unsupported = ['image/heic', 'image/heif', 'image/avif', 'image/tiff'];
          if (unsupported.includes(file.type) || /\.(heic|heif)$/i.test(file.name)) {
            warnings.push(`${file.name}: HEIC não suportado, converta para JPG`);
            continue;
          }

          const bytes = b64ToBytes(file.data);
          let img;
          try {
            img = file.type.includes('png')
              ? await pdf.embedPng(bytes)
              : await pdf.embedJpg(bytes);
          } catch {
            try { img = await pdf.embedPng(bytes); } catch {
              warnings.push(`${file.name}: erro ao processar imagem`);
              continue;
            }
          }

          let w = img.width, h = img.height;
          if (w > MAX_IMAGE_DIMENSION || h > MAX_IMAGE_DIMENSION) {
            const s = MAX_IMAGE_DIMENSION / Math.max(w, h);
            w = Math.round(w * s); h = Math.round(h * s);
          }

          const page = pdf.addPage([w, h]);
          page.drawImage(img, { x: 0, y: 0, width: w, height: h });
        } catch (e) {
          console.error(`[process-documents] erro em ${file.name}:`, e);
          warnings.push(`${file.name}: erro inesperado`);
        }
      }

      if (pdf.getPageCount() === 0) continue;

      const bytes = await pdf.save();
      const b64 = bytesToB64(bytes);
      const ts = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const name = mergeAll
        ? `Documento_Mesclado_${ts}.pdf`
        : `${(group[0].name || 'Documento').replace(/\.[^.]+$/, '')}_${ts}.pdf`;

      documents.push({
        name,
        url: `data:application/pdf;base64,${b64}`,
        pageCount: pdf.getPageCount(),
        sourceIndex: mergeAll ? null : (origem.get(group[0]) ?? null),
      });
    }

    return new Response(JSON.stringify({
      documents,
      legibilityWarnings: warnings.length > 0 ? warnings : undefined,
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Erro desconhecido';
    console.error('[process-documents] erro:', msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
