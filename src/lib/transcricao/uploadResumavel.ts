// Envio retomável para o armazenamento privado (protocolo TUS do Storage).
// Lê o arquivo em blocos (nunca inteiro na memória), informa porcentagem,
// velocidade e tempo estimado, e retoma automaticamente se a internet oscilar.
import * as tus from "tus-js-client";
import { supabase } from "@/integrations/supabase/client";

export const BUCKET_TRANSCRICAO = "transcricoes-temp";

const ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/upload/resumable`;
const CHUNK = 6 * 1024 * 1024; // exigido pelo Storage

export interface ProgressoEnvio {
  enviados: number;
  total: number;
  pct: number;
  /** bytes por segundo */
  velocidade: number;
  /** segundos restantes estimados */
  restanteSegundos: number;
}

export interface EnvioOpts {
  contentType?: string;
  onProgresso?: (p: ProgressoEnvio) => void;
  cancelado?: () => boolean;
}

const LIMITE_DIRETO = 45 * 1024 * 1024;

/** Confirma que o objeto realmente existe no armazenamento e não está vazio. */
export async function confirmarNoStorage(path: string): Promise<number> {
  const dir = path.split("/").slice(0, -1).join("/");
  const nome = path.split("/").pop()!;
  const { data, error } = await supabase.storage
    .from(BUCKET_TRANSCRICAO)
    .list(dir, { search: nome, limit: 10 });
  if (error) throw new Error(`Não foi possível conferir o arquivo salvo (${error.message}).`);
  const obj = data?.find((o) => o.name === nome);
  const tamanho = Number((obj?.metadata as { size?: number } | undefined)?.size ?? 0);
  if (!obj || tamanho <= 0) {
    throw new Error(`O arquivo "${nome}" não foi salvo no armazenamento (envio incompleto).`);
  }
  return tamanho;
}

/** Envia um arquivo/trecho de forma retomável. Devolve o caminho no armazenamento. */
export async function enviarRetomavel(
  data: Blob | File,
  path: string,
  opts: EnvioOpts = {}
): Promise<string> {
  if (!data.size) throw new Error("O trecho de áudio gerado está vazio.");
  const contentType = opts.contentType || (data as File).type || "application/octet-stream";

  // Trechos pequenos: envio direto (mais simples e estável), com 3 tentativas.
  if (data.size <= LIMITE_DIRETO) {
    const esperas = [0, 2000, 5000];
    let ultimo = "";
    for (const espera of esperas) {
      if (opts.cancelado?.()) throw new Error("Envio cancelado");
      if (espera) await new Promise((r) => setTimeout(r, espera));
      const inicio = Date.now();
      const { error } = await supabase.storage
        .from(BUCKET_TRANSCRICAO)
        .upload(path, data, { contentType, upsert: true });
      if (!error) {
        const seg = Math.max(0.5, (Date.now() - inicio) / 1000);
        opts.onProgresso?.({ enviados: data.size, total: data.size, pct: 100, velocidade: data.size / seg, restanteSegundos: 0 });
        await confirmarNoStorage(path);
        return path;
      }
      ultimo = error.message;
      console.error("[transcricao] envio direto falhou", path, error);
    }
    throw new Error(`Falha ao salvar o áudio no armazenamento (${ultimo}).`);
  }

  const { data: sess } = await supabase.auth.getSession();
  const token = sess?.session?.access_token;
  if (!token) throw new Error("Sessão expirada. Entre novamente para continuar.");

  const chaveRetomada = `transcricao-upload:${path}`;
  const inicio = Date.now();

  await new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(data, {
      endpoint: ENDPOINT,
      // Impressão digital ligada ao caminho: nunca "retoma" o envio de outro arquivo.
      fingerprint: async () => `tus-${BUCKET_TRANSCRICAO}-${path}-${data.size}`,
      retryDelays: [0, 2000, 5000, 10000, 20000, 30000],
      headers: { authorization: `Bearer ${token}`, "x-upsert": "true" },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      storeFingerprintForResuming: true,
      chunkSize: CHUNK,
      metadata: {
        bucketName: BUCKET_TRANSCRICAO,
        objectName: path,
        contentType: opts.contentType || (data as File).type || "application/octet-stream",
        cacheControl: "3600",
      },
      onShouldRetry: () => !opts.cancelado?.(),
      onError: (err) => reject(err instanceof Error ? err : new Error(String(err))),
      onProgress: (enviados, total) => {
        if (opts.cancelado?.()) {
          upload.abort().catch(() => undefined);
          reject(new Error("Envio cancelado"));
          return;
        }
        const seg = Math.max(0.5, (Date.now() - inicio) / 1000);
        const velocidade = enviados / seg;
        opts.onProgresso?.({
          enviados,
          total,
          pct: total ? Math.round((enviados / total) * 100) : 0,
          velocidade,
          restanteSegundos: velocidade > 0 ? Math.round((total - enviados) / velocidade) : 0,
        });
      },
      onSuccess: () => {
        try {
          localStorage.removeItem(chaveRetomada);
        } catch {
          /* ignora */
        }
        resolve();
      },
    });

    // Retoma um envio anterior do mesmo caminho, se existir.
    upload.findPreviousUploads().then((anteriores) => {
      if (anteriores.length) upload.resumeFromPreviousUpload(anteriores[0]);
      upload.start();
    });
  });

  return path;
}

export function formatarVelocidade(bytesPorSegundo: number) {
  if (!bytesPorSegundo || !isFinite(bytesPorSegundo)) return "";
  const mb = bytesPorSegundo / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB/s` : `${Math.round(bytesPorSegundo / 1024)} KB/s`;
}
