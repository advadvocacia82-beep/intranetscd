// Cache compartilhado de extração de arquivos (MD5 + 30 dias).
// Evita reprocessar o mesmo arquivo (PDF/DOCX/imagem) entre uploads.
import SparkMD5 from "spark-md5";
import { supabase } from "@/integrations/supabase/client";

const CHUNK_SIZE = 2 * 1024 * 1024; // 2MB

/** Calcula MD5 de um File usando chunks para suportar arquivos grandes. */
export async function md5OfFile(file: File): Promise<string> {
  const spark = new SparkMD5.ArrayBuffer();
  const total = Math.ceil(file.size / CHUNK_SIZE);
  for (let i = 0; i < total; i++) {
    const slice = file.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    const buf = await slice.arrayBuffer();
    spark.append(buf);
  }
  return spark.end();
}

export interface CachedExtraction {
  md5: string;
  file_name: string | null;
  mime_type: string | null;
  byte_size: number | null;
  content_text: string | null;
  pages: number | null;
  extractor: string | null;
  expires_at: string;
}

/** Procura uma extração ainda válida (não expirada) para o MD5. */
export async function findCachedByMd5(md5: string): Promise<CachedExtraction | null> {
  const { data, error } = await supabase
    .from("ai_agent_file_cache")
    .select("md5,file_name,mime_type,byte_size,content_text,pages,extractor,expires_at")
    .eq("md5", md5)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) {
    console.warn("[aiFileCache] lookup falhou:", error.message);
    return null;
  }
  return (data as CachedExtraction) ?? null;
}

/** Insere ou atualiza um registro de cache, renovando expiração para 30 dias. */
export async function upsertCache(payload: {
  md5: string;
  file_name?: string | null;
  mime_type?: string | null;
  byte_size?: number | null;
  content_text: string;
  pages?: number | null;
  extractor?: string;
}) {
  const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  const { error } = await supabase
    .from("ai_agent_file_cache")
    .upsert(
      {
        md5: payload.md5,
        file_name: payload.file_name ?? null,
        mime_type: payload.mime_type ?? null,
        byte_size: payload.byte_size ?? null,
        content_text: payload.content_text,
        pages: payload.pages ?? null,
        extractor: payload.extractor ?? "browser",
        expires_at: expires,
      },
      { onConflict: "md5" }
    );
  if (error) console.warn("[aiFileCache] upsert falhou:", error.message);
}
