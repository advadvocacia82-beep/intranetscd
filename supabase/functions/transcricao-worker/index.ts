// Motor de transcrição em segundo plano.
// Recebe { job_id } e processa as partes registradas em `transcricao_partes`
// (áudio guardado no bucket privado `transcricoes-temp`), transcrevendo várias
// partes em paralelo com limite de concorrência. Cada parte tem status e
// tentativas próprios: uma falha isolada é refeita sem reiniciar o trabalho.
// Encadeia a si mesmo antes de estourar o tempo de execução da invocação.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireUser, corsHeaders } from "../_shared/auth.ts";

const BUCKET = "transcricoes-temp";
const MODELO_PRIMARIO = "gpt-4o-transcribe";
const MODELO_SECUNDARIO = "whisper-1";
const LIMITE_INVOCACAO_MS = 110_000;
const MAX_TENTATIVAS_PARTE = 3;
const CONCORRENCIA_PADRAO = 4;

const PROMPT_PT =
  "Transcrição em português do Brasil de gravação jurídica (audiência, reunião ou depoimento). " +
  "Preserve exatamente nomes próprios, números, valores, datas, números de processo e termos " +
  "jurídicos. Não invente palavras: marque trechos incompreensíveis como [inaudível]. " +
  "Quando houver troca clara de voz, inicie nova linha identificando o interlocutor.";

type PartePersistida = {
  id: string;
  indice: number;
  path: string;
  status: string;
  tentativas: number;
  texto: string | null;
  inicio_segundos: number;
  overlap_segundos: number;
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

/** Junta transcrições removendo a repetição criada pela sobreposição. */
function juntar(partes: string[]) {
  const limpo = partes.map((p) => (p || "").trim()).filter(Boolean);
  if (!limpo.length) return "";
  let out = limpo[0];
  for (let i = 1; i < limpo.length; i++) {
    const next = limpo[i];
    let overlap = 0;
    const max = Math.min(600, out.length, next.length);
    for (let len = max; len >= 20; len--) {
      if (out.slice(-len).toLowerCase() === next.slice(0, len).toLowerCase()) {
        overlap = len;
        break;
      }
    }
    out += "\n\n" + next.slice(overlap).trim();
  }
  return out.trim();
}

type Segmento = { inicio: number; fim: number; texto: string };

/** Com horários: whisper-1 devolve os trechos com início/fim. */
async function transcreverComHorarios(bytes: Uint8Array, nome: string, mime: string) {
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY não configurada no servidor.");
  let ultimo = "";
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const fd = new FormData();
    fd.append("file", new File([bytes], nome, { type: mime }), nome);
    fd.append("model", "whisper-1");
    fd.append("language", "pt");
    fd.append("prompt", PROMPT_PT);
    fd.append("response_format", "verbose_json");
    fd.append("timestamp_granularities[]", "segment");
    const resp = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
      body: fd,
    });
    if (resp.ok) {
      const d = await resp.json();
      const segmentos: Segmento[] = (d?.segments ?? []).map((x: { start: number; end: number; text: string }) => ({
        inicio: Number(x.start) || 0,
        fim: Number(x.end) || 0,
        texto: String(x.text ?? "").trim(),
      }));
      return { texto: String(d?.text ?? "").trim(), modelo: "whisper-1", segmentos };
    }
    const txt = await resp.text();
    ultimo = `${resp.status} ${txt.slice(0, 300)}`;
    console.error(`[transcricao-worker] whisper verbose ${resp.status}: ${txt.slice(0, 300)}`);
    if (resp.status === 429 || resp.status >= 500) {
      await sleep(3000 * (tentativa + 1));
      continue;
    }
    break;
  }
  throw new Error(`Falha na transcrição com horários (${ultimo || "erro desconhecido"}).`);
}

async function transcreverAudio(bytes: Uint8Array, nome: string, mime: string) {
  const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
  if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY não configurada no servidor.");

  let ultimoErro = "";
  for (const modelo of [MODELO_PRIMARIO, MODELO_SECUNDARIO]) {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const fd = new FormData();
      fd.append("file", new File([bytes], nome, { type: mime }), nome);
      fd.append("model", modelo);
      fd.append("language", "pt");
      fd.append("prompt", PROMPT_PT);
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
      break;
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

function encadear(jobId: string) {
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

  const lerPartes = async () =>
    ((
      await db
        .from("transcricao_partes")
        .select("id, indice, path, status, tentativas, texto, inicio_segundos, overlap_segundos")
        .eq("job_id", jobId)
        .order("indice", { ascending: true })
    ).data ?? []) as PartePersistida[];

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
    if (job.status === "concluido") return json({ ok: true, status: "concluido" });

    const tempos: Record<string, number> = { ...((job.tempos as Record<string, number>) ?? {}) };
    const concorrencia = Math.max(1, Math.min(5, Number(job.concorrencia) || CONCORRENCIA_PADRAO));

    const estado = async () => {
      const { data } = await db
        .from("transcricao_jobs")
        .select("cancelado, pausado, fase")
        .eq("id", jobId)
        .maybeSingle();
      return {
        cancelado: Boolean(data?.cancelado),
        pausado: Boolean(data?.pausado),
        fase: String(data?.fase ?? "pronto"),
      };
    };

    const limparArquivos = async (partes: PartePersistida[]) => {
      const paths = partes.map((p) => p.path).filter(Boolean);
      if (paths.length) await db.storage.from(BUCKET).remove(paths);
    };

    let partes = await lerPartes();
    if (!partes.length) {
      // Trabalho antigo (partes apenas no campo jsonb) — migra para a nova tabela.
      const antigas = Array.isArray(job.partes)
        ? (job.partes as { index: number; path: string; startSeconds?: number; texto?: string | null }[])
        : [];
      if (!antigas.length) {
        await db
          .from("transcricao_jobs")
          .update({ status: "erro", erro: "Nenhuma parte de áudio foi enviada." })
          .eq("id", jobId);
        return json({ error: "Nenhuma parte de áudio" }, 400);
      }
      await db.from("transcricao_partes").upsert(
        antigas.map((p) => ({
          job_id: jobId,
          user_id: job.user_id,
          indice: p.index,
          path: p.path,
          inicio_segundos: p.startSeconds ?? 0,
          overlap_segundos: 0,
          status: typeof p.texto === "string" ? "concluida" : "aguardando",
          texto: p.texto ?? null,
        })),
        { onConflict: "job_id,indice" }
      );
      partes = await lerPartes();
    }

    let st = await estado();
    if (st.cancelado) {
      await limparArquivos(partes);
      await db
        .from("transcricao_jobs")
        .update({ status: "cancelado", etapa_msg: "Cancelado" })
        .eq("id", jobId);
      return json({ ok: true, status: "cancelado" });
    }
    if (st.pausado) {
      await db
        .from("transcricao_jobs")
        .update({ status: "pausado", etapa_msg: "Pausado" })
        .eq("id", jobId);
      return json({ ok: true, status: "pausado" });
    }

    let modeloUsado: string | null = job.modelo ?? null;

    const publicarParcial = async () => {
      const atuais = await lerPartes();
      const feitas = atuais.filter((p) => p.status === "concluida");
      const parcial = juntar(
        atuais
          .filter((p) => p.status === "concluida" && p.texto)
          .map((p) =>
            job.timestamps_modo !== "nenhum" && atuais.length > 1
              ? `[${hhmmss(p.inicio_segundos || 0)}] ${p.texto}`
              : (p.texto ?? "")
          )
      );
      const total = Math.max(atuais.length, Number(job.total_partes) || 0);
      await db
        .from("transcricao_jobs")
        .update({
          parte_atual: feitas.length,
          total_partes: total,
          modelo: modeloUsado,
          transcricao: parcial || null,
          progresso: Math.min(85, 15 + Math.round((feitas.length / Math.max(1, total)) * 70)),
          etapa_msg:
            feitas.length < total
              ? `Transcrevendo parte ${Math.min(total, feitas.length + 1)} de ${total}`
              : "Transcrição parcial disponível",
          tempos,
        })
        .eq("id", jobId);
      return atuais;
    };

    // ---- Processa as partes pendentes com concorrência limitada ----
    const processarUma = async (parte: PartePersistida) => {
      const inicio = Date.now();
      // Reserva a parte (evita duas invocações pegarem a mesma).
      const { data: reservada } = await db
        .from("transcricao_partes")
        .update({
          status: "transcrevendo",
          tentativas: parte.tentativas + 1,
          iniciado_at: new Date().toISOString(),
          erro: null,
        })
        .eq("id", parte.id)
        .in("status", ["aguardando", "erro"])
        .select("id")
        .maybeSingle();
      if (!reservada) return;

      try {
        const { data: arquivo, error: dlErr } = await db.storage.from(BUCKET).download(parte.path);
        if (dlErr || !arquivo) {
          const det = dlErr ? `${(dlErr as { name?: string }).name ?? ""} ${dlErr.message}`.trim() : "sem conteúdo";
          console.error(`[transcricao-worker] download falhou path=${parte.path}: ${det}`);
          if (job.processador === "servidor" && job.arquivo_path) {
            // Recria somente esta parte a partir do vídeo original.
            await db
              .from("transcricao_partes")
              .update({ status: "recortar", erro: `Áudio ausente (${det}); recriando a parte.` })
              .eq("id", parte.id);
            await db
              .from("transcricao_jobs")
              .update({ fase: "aguardando_corte", corte_lease_ate: null, corte_tentativas: 0 })
              .eq("id", jobId);
            return;
          }
          throw new Error(
            `O áudio desta parte não está no armazenamento (${det}). Envie o arquivo novamente.`
          );
        }
        const bytes = new Uint8Array(await arquivo.arrayBuffer());
        if (bytes.length < 1024) throw new Error(`O áudio desta parte está vazio (${bytes.length} bytes).`);
        if (bytes.length > 25 * 1024 * 1024) {
          throw new Error(`Parte com ${(bytes.length / 1048576).toFixed(1)} MB excede o limite de 25 MB da OpenAI.`);
        }
        const nomeParte = parte.path.split("/").pop() || `parte-${parte.indice}`;
        let segmentos: Segmento[] | null = null;
        let texto: string;
        let modelo: string;
        if (job.timestamps_modo && job.timestamps_modo !== "nenhum") {
          const r = await transcreverComHorarios(bytes, nomeParte, mimeDoPath(parte.path));
          texto = r.texto;
          modelo = r.modelo;
          // Horários no tempo real do vídeo, descartando a sobreposição inicial.
          const base = Number(parte.inicio_segundos) || 0;
          const ov = Number(parte.overlap_segundos) || 0;
          segmentos = r.segmentos
            .filter((sg) => sg.texto && sg.fim > ov)
            .map((sg) => ({ inicio: base + sg.inicio, fim: base + sg.fim, texto: sg.texto }));
        } else {
          const r = await transcreverAudio(bytes, nomeParte, mimeDoPath(parte.path));
          texto = r.texto;
          modelo = r.modelo;
        }
        if (!texto.trim()) texto = "[inaudível]";
        modeloUsado = modelo;
        const segundos = Math.round((Date.now() - inicio) / 1000);
        tempos[`parte_${parte.indice + 1}_s`] = segundos;
        await db
          .from("transcricao_partes")
          .update({
            status: "concluida",
            texto,
            modelo,
            segmentos,
            segundos,
            erro: null,
            concluido_at: new Date().toISOString(),
          })
          .eq("id", parte.id);
        console.log(
          `[transcricao-worker] job=${jobId} parte=${parte.indice + 1} ${segundos}s modelo=${modelo} chars=${texto.length}`
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        const esgotou = parte.tentativas + 1 >= MAX_TENTATIVAS_PARTE;
        await db
          .from("transcricao_partes")
          .update({ status: esgotou ? "erro" : "aguardando", erro: msg })
          .eq("id", parte.id);
        console.error(`[transcricao-worker] job=${jobId} parte=${parte.indice + 1} falhou: ${msg}`);
      }
    };

    while (true) {
      st = await estado();
      if (st.cancelado) {
        await limparArquivos(partes);
        await db
          .from("transcricao_jobs")
          .update({ status: "cancelado", etapa_msg: "Cancelado" })
          .eq("id", jobId);
        return json({ ok: true, status: "cancelado" });
      }
      if (st.pausado) {
        await db
          .from("transcricao_jobs")
          .update({ status: "pausado", etapa_msg: "Pausado" })
          .eq("id", jobId);
        return json({ ok: true, status: "pausado" });
      }

      partes = await lerPartes();
      const pendentes = partes.filter(
        (p) => p.status === "aguardando" || (p.status === "erro" && p.tentativas < MAX_TENTATIVAS_PARTE)
      );
      if (!pendentes.length) break;

      await Promise.all(pendentes.slice(0, concorrencia).map((p) => processarUma(p)));
      partes = await publicarParcial();

      if (Date.now() - t0 > LIMITE_INVOCACAO_MS) {
        encadear(jobId);
        return json({ ok: true, status: "transcrevendo", encadeado: true });
      }
    }

    partes = await publicarParcial();
    const comErro = partes.filter((p) => p.status === "erro");
    const concluidas = partes.filter((p) => p.status === "concluida");

    // Outra execução ainda está transcrevendo alguma parte: não finaliza aqui.
    if (partes.some((p) => p.status !== "concluida" && p.status !== "erro")) {
      console.log(`[transcricao-worker] job=${jobId} partes em andamento em outra execução — aguardando`);
      return json({ ok: true, status: "em_andamento" });
    }

    // Ainda estão chegando partes do navegador: aguarda a próxima chamada.
    if (st.fase !== "pronto") {
      await db
        .from("transcricao_jobs")
        .update({
          status: "transcrevendo",
          etapa_msg: concluidas.length
            ? "Transcrição parcial disponível — preparando as próximas partes"
            : "Dividindo o áudio em partes",
        })
        .eq("id", jobId);
      return json({ ok: true, status: "aguardando_partes" });
    }

    if (comErro.length) {
      await db
        .from("transcricao_jobs")
        .update({
          status: "erro",
          erro: `${comErro.length} parte(s) não foram transcritas: ${comErro
            .map((p) => `parte ${p.indice + 1}`)
            .join(", ")}. Use "Tentar novamente" para refazer somente elas.`,
          etapa_msg: null,
        })
        .eq("id", jobId);
      return json({ ok: false, status: "erro_parcial", partes_com_erro: comErro.length });
    }

    // ---- Unificação e organização ----
    let final = juntar(
      partes.map((p) =>
        p.texto && job.timestamps_modo !== "nenhum" && partes.length > 1
          ? `[${hhmmss(p.inicio_segundos || 0)}] ${p.texto}`
          : (p.texto ?? "")
      )
    );

    if (!final.trim()) {
      await limparArquivos(partes);
      await db
        .from("transcricao_jobs")
        .update({
          status: "erro",
          erro: "Não foi possível reconhecer fala neste arquivo.",
          etapa_msg: null,
        })
        .eq("id", jobId);
      return json({ error: "Áudio sem fala reconhecível" }, 422);
    }

    await db
      .from("transcricao_jobs")
      .update({
        status: "organizando",
        progresso: 88,
        etapa_msg: "Unificando a transcrição",
        transcricao: final,
      })
      .eq("id", jobId);

    const literal = final;
    let revisada: string | null = null;
    const inicioOrg = Date.now();
    try {
      const resp = await fetch(
        `${Deno.env.get("SUPABASE_URL")}/functions/v1/transcricao-pos-processar`,
        {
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
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        const limpo = typeof data?.resultado === "string" ? data.resultado.trim() : "";
        const conta = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
        // A organização nunca pode perder trechos: se o texto voltar encurtado,
        // mantemos a transcrição bruta completa.
        if (limpo && conta(limpo) >= conta(final) * 0.8) {
          revisada = limpo;
        } else if (limpo) {
          console.error(
            "[transcricao-worker] organização descartada por perda de conteúdo",
            conta(final),
            "->",
            conta(limpo)
          );
        }
      } else {
        console.error(
          "[transcricao-worker] pos-processar",
          resp.status,
          (await resp.text()).slice(0, 300)
        );
      }
    } catch (e) {
      console.error("[transcricao-worker] pos-processar falhou", e);
    }
    tempos.organizacao_s = Math.round((Date.now() - inicioOrg) / 1000);

    const { data: comSeg } = await db
      .from("transcricao_partes")
      .select("segmentos")
      .eq("job_id", jobId)
      .order("indice", { ascending: true });
    const todosSegmentos = (comSeg ?? []).flatMap((x) => (Array.isArray(x.segmentos) ? x.segmentos : []));
    const palavras = final.trim() ? final.trim().split(/\s+/).length : 0;
    const totalSegundos = Math.round(
      (Date.now() - new Date(job.created_at as string).getTime()) / 1000
    );
    const { data: hist } = await db
      .from("transcricoes_historico")
      .insert({
        user_id: job.user_id,
        job_id: jobId,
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
        transcricao_literal: literal,
        transcricao_revisada: revisada,
        arquivo_original_path: job.processador === "servidor" ? job.arquivo_path : null,
        segmentos: todosSegmentos.length ? todosSegmentos : null,
      })
      .select("id")
      .maybeSingle();

    await limparArquivos(partes);

    tempos.total_s = totalSegundos;
    await db
      .from("transcricao_jobs")
      .update({
        status: "concluido",
        progresso: 100,
        etapa_msg: "Concluído",
        transcricao: final,
        transcricao_literal: literal,
        transcricao_revisada: revisada,
        modelo: modeloUsado,
        historico_id: hist?.id ?? null,
        tempos,
        erro: null,
        concluido_at: new Date().toISOString(),
      })
      .eq("id", jobId);

    console.log(`[transcricao-worker] job=${jobId} CONCLUÍDO ${JSON.stringify(tempos)}`);
    return json({ ok: true, status: "concluido", palavras, tempos });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[transcricao-worker] erro", msg);
    if (jobId) {
      const { data } = await db
        .from("transcricao_jobs")
        .select("tentativas")
        .eq("id", jobId)
        .maybeSingle();
      await db
        .from("transcricao_jobs")
        .update({
          status: "erro",
          erro: msg,
          etapa_msg: null,
          tentativas: (data?.tentativas ?? 0) + 1,
        })
        .eq("id", jobId);
    }
    return json({ error: msg }, 500);
  }
});
