// API usada EXCLUSIVAMENTE pelo servidor de mídia (FFmpeg) externo.
// O servidor nunca recebe a chave de serviço: autentica-se com
// TRANSCRICAO_WORKER_SECRET e esta função faz as operações no banco/armazenamento.
//
// Ações: heartbeat, reivindicar, renovar, info, url_envio, registrar_parte,
// concluir_corte, falha, varrer.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BUCKET = "transcricoes-temp";
const LEASE_MS = 10 * 60 * 1000;
const MAX_TENTATIVAS_CORTE = 3;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const db = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function waitUntil(p: Promise<unknown>) {
  const rt = (globalThis as unknown as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
    .EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(p);
}

function acionarTranscricao(jobId: string) {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const p = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/transcricao-worker`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-service-role-key": key,
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ job_id: jobId }),
  })
    .then((r) => r.text())
    .catch((e) => console.error("[transcricao-media] acionar worker falhou", jobId, e));
  waitUntil(p);
}

async function objetoExiste(sb: ReturnType<typeof db>, path: string) {
  const dir = path.split("/").slice(0, -1).join("/");
  const nome = path.split("/").pop()!;
  const { data, error } = await sb.storage.from(BUCKET).list(dir, { search: nome, limit: 10 });
  if (error) return 0;
  const o = data?.find((x) => x.name === nome);
  return Number((o?.metadata as { size?: number } | undefined)?.size ?? 0);
}

/** Aciona o motor de transcrição se nenhuma parte estiver em andamento. */
async function acionarSeOcioso(sb: ReturnType<typeof db>, jobId: string) {
  const { count } = await sb
    .from("transcricao_partes")
    .select("id", { count: "exact", head: true })
    .eq("job_id", jobId)
    .eq("status", "transcrevendo");
  if (!count) acionarTranscricao(jobId);
}

Deno.serve(async (req) => {
  const segredo = Deno.env.get("TRANSCRICAO_WORKER_SECRET") ?? "";
  const recebido = req.headers.get("x-worker-secret") ?? "";
  if (!segredo) return json({ error: "TRANSCRICAO_WORKER_SECRET não configurado" }, 500);
  if (!iguais(segredo, recebido)) return json({ error: "Não autorizado" }, 401);
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  const sb = db();
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }
  const acao = String(body.acao ?? "");
  const workerId = String(body.worker_id ?? "").slice(0, 80);
  const jobId = String(body.job_id ?? "");

  try {
    switch (acao) {
      case "heartbeat": {
        await sb.from("transcricao_media_workers").upsert({
          worker_id: workerId,
          versao: String(body.versao ?? ""),
          ultimo_sinal: new Date().toISOString(),
          job_atual: (body.job_atual as string) || null,
          info: (body.info as Record<string, unknown>) ?? null,
        });
        return json({ ok: true });
      }

      case "reivindicar": {
        const agora = new Date().toISOString();
        const { data: candidatos } = await sb
          .from("transcricao_jobs")
          .select("id, corte_lease_ate")
          .eq("fase", "aguardando_corte")
          .eq("cancelado", false)
          .eq("pausado", false)
          .not("arquivo_path", "is", null)
          .order("created_at", { ascending: true })
          .limit(10);
        for (const c of candidatos ?? []) {
          if (c.corte_lease_ate && c.corte_lease_ate > agora) continue;
          // Bloqueio otimista: só um servidor consegue a reserva.
          let q = sb
            .from("transcricao_jobs")
            .update({
              corte_worker: workerId,
              corte_lease_ate: new Date(Date.now() + LEASE_MS).toISOString(),
              corte_iniciado_at: agora,
              status: "extraindo_audio",
              etapa_msg: "Preparando o vídeo no servidor",
            })
            .eq("id", c.id)
            .eq("fase", "aguardando_corte");
          q = c.corte_lease_ate ? q.eq("corte_lease_ate", c.corte_lease_ate) : q.is("corte_lease_ate", null);
          const { data: job } = await q
            .select("id, arquivo_path, arquivo_nome, duracao_segundos, segmento_segundos, overlap_segundos")
            .maybeSingle();
          if (!job) continue;

          const { data: assinada, error } = await sb.storage
            .from(BUCKET)
            .createSignedUrl(job.arquivo_path as string, 6 * 3600);
          if (error || !assinada) {
            await sb
              .from("transcricao_jobs")
              .update({
                fase: "pronto",
                status: "erro",
                erro: `Arquivo original não encontrado no armazenamento (${error?.message ?? "sem link"}).`,
                corte_lease_ate: null,
              })
              .eq("id", job.id);
            continue;
          }
          // Partes que já existem e não precisam ser recortadas.
          const { data: partes } = await sb
            .from("transcricao_partes")
            .select("indice, status")
            .eq("job_id", job.id);
          const pular = (partes ?? []).filter((p) => p.status !== "recortar").map((p) => p.indice);
          return json({ job, url: assinada.signedUrl, pular });
        }
        return json({ job: null });
      }

      case "renovar": {
        const { data } = await sb
          .from("transcricao_jobs")
          .update({ corte_lease_ate: new Date(Date.now() + LEASE_MS).toISOString() })
          .eq("id", jobId)
          .eq("corte_worker", workerId)
          .select("cancelado, pausado")
          .maybeSingle();
        return json({ ok: Boolean(data), cancelado: Boolean(data?.cancelado), pausado: Boolean(data?.pausado) });
      }

      case "info": {
        const temAudio = Boolean(body.tem_audio);
        const duracao = Number(body.duracao) || null;
        const patch: Record<string, unknown> = {
          tem_audio: temAudio,
          arquivo_formato: String(body.formato ?? "").slice(0, 80) || null,
          segmento_segundos: Number(body.segmento_segundos) || null,
          total_partes: Number(body.total_partes) || null,
          etapa_msg: temAudio ? "Extraindo o áudio e cortando as partes" : null,
        };
        if (duracao) patch.duracao_segundos = duracao;
        if (!temAudio) {
          Object.assign(patch, {
            fase: "pronto",
            status: "erro",
            erro: "Este arquivo não possui faixa de áudio. Envie um vídeo com som ou um arquivo de áudio.",
            corte_lease_ate: null,
          });
        }
        await sb.from("transcricao_jobs").update(patch).eq("id", jobId).eq("corte_worker", workerId);
        return json({ ok: true });
      }

      case "url_envio": {
        const { data: job } = await sb
          .from("transcricao_jobs")
          .select("user_id")
          .eq("id", jobId)
          .eq("corte_worker", workerId)
          .maybeSingle();
        if (!job) return json({ error: "Reserva perdida" }, 409);
        const indice = Math.max(0, Math.floor(Number(body.indice)));
        const path = `${job.user_id}/${jobId}/partes/parte-${String(indice).padStart(3, "0")}.mp3`;
        const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path, { upsert: true });
        if (error || !data) return json({ error: error?.message ?? "sem link de envio" }, 500);
        return json({ path, url: data.signedUrl });
      }

      case "registrar_parte": {
        const { data: job } = await sb
          .from("transcricao_jobs")
          .select("user_id, total_partes")
          .eq("id", jobId)
          .eq("corte_worker", workerId)
          .maybeSingle();
        if (!job) return json({ error: "Reserva perdida" }, 409);
        const indice = Math.max(0, Math.floor(Number(body.indice)));
        const path = String(body.path ?? "");
        if (!path.startsWith(`${job.user_id}/${jobId}/`)) return json({ error: "Caminho inválido" }, 400);
        const tamanho = await objetoExiste(sb, path);
        if (tamanho <= 0) return json({ error: `Parte ${indice + 1} não foi salva no armazenamento` }, 422);

        const { data: existente } = await sb
          .from("transcricao_partes")
          .select("id, status")
          .eq("job_id", jobId)
          .eq("indice", indice)
          .maybeSingle();
        const linha = {
          path,
          inicio_segundos: Number(body.inicio) || 0,
          fim_segundos: Number(body.fim) || null,
          overlap_segundos: Number(body.overlap) || 0,
          tamanho_bytes: tamanho,
        };
        if (!existente) {
          await sb.from("transcricao_partes").insert({
            job_id: jobId,
            user_id: job.user_id,
            indice,
            status: "aguardando",
            tentativas: 0,
            ...linha,
          });
        } else if (existente.status !== "concluida") {
          // Idempotente: nunca reabre uma parte já concluída.
          await sb
            .from("transcricao_partes")
            .update({ ...linha, status: "aguardando", tentativas: 0, erro: null })
            .eq("id", existente.id);
        }
        const prontas = Number(body.prontas) || indice + 1;
        await sb
          .from("transcricao_jobs")
          .update({
            status: "transcrevendo",
            progresso: Math.min(15, 5 + Math.round((prontas / Math.max(1, job.total_partes ?? prontas)) * 10)),
            etapa_msg: `Cortando partes (${prontas} de ${job.total_partes ?? "?"} prontas)`,
            corte_lease_ate: new Date(Date.now() + LEASE_MS).toISOString(),
          })
          .eq("id", jobId);
        await acionarSeOcioso(sb, jobId);
        return json({ ok: true, tamanho });
      }

      case "concluir_corte": {
        const total = Math.max(1, Math.floor(Number(body.total)));
        await sb
          .from("transcricao_jobs")
          .update({
            fase: "pronto",
            total_partes: total,
            corte_lease_ate: null,
            corte_concluido_at: new Date().toISOString(),
            etapa_msg: "Todas as partes cortadas — transcrevendo",
          })
          .eq("id", jobId)
          .eq("corte_worker", workerId);
        acionarTranscricao(jobId);
        return json({ ok: true });
      }

      case "falha": {
        const erro = String(body.erro ?? "Falha desconhecida").slice(0, 800);
        const { data: job } = await sb
          .from("transcricao_jobs")
          .select("corte_tentativas")
          .eq("id", jobId)
          .maybeSingle();
        const tentativas = (job?.corte_tentativas ?? 0) + 1;
        const definitivo = Boolean(body.definitivo) || tentativas >= MAX_TENTATIVAS_CORTE;
        console.error(`[transcricao-media] job=${jobId} corte falhou (${tentativas}): ${erro}`);
        await sb
          .from("transcricao_jobs")
          .update(
            definitivo
              ? { corte_tentativas: tentativas, corte_lease_ate: null, fase: "pronto", status: "erro", erro }
              : {
                  corte_tentativas: tentativas,
                  // Nova tentativa após pausa progressiva.
                  corte_lease_ate: new Date(Date.now() + tentativas * 60_000).toISOString(),
                  etapa_msg: `Tentando novamente a preparação do vídeo (${tentativas}/${MAX_TENTATIVAS_CORTE})`,
                }
          )
          .eq("id", jobId);
        return json({ ok: true, definitivo });
      }

      case "varrer": {
        // Recupera partes travadas e reacende trabalhos parados.
        const limite = new Date(Date.now() - 10 * 60 * 1000).toISOString();
        await sb
          .from("transcricao_partes")
          .update({ status: "aguardando" })
          .eq("status", "transcrevendo")
          .lt("iniciado_at", limite);

        const parado = new Date(Date.now() - 2 * 60 * 1000).toISOString();
        const { data: jobs } = await sb
          .from("transcricao_jobs")
          .select("id")
          .in("status", ["transcrevendo", "organizando"])
          .eq("cancelado", false)
          .eq("pausado", false)
          .lt("updated_at", parado)
          .limit(10);
        for (const j of jobs ?? []) await acionarSeOcioso(sb, j.id);
        return json({ ok: true, reacendidos: jobs?.length ?? 0 });
      }

      default:
        return json({ error: "Ação desconhecida" }, 400);
    }
  } catch (e) {
    console.error("[transcricao-media]", acao, e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
