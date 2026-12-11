// Extract text from an uploaded training document and store it in
// ai_training_documents.content. Supports PDF, DOCX, TXT, and images (OCR via Lovable AI).
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { encode as b64encode } from "https://deno.land/std@0.168.0/encoding/base64.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

const MAX_CONTENT_CHARS = 60_000;

async function extractPdf(bytes: Uint8Array): Promise<string> {
  // Use unpdf — Deno-friendly PDF text extraction (no canvas dep)
  const { extractText, getDocumentProxy } = await import("https://esm.sh/unpdf@0.12.1");
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return (text || "").slice(0, MAX_CONTENT_CHARS);
}

async function extractDocx(bytes: Uint8Array): Promise<string> {
  const mammoth: any = await import("https://esm.sh/mammoth@1.7.2");
  const result = await mammoth.extractRawText({ arrayBuffer: bytes.buffer });
  return result.value || "";
}

async function extractImage(bytes: Uint8Array, mime: string): Promise<string> {
  const dataUrl = `data:${mime};base64,${b64encode(bytes as unknown as ArrayBuffer)}`;
  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "Extraia TODO o texto desta imagem/documento, mantendo estrutura e formatação. Responda apenas com o texto." },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      }],
    }),
  });
  if (!resp.ok) throw new Error(`OCR falhou: ${resp.status}`);
  const j = await resp.json();
  return j.choices?.[0]?.message?.content ?? "";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 2 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const { document_id } = await req.json();
    if (!document_id) {
      return new Response(JSON.stringify({ error: "document_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: doc, error: docErr } = await supabase
      .from("ai_training_documents")
      .select("*")
      .eq("id", document_id)
      .maybeSingle();
    if (docErr || !doc) throw new Error("Documento não encontrado");

    if (!doc.file_url) throw new Error("Documento sem arquivo");

    // file_url stored as path within bucket "ai-training-files"
    const path = doc.file_url.replace(/^.*ai-training-files\//, "");
    const { data: blob, error: dlErr } = await supabase.storage.from("ai-training-files").download(path);
    if (dlErr || !blob) throw new Error(`Download falhou: ${dlErr?.message}`);

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const mime = (doc.content_type || blob.type || "").toLowerCase();
    const name = (doc.file_name || "").toLowerCase();

    let content = "";
    if (mime.includes("pdf") || name.endsWith(".pdf")) {
      content = await extractPdf(bytes);
    } else if (mime.includes("word") || mime.includes("officedocument.wordprocessingml") || name.endsWith(".docx")) {
      content = await extractDocx(bytes);
    } else if (mime.startsWith("text/") || name.endsWith(".txt") || name.endsWith(".md")) {
      content = new TextDecoder().decode(bytes);
    } else if (mime.startsWith("image/")) {
      content = await extractImage(bytes, mime || "image/png");
    } else {
      // Fallback: try as text
      content = new TextDecoder().decode(bytes);
    }

    content = (content || "").trim().slice(0, MAX_CONTENT_CHARS);

    // OCR fallback when text extraction is empty or too short (e.g. scanned PDFs / handwritten)
    let ocr_text: string | null = null;
    let ocr_status: "pending" | "done" | "failed" | "skipped" = "skipped";
    const needsOcr = (mime.includes("pdf") || mime.startsWith("image/")) && (!content || content.length < 50);
    if (needsOcr) {
      try {
        const ocrResp = await fetch(`${SUPABASE_URL}/functions/v1/ocr-document`, {
          method: "POST",
          headers: { Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ file_url: doc.file_url, file_type: mime, agent_id: doc.agent_id, log_usage: false }),
        });
        if (ocrResp.ok) {
          const oj = await ocrResp.json();
          ocr_text = (oj.extracted_text || "").trim().slice(0, MAX_CONTENT_CHARS);
          ocr_status = ocr_text ? "done" : "failed";
          if (ocr_text && (!content || ocr_text.length > content.length)) {
            content = ocr_text;
          }
        } else {
          ocr_status = "failed";
        }
      } catch (e) {
        console.error("[extract-training-doc] OCR fallback failed", e);
        ocr_status = "failed";
      }
    }

    const { error: upErr } = await supabase
      .from("ai_training_documents")
      .update({ content, status: content ? "ready" : "error", ocr_text, ocr_status })
      .eq("id", document_id);
    if (upErr) throw upErr;

    return new Response(JSON.stringify({ ok: true, length: content.length, ocr_status }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[extract-training-doc]", e);
    try {
      const body = await req.clone().json().catch(() => ({}));
      if (body?.document_id) {
        await supabase.from("ai_training_documents")
          .update({ status: "error" }).eq("id", body.document_id);
      }
    } catch {}
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
