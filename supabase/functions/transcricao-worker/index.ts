// Motor de transcrição em segundo plano.
// Recebe { job_id } e processa as partes de áudio guardadas no bucket privado
// `transcricoes-temp`, transcrevendo cada uma na OpenAI (chave só no servidor).
// Encadeia a si mesmo quando ainda restam partes, para nunca estourar o tempo
// de execução de uma única invocação.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireUser, corsHeaders } from "../_shared/auth.ts";

const BUCKET = "transcricoes-temp";
const MODELO_PRIMARIO = "gpt-4o-transcribe";
const MODELO_SECUNDARIO = "whisper-1";
const LIMITE_INVOCACAO_MS = 110_000; // tempo máximo por invocação antes de encadear
const MAX_TENTATIVAS_PARTE = 3;

type Parte = {
  index: number;
  path: string;
  startSeconds: number;
  texto?: string | null;
  segundos?: number;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function admin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );
}

function hhmmss(total: number) {
  const s = Math.max(0, Math.round(total));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Junta transcrições removendo repetições nas emendas. */
function juntar(partes: string[]) {
  const limpo = partes.map((p) => (p || "").trim()).filter(Boolean);
  if (!limpo.length) return "";
  let out = limpo[0];
  for (let i = 1; i < limpo.length; i++) {
    const next = limpo[i];
    let overlap = 0;
    const max = Math.min(300, out.length, next.length);
    for (let len = max; len >= 25; len--) {
      if (out.slice(-len).toLowerCase() === next.slice(0, len).toLowerCase()) {
        overlap = len;
        break;
      }
    }
    out += "\n\n" + next.slice(overlap).trim();
  }
  return out.trim();
}

async function transcreverParte(bytes: Uint8Array, nome: string, mime: string) {
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY não configurada no servidor.");

  let ultimoErro = "";
  for (const modelo of [MODELO_PRIMARIO, MODELO_SECUNDARIO]) {
    for (let tentativa = 0; tentativa < MAX_TENTATIVAS_PARTE; tentativa++) {
      const fd = new FormData();
      fd.append("file", new File([bytes], nome, { type: mime }), nome);
      fd.append("model", modelo);
      fd.append("language", "pt");
      fd.append("response_format", "json");
      const resp = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
        body: fd,
      });
      if (resp.ok) {
        const data = await resp.json();
        return { texto: String(data?.text ?? "").trim(), modelo };
      }
      const txt = await resp.text();
      ultimoErro = `${resp.status} ${txt.slice(0, 300)}`;
      console.error(`[transcricao-worker] openai ${modelo} ${resp.status}: ${txt.slice(0, 400)}`);
      if (resp.status === 429 || resp.status >= 500) {
        const ra = Number(resp.headers.get("retry-after"));
        await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 20_000) : 2000 * (tentativa + 1));
        continue;
      }
      break; // erro definitivo neste modelo: tenta o próximo
    }
  }
  throw new Error(`Falha na transcrição do áudio (${ultimoErro || "erro desconhecido"}).`);
}

function mimeDoPath(path: string) {
  if (path.endsWith(".wav")) return "audio/wav";
  if (path.endsWith(".mp3")) return "audio/mpeg";
  if (path.endsWith(".m4a")) return "audio/mp4";
  if (path.endsWith(".webm")) return "video/webm";
  if (path.endsWith(".ogg")) return "audio/ogg";
  return "video/mp4";
}

async function encadear(jobId: string) {
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/transcricao-worker`;
  const p = fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-service-role-key": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
    },
    body: JSON.stringify({ job_id: jobId }),
  }).catch((e) => console.error("[transcricao-worker] encadeamento falhou", e));
  const rt = (globalThis as unknown as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  rt?.waitUntil?.(p);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx;
  try {
    ctx = await requireUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const db = admin();
  const t0 = Date.now();
  let jobId = "";

  try {
    const body = await req.json();
    jobId = String(body?.job_id ?? "");
    if (!jobId) return json({ error: "job_id obrigatório" }, 400);

    const { data: job, error: jobErr } = await db
      .from("transcricao_jobs")
      .select("*")
      .eq("id", jobId)
      .maybeSingle();
    if (jobErr || !job) return json({ error: "Trabalho não encontrado" }, 404);
    if (!ctx.isServiceRole && job.user_id !== ctx.userId) return json({ error: "Sem acesso" }, 403);

    const partes: Parte[] = Array.isArray(job.partes) ? (job.partes as Parte[]) : [];
    if (!partes.length) {
      await db.from("transcricao_jobs").update({
        status: "erro",
        erro: "Nenhuma parte de áudio foi enviada.",
      }).eq("id", jobId);
      return json({ error: "Nenhuma parte de áudio" }, 400);
    }

    const tempos: Record<string, number> = { ...(job.tempos as Record<string, number> ?? {}) };

    // Cancelamento
    const cancelado = async () => {
      const { data } = await db.from("transcricao_jobs").select("cancelado").eq("id", jobId).maybeSingle();
      return Boolean(data?.cancelado);
    };

    const limparArquivos = async () => {
      const paths = partes.map((p) => p.path).filter(Boolean);
      if (paths.length) await db.storage.from(BUCKET).remove(paths);
    };

    if (await cancelado()) {
      await limparArquivos();
      await db.from("transcricao_jobs").update({ status: "cancelado", etapa_msg: "Cancelado" }).eq("id", jobId);
      return json({ ok: true, status: "cancelado" });
    }

    if (job.status === "concluido") return json({ ok: true, status: "concluido" });

    await db.from("transcricao_jobs").update({
      status: "transcrevendo",
      erro: null,
      etapa_msg: `Transcrevendo parte ${(partes.filter((p) => p.texto).length) + 1} de ${partes.length}`,
    }).eq("id", jobId);

    let modeloUsado: string | null = job.modelo ?? null;

    for (let i = 0; i < partes.length; i++) {
      const parte = partes[i];
      if (typeof parte.texto === "string") continue;

      if (await cancelado()) {
        await limparArquivos();
        await db.from("transcricao_jobs").update({ status: "cancelado", etapa_msg: "Cancelado" }).eq("id", jobId);
        return json({ ok: true, status: "cancelado" });
      }

      const inicioParte = Date.now();
      const { data: arquivo, error: dlErr } = await db.storage.from(BUCKET).download(parte.path);
      if (dlErr || !arquivo) throw new Error(`Não foi possível ler o áudio enviado (parte ${i + 1}).`);
      const bytes = new Uint8Array(await arquivo.arrayBuffer());

      const { texto, modelo } = await transcreverParte(
        bytes,
        parte.path.split("/").pop() || `parte-${i}`,
        mimeDoPath(parte.path)
      );
      modeloUsado = modelo;
      parte.texto = texto;
      parte.segundos = Math.round((Date.now() - inicioParte) / 1000);
      tempos[`parte_${i + 1}_s`] = parte.segundos;
      console.log(`[transcricao-worker] job=${jobId} parte=${i + 1}/${partes.length} ${parte.segundos}s modelo=${modelo} chars=${texto.length}`);

      const feitas = partes.filter((p) => typeof p.texto === "string").length;
      await db.from("transcricao_jobs").update({
        partes,
        parte_atual: feitas,
        total_partes: partes.length,
        modelo: modeloUsado,
        progresso: Math.min(85, 15 + Math.round((feitas / partes.length) * 70)),
        etapa_msg:
          feitas < partes.length
            ? `Transcrevendo parte ${feitas + 1} de ${partes.length}`
            : "Áudio transcrito",
        tempos,
      }).eq("id", jobId);

      // Encadeia nova invocação se o tempo desta estiver acabando
      if (Date.now() - t0 > LIMITE_INVOCACAO_MS && partes.some((p) => typeof p.texto !== "string")) {
        await encadear(jobId);
        return json({ ok: true, status: "transcrevendo", encadeado: true });
      }
    }

    // ---- Organização do texto (IA já existente) ----
    let final = juntar(
      partes.map((p) =>
        p.texto && job.timestamps_modo !== "nenhum" && partes.length > 1
          ? `[${hhmmss(p.startSeconds || 0)}] ${p.texto}`
          : (p.texto ?? "")
      )
    );

    if (!final.trim()) {
      await limparArquivos();
      await db.from("transcricao_jobs").update({
        status: "erro",
        erro: "Não foi possível reconhecer fala neste arquivo.",
        etapa_msg: null,
      }).eq("id", jobId);
      return json({ error: "Áudio sem fala reconhecível" }, 422);
    }

    await db.from("transcricao_jobs").update({
      status: "organizando",
      progresso: 88,
      etapa_msg: "Organizando o texto",
      transcricao: final,
    }).eq("id", jobId);

    const inicioOrg = Date.now();
    try {
      const resp = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/transcricao-pos-processar`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-service-role-key": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify({
          texto: final,
          acao: "limpar",
          instrucoes: job.instrucoes ?? "",
          timestamps: job.timestamps_modo ?? "nenhum",
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.resultado) final = data.resultado;
      } else {
        console.error("[transcricao-worker] pos-processar", resp.status, (await resp.text()).slice(0, 300));
      }
    } catch (e) {
      console.error("[transcricao-worker] pos-processar falhou", e);
    }
    tempos.organizacao_s = Math.round((Date.now() - inicioOrg) / 1000);

    // ---- Histórico + limpeza ----
    const palavras = final.trim() ? final.trim().split(/\s+/).length : 0;
    const totalSegundos = Math.round(
      (Date.now() - new Date(job.created_at as string).getTime()) / 1000
    );
    const { data: hist } = await db
      .from("transcricoes_historico")
      .insert({
        user_id: job.user_id,
        arquivo_nome: job.arquivo_nome,
        arquivo_tamanho: job.arquivo_tamanho,
        duracao_segundos: job.duracao_segundos,
        tempo_processamento_segundos: totalSegundos,
        palavras,
        modelo: modeloUsado,
        status: "concluida",
        instrucoes: job.instrucoes,
        timestamps_modo: job.timestamps_modo,
        transcricao: final,
      })
      .select("id")
      .maybeSingle();

    await limparArquivos();

    tempos.total_s = totalSegundos;
    await db.from("transcricao_jobs").update({
      status: "concluido",
      progresso: 100,
      etapa_msg: "Concluído",
      transcricao: final,
      modelo: modeloUsado,
      historico_id: hist?.id ?? null,
      partes,
      tempos,
      erro: null,
      concluido_at: new Date().toISOString(),
    }).eq("id", jobId);

    console.log(`[transcricao-worker] job=${jobId} CONCLUÍDO ${JSON.stringify(tempos)}`);
    return json({ ok: true, status: "concluido", palavras, tempos });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[transcricao-worker] erro", msg);
    if (jobId) {
      const { data } = await db.from("transcricao_jobs").select("tentativas").eq("id", jobId).maybeSingle();
      await db.from("transcricao_jobs").update({
        status: "erro",
        erro: msg,
        etapa_msg: null,
        tentativas: (data?.tentativas ?? 0) + 1,
      }).eq("id", jobId);
    }
    return json({ error: msg }, 500);
  }
});
