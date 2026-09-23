// Servidor de mídia do "Transcrever Vídeos".
// Roda fora da intranet (Railway, Render, Fly.io...) com FFmpeg instalado.
// Busca na fila os vídeos enviados, detecta áudio/duração, extrai o áudio em
// MP3 mono 16 kHz e corta em partes de ~10 min com sobreposição, enviando cada
// parte ao armazenamento privado assim que fica pronta. Não guarda chaves do
// banco: fala apenas com a função `transcricao-media` usando um segredo próprio.
//
// Variáveis: INTRANET_FUNCTIONS_URL, TRANSCRICAO_WORKER_SECRET
// Opcionais: CORTES_PARALELOS (padrão 3), SEGMENTO_SEGUNDOS (600), OVERLAP_SEGUNDOS (3)
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir, hostname } from "node:os";
import { join } from "node:path";
import http from "node:http";

const VERSAO = "1.0.0";
const API = `${(process.env.INTRANET_FUNCTIONS_URL || "").replace(/\/$/, "")}/transcricao-media`;
const SEGREDO = process.env.TRANSCRICAO_WORKER_SECRET || "";
const PARALELOS = Math.max(1, Math.min(6, Number(process.env.CORTES_PARALELOS) || 3));
const SEGMENTO = Math.max(120, Number(process.env.SEGMENTO_SEGUNDOS) || 600);
const OVERLAP = Math.max(0, Math.min(5, Number(process.env.OVERLAP_SEGUNDOS) || 3));
const LIMITE_PARTE = 20 * 1024 * 1024;
const WORKER_ID = `${hostname()}-${process.pid}`;

if (!process.env.INTRANET_FUNCTIONS_URL || !SEGREDO) {
  console.error("Defina INTRANET_FUNCTIONS_URL e TRANSCRICAO_WORKER_SECRET.");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let jobAtual = null;

async function api(acao, dados = {}) {
  for (let t = 0; t < 4; t++) {
    try {
      const r = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-worker-secret": SEGREDO },
        body: JSON.stringify({ acao, worker_id: WORKER_ID, ...dados }),
      });
      const corpo = await r.json().catch(() => ({}));
      if (r.status >= 500 && t < 3) {
        await sleep(2000 * (t + 1));
        continue;
      }
      if (!r.ok) throw Object.assign(new Error(corpo.error || `HTTP ${r.status}`), { status: r.status });
      return corpo;
    } catch (e) {
      if (e.status || t === 3) throw e;
      await sleep(2000 * (t + 1));
    }
  }
}

function rodar(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err = (err + d).slice(-4000)));
    p.on("error", reject);
    p.on("close", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${cmd} saiu com código ${code}: ${err.slice(-600)}`))
    );
  });
}

async function sondar(url) {
  const out = await rodar("ffprobe", [
    "-v", "error", "-print_format", "json", "-show_format", "-show_streams", url,
  ]);
  const d = JSON.parse(out);
  const audio = (d.streams || []).find((s) => s.codec_type === "audio");
  const duracao =
    Number(d.format?.duration) ||
    Math.max(0, ...(d.streams || []).map((s) => Number(s.duration) || 0));
  return {
    temAudio: Boolean(audio),
    duracao,
    formato: [d.format?.format_name, audio?.codec_name].filter(Boolean).join(" / "),
  };
}

function planejar(duracao) {
  const total = Math.max(1, Math.ceil(duracao / SEGMENTO));
  return Array.from({ length: total }, (_, i) => {
    const inicioBruto = i * SEGMENTO;
    const inicio = i === 0 ? 0 : Math.max(0, inicioBruto - OVERLAP);
    const fim = Math.min(duracao, inicioBruto + SEGMENTO);
    return { indice: i, inicio, fim, overlap: i === 0 ? 0 : OVERLAP };
  });
}

async function cortarParte(url, p, dir) {
  const saida = join(dir, `parte-${p.indice}.mp3`);
  // -ss antes de -i: busca direta no vídeo remoto (lê só o trecho necessário).
  await rodar("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y",
    "-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "10",
    "-ss", String(p.inicio), "-t", String(Math.max(1, p.fim - p.inicio)),
    "-i", url,
    "-vn", "-map", "0:a:0", "-ac", "1", "-ar", "16000",
    "-af", "highpass=f=80,lowpass=f=7600",
    "-c:a", "libmp3lame", "-b:a", "32k",
    saida,
  ]);
  const info = await stat(saida);
  if (info.size < 1024) throw new Error(`Parte ${p.indice + 1} saiu vazia`);
  if (info.size > LIMITE_PARTE) throw new Error(`Parte ${p.indice + 1} passou de 20 MB`);
  return saida;
}

async function enviarParte(jobId, p, arquivo, prontas) {
  const { path, url } = await api("url_envio", { job_id: jobId, indice: p.indice });
  const corpo = await readFile(arquivo);
  for (let t = 0; t < 3; t++) {
    const r = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "audio/mpeg", "x-upsert": "true" },
      body: corpo,
    });
    if (r.ok) break;
    if (t === 2) throw new Error(`Envio da parte ${p.indice + 1} falhou: HTTP ${r.status} ${await r.text()}`);
    await sleep(3000 * (t + 1));
  }
  await api("registrar_parte", {
    job_id: jobId,
    indice: p.indice,
    path,
    inicio: p.inicio,
    fim: p.fim,
    overlap: p.overlap,
    prontas,
  });
}

async function processar({ job, url, pular }) {
  jobAtual = job.id;
  const dir = await mkdtemp(join(tmpdir(), "transcricao-"));
  let cancelado = false;
  const renovar = setInterval(async () => {
    try {
      const r = await api("renovar", { job_id: job.id });
      if (r.cancelado || r.pausado) cancelado = true;
    } catch (e) {
      console.error("renovar", e.message);
    }
  }, 60_000);
  try {
    console.log(`[job ${job.id}] sondando ${job.arquivo_nome}`);
    const s = await sondar(url);
    const planos = planejar(s.duracao || Number(job.duracao_segundos) || SEGMENTO);
    await api("info", {
      job_id: job.id,
      tem_audio: s.temAudio,
      duracao: s.duracao,
      formato: s.formato,
      segmento_segundos: SEGMENTO,
      total_partes: planos.length,
    });
    if (!s.temAudio) return console.log(`[job ${job.id}] sem faixa de áudio`);

    const pularSet = new Set(pular || []);
    const fila = planos.filter((p) => !pularSet.has(p.indice)); // começa pelas primeiras
    let prontas = planos.length - fila.length;
    console.log(`[job ${job.id}] ${planos.length} partes, ${fila.length} a cortar`);

    const trabalhar = async () => {
      while (fila.length && !cancelado) {
        const p = fila.shift();
        const arq = await cortarParte(url, p, dir);
        await enviarParte(job.id, p, arq, ++prontas);
        await rm(arq, { force: true });
        console.log(`[job ${job.id}] parte ${p.indice + 1}/${planos.length} enviada`);
      }
    };
    await Promise.all(Array.from({ length: PARALELOS }, trabalhar));
    if (!cancelado) await api("concluir_corte", { job_id: job.id, total: planos.length });
  } catch (e) {
    console.error(`[job ${job.id}] falhou:`, e.message);
    const definitivo = /Invalid data found|moov atom not found|no such file|does not contain any stream/i.test(e.message);
    await api("falha", {
      job_id: job.id,
      erro: definitivo
        ? `Arquivo de vídeo inválido ou corrompido (${e.message.slice(0, 300)})`
        : `Falha ao preparar o vídeo: ${e.message.slice(0, 500)}`,
      definitivo,
    }).catch(() => undefined);
  } finally {
    clearInterval(renovar);
    await rm(dir, { recursive: true, force: true });
    jobAtual = null;
  }
}

async function laco() {
  let ultimaVarredura = 0;
  for (;;) {
    try {
      await api("heartbeat", { versao: VERSAO, job_atual: jobAtual, info: { paralelos: PARALELOS } });
      if (Date.now() - ultimaVarredura > 60_000) {
        ultimaVarredura = Date.now();
        await api("varrer");
      }
      const r = await api("reivindicar");
      if (r.job) {
        await processar(r);
        continue;
      }
    } catch (e) {
      console.error("laço:", e.message);
    }
    await sleep(8000);
  }
}

// Porta de saúde para a hospedagem saber que o serviço está vivo.
http
  .createServer((_q, s) => {
    s.writeHead(200, { "Content-Type": "application/json" });
    s.end(JSON.stringify({ ok: true, versao: VERSAO, job: jobAtual }));
  })
  .listen(Number(process.env.PORT) || 8080);

console.log(`Servidor de mídia ${VERSAO} (${WORKER_ID}) — ${PARALELOS} cortes paralelos, partes de ${SEGMENTO}s`);
laco();
