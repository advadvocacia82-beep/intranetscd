// docai-index — motor de leitura e indexação dos documentos dos clientes (Pasta Oficial do Drive).
// Ops: sincronizarPastas | enfileirar | processar | status | reprocessarArquivo | pausar | retomar
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { adminClient } from "../_shared/drive-global.ts";
import { driveToken, walkFolder, downloadFile } from "../_shared/docai/drive.ts";
import { extrairConteudo, tipoDeArquivo } from "../_shared/docai/extract.ts";
import { gerarChunks } from "../_shared/docai/chunk.ts";
import { classificar } from "../_shared/docai/classify.ts";
import { embed, vetorParaSql, GatewayBlocked, GatewayTransient } from "../_shared/docai/ai.ts";
import { sincronizarPastas, pastaDoCliente } from "../_shared/docai/clientFolder.ts";

const MAX_ARQUIVOS_POR_RODADA = 8;
const CONCORRENCIA = 2;
const ORCAMENTO_MS = 45_000;
const MAX_BYTES_ARQUIVO = 25 * 1024 * 1024;

type SB = ReturnType<typeof adminClient>;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function estado(sb: SB) {
  const { data } = await sb.from("docai_engine_state").select("*").eq("id", true).maybeSingle();
  return data as any;
}

async function pausarMotor(sb: SB, motivo: string) {
  await sb.from("docai_engine_state").update({
    status: "paused", paused_reason: motivo, paused_at: new Date().toISOString(), last_error: motivo,
  }).eq("id", true);
}

async function retomarMotor(sb: SB) {
  await sb.from("docai_engine_state").update({
    status: "idle", paused_reason: null, paused_at: null, last_error: null, embeddings_enabled: true,
  }).eq("id", true);
}

function checksumDe(f: { md5Checksum?: string; modifiedTime?: string; size?: string }) {
  return f.md5Checksum || `${f.modifiedTime ?? ""}|${f.size ?? ""}`;
}

/** Descobre os arquivos da pasta do cliente e sincroniza a tabela de arquivos (novos/alterados/excluídos). */
async function descobrir(sb: SB, clientId: number) {
  const pasta = await pastaDoCliente(clientId);
  if (!pasta) throw new Error("Cliente sem pasta correspondente na Pasta Oficial do Escritório");

  const token = await driveToken();
  const arquivos = await walkFolder(token, pasta.folderId, { maxDepth: 6, maxFiles: 1500 });

  const { data: existentes } = await sb
    .from("docai_files")
    .select("id, drive_file_id, checksum, status")
    .eq("client_id", clientId);
  const mapa = new Map((existentes ?? []).map((r: any) => [r.drive_file_id, r]));

  const vistos = new Set<string>();
  const upserts: any[] = [];
  for (const f of arquivos) {
    vistos.add(f.id);
    const chk = checksumDe(f);
    const antigo = mapa.get(f.id);
    const inalterado = antigo && antigo.checksum === chk && ["indexed", "unsupported"].includes(antigo.status);
    if (inalterado) continue;

    // Vídeo/áudio e arquivos gigantes não têm texto para ler: saem da fila na hora,
    // sem download, para não atrasar a leitura dos documentos de verdade.
    const mime = String(f.mimeType || "");
    const bytes = f.size ? Number(f.size) : null;
    const semTexto = mime.startsWith("video/") || mime.startsWith("audio/");
    const grande = !!bytes && bytes > MAX_BYTES_ARQUIVO;

    upserts.push({
      client_id: clientId,
      drive_file_id: f.id,
      client_folder_id: pasta.folderId,
      parent_folder_id: f.parentFolderId,
      file_name: f.name,
      file_path: f.path,
      mime_type: f.mimeType,
      file_type: tipoDeArquivo(f.name, f.mimeType),
      size_bytes: bytes,
      web_view_link: f.webViewLink ?? null,
      drive_modified_time: f.modifiedTime ?? null,
      checksum: chk,
      status: semTexto || grande ? "unsupported" : "pending",
      error: semTexto ? "Arquivo de mídia (sem texto)" : grande ? "Arquivo maior que 25 MB" : null,
      updated_at: new Date().toISOString(),
    });
  }

  for (let i = 0; i < upserts.length; i += 200) {
    const { error } = await sb.from("docai_files").upsert(upserts.slice(i, i + 200), { onConflict: "drive_file_id" });
    if (error) throw new Error(error.message);
  }

  // removidos do Drive → apaga índice (chunks caem em cascata)
  const removidos = (existentes ?? []).filter((r: any) => !vistos.has(r.drive_file_id)).map((r: any) => r.id);
  for (let i = 0; i < removidos.length; i += 100) {
    await sb.from("docai_files").delete().in("id", removidos.slice(i, i + 100));
  }

  await sb.from("docai_client_folders").update({
    last_walk_at: new Date().toISOString(),
    files_total: arquivos.length,
  }).eq("client_id", clientId);

  return { total: arquivos.length, novosOuAlterados: upserts.length, removidos: removidos.length };
}

interface EstadoIA { bloqueada: boolean; motivo: string | null }

/** Lê o conteúdo real de um arquivo, classifica, divide em trechos e grava o índice. */
async function indexarArquivo(sb: SB, registro: any, opts: { embeddings: boolean; ia: EstadoIA }) {
  const { ia } = opts;
  await sb.from("docai_files").update({ status: "processing", error: null }).eq("id", registro.id);

  if (registro.size_bytes && registro.size_bytes > MAX_BYTES_ARQUIVO) {
    await sb.from("docai_files").update({
      status: "unsupported", error: "Arquivo maior que 25 MB", chunks_count: 0, indexed_at: new Date().toISOString(),
    }).eq("id", registro.id);
    return { status: "unsupported", chunks: 0 };
  }

  const token = await driveToken();
  const baixado = await downloadFile(token, {
    id: registro.drive_file_id, name: registro.file_name, mimeType: registro.mime_type,
  });
  if (!baixado) throw new Error("Não foi possível baixar o arquivo");

  // Extração: pode exigir IA (OCR de PDF escaneado/imagem).
  const extraido = await extrairConteudo(baixado.bytes, registro.file_name, baixado.mimeType);

  if (!extraido.suportado || !extraido.trechos.length) {
    await sb.from("docai_files").update({
      status: "unsupported",
      error: extraido.motivo ?? "Nenhum texto extraído",
      file_type: extraido.fileType,
      chars: extraido.chars, chunks_count: 0, ocr_used: extraido.ocrUsed,
      indexed_at: new Date().toISOString(),
    }).eq("id", registro.id);
    await sb.from("docai_chunks").delete().eq("file_id", registro.id);
    return { status: "unsupported", chunks: 0 };
  }

  const textoTodo = extraido.trechos.map((t) => t.text).join("\n\n");

  // Classificação: enriquecimento opcional — nunca impede a indexação do texto.
  let cls = { document_type: "outro", doc_date: null as string | null, resumo: "", partes: [] as string[], numero_processo: null as string | null };
  let classificacaoPendente = true;
  if (!ia.bloqueada) {
    try {
      cls = await classificar(registro.file_name, registro.file_path ?? "", textoTodo);
      classificacaoPendente = false;
    } catch (e) {
      if (e instanceof GatewayBlocked) {
        ia.bloqueada = true; ia.motivo = `IA bloqueada (${e.status}): ${e.message}`;
      } else if (e instanceof GatewayTransient) {
        ia.bloqueada = true; ia.motivo = `Limite de uso da IA (${e.status})`;
      } else throw e;
    }
  }

  const chunks = gerarChunks(extraido.trechos);

  // Embeddings: opcionais — sem eles a busca textual continua funcionando.
  let vetores: number[][] | null = null;
  if (opts.embeddings && !ia.bloqueada && chunks.length) {
    try {
      vetores = [];
      for (let i = 0; i < chunks.length; i += 16) {
        const lote = chunks.slice(i, i + 16).map((c) => c.content.slice(0, 8000));
        const res = await embed(lote);
        if (!res) { vetores = null; break; }
        vetores.push(...res);
      }
    } catch (e) {
      vetores = null;
      if (e instanceof GatewayBlocked) { ia.bloqueada = true; ia.motivo = `IA bloqueada (${e.status}): ${e.message}`; }
      else if (e instanceof GatewayTransient) { ia.bloqueada = true; ia.motivo = `Limite de uso da IA (${e.status})`; }
      else throw e;
    }
  }

  const rows = chunks.map((c, i) => ({
    client_id: registro.client_id,
    drive_file_id: registro.drive_file_id,
    file_name: registro.file_name,
    file_path: registro.file_path,
    file_type: extraido.fileType,
    document_type: cls.document_type,
    web_view_link: registro.web_view_link,
    page_number: c.page,
    sheet_name: c.sheet,
    chunk_index: c.index,
    content: c.content,
    embedding: vetores && vetores[i] ? vetorParaSql(vetores[i]) : "",
  }));

  const { data: gravados, error: errIns } = await sb.rpc("docai_inserir_chunks", {
    p_file_id: registro.id,
    p_rows: rows,
  });
  if (errIns) throw new Error(`Falha ao gravar trechos: ${errIns.message}`);

  await sb.from("docai_files").update({
    status: "indexed",
    error: null,
    file_type: extraido.fileType,
    pages: extraido.pages,
    chars: extraido.chars,
    ocr_used: extraido.ocrUsed,
    chunks_count: Number(gravados ?? rows.length),
    document_type: cls.document_type,
    doc_date: cls.doc_date,
    metadata: {
      ...(registro.metadata ?? {}),
      resumo: cls.resumo, partes: cls.partes, numero_processo: cls.numero_processo,
      embeddings: !!vetores,
      classificacao_pendente: classificacaoPendente,
      enriquecer: classificacaoPendente || !vetores,
    },
    indexed_at: new Date().toISOString(),
  }).eq("id", registro.id);

  return { status: "indexed", chunks: Number(gravados ?? rows.length) };
}

/**
 * Rodada de trabalho: trava única, orçamento de arquivos/tempo e leitura em paralelo.
 * A IA (classificação/embeddings/OCR) é opcional: se o gateway bloquear, o motor entra em
 * MODO DEGRADADO e continua lendo texto normalmente — nunca para a leitura inteira.
 */
async function processar(sb: SB, opts: { clientId?: number; orcamentoMs?: number } = {}) {
  const st = await estado(sb);
  const limite = MAX_ARQUIVOS_POR_RODADA;
  const orcamento = opts.orcamentoMs ?? ORCAMENTO_MS;

  const { data: travou } = await sb.rpc("docai_lock", { p_minutos: 1 });
  if (!travou) return { ok: true, pulado: "outra execução em andamento" };

  const inicio = Date.now();
  let processados = 0, erros = 0, indexados = 0;

  try {
    // cliente da vez
    let clientId = opts.clientId ?? null;
    if (!clientId) {
      const { data: fila } = await sb
        .from("docai_queue")
        .select("client_id")
        .in("status", ["pending", "running"])
        .order("priority", { ascending: true })
        .order("created_at", { ascending: true })
        .limit(1);
      clientId = fila?.[0]?.client_id ?? null;
    }
    if (!clientId) {
      await sb.from("docai_engine_state").update({ status: "idle", paused_reason: null }).eq("id", true);
      return { ok: true, fila: 0, mensagem: "Nada na fila" };
    }

    await sb.from("docai_queue").update({ status: "running" }).eq("client_id", clientId);
    await sb.from("docai_engine_state").update({ status: "running" }).eq("id", true);

    // descoberta só quando ainda não há arquivos pendentes conhecidos
    const { count: pendentesAntes } = await sb
      .from("docai_files")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId)
      .in("status", ["pending", "error"]);
    if (!pendentesAntes) {
      await descobrir(sb, clientId);

      // Retenta arquivos que ficaram de fora só por falta de IA (OCR), no máximo a cada 20 min.
      const { data: marca } = await sb
        .from("docai_internal_config").select("value").eq("key", `retry_ia_${clientId}`).maybeSingle();
      const ultimo = marca?.value ? Date.parse(marca.value) : 0;
      if (Date.now() - ultimo > 20 * 60 * 1000) {
        await sb.from("docai_internal_config").upsert(
          { key: `retry_ia_${clientId}`, value: new Date().toISOString(), updated_at: new Date().toISOString() },
          { onConflict: "key" },
        );
        await sb.from("docai_files")
          .update({ status: "pending", metadata: {}, error: null })
          .eq("client_id", clientId)
          .eq("status", "unsupported")
          .ilike("error", "Aguardando IA%");
      }
    }


    const { data: lote } = await sb
      .from("docai_files")
      .select("*")
      .eq("client_id", clientId)
      .in("status", ["pending", "error"])
      .order("size_bytes", { ascending: true })
      .limit(limite * 2);

    const alvos = (lote ?? [])
      .filter((a: any) => Number(a.metadata?.tentativas ?? 0) < 3)
      .slice(0, limite);

    const ia: EstadoIA = { bloqueada: false, motivo: null };
    let semOcr = 0;
    let indice = 0;

    // Leitura em paralelo (workers) — o gargalo é rede/Drive, não CPU.
    const worker = async () => {
      for (;;) {
        if (Date.now() - inicio > orcamento) return;
        const arq = alvos[indice++];
        if (!arq) return;
        try {
          const r = await indexarArquivo(sb, arq, { embeddings: st?.embeddings_enabled !== false, ia });
          processados++;
          if (r.status === "indexed") indexados++;
        } catch (e) {
          if (e instanceof GatewayBlocked || e instanceof GatewayTransient) {
            // Só a leitura por OCR depende da IA: devolve o arquivo à fila sem gastar tentativa
            // e segue indexando o que não precisa de IA.
            ia.bloqueada = true;
            ia.motivo = e instanceof GatewayBlocked
              ? `IA indisponível (${e.status}): ${e.message}`
              : `Limite de uso da IA (${e.status}) — nova tentativa depois`;
            semOcr++;
            const tentIA = Number(arq.metadata?.tentativas_ia ?? 0) + 1;
            await sb.from("docai_files").update({
              // Após 2 tentativas sem IA, sai da fila para não travar a leitura dos demais.
              status: tentIA >= 2 ? "unsupported" : "pending",
              error: `Aguardando IA para leitura por OCR — ${ia.motivo}`,
              metadata: { ...(arq.metadata ?? {}), tentativas_ia: tentIA },
            }).eq("id", arq.id);
            continue;
          }
          erros++;
          const tentativas = Number(arq.metadata?.tentativas ?? 0) + 1;
          await sb.from("docai_files").update({
            status: tentativas >= 3 ? "error" : "pending",
            error: String((e as Error).message).slice(0, 500),
            metadata: { ...(arq.metadata ?? {}), tentativas },
          }).eq("id", arq.id);
          console.error("[docai-index] erro no arquivo", arq.file_name, (e as Error).message);
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCORRENCIA, alvos.length || 1) }, worker));

    // conclui o cliente quando não sobrou pendência
    const { count: restantes } = await sb
      .from("docai_files")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId)
      .in("status", ["pending", "processing"]);
    const { count: indexadosTotal } = await sb
      .from("docai_files").select("id", { count: "exact", head: true })
      .eq("client_id", clientId).eq("status", "indexed");
    const { count: errosTotal } = await sb
      .from("docai_files").select("id", { count: "exact", head: true })
      .eq("client_id", clientId).eq("status", "error");

    await sb.from("docai_client_folders").update({
      files_indexed: indexadosTotal ?? 0, files_error: errosTotal ?? 0,
    }).eq("client_id", clientId);

    if (!restantes) {
      await sb.from("docai_queue").update({
        status: "done", finished_at: new Date().toISOString(), files_done: indexadosTotal ?? 0, last_error: null,
      }).eq("client_id", clientId);
    } else {
      const { data: filaAtual } = await sb.from("docai_queue").select("priority").eq("client_id", clientId).maybeSingle();
      await sb.from("docai_queue").update({
        status: "pending",
        last_error: ia.motivo,
        priority: ia.bloqueada && processados === 0
          ? Math.min(900, Number(filaAtual?.priority ?? 100) + 50)
          : Number(filaAtual?.priority ?? 100),
      }).eq("client_id", clientId);
    }

    // Modo degradado: desliga embeddings, mas o motor segue rodando (nunca "paused" por crédito).
    await sb.from("docai_engine_state").update({
      status: "idle",
      paused_reason: null,
      paused_at: null,
      last_error: ia.motivo,
      embeddings_enabled: ia.bloqueada ? false : st?.embeddings_enabled !== false,
      files_processed_total: (Number(st?.files_processed_total ?? 0) + processados),
    }).eq("id", true);

    return {
      ok: true, clientId, processados, indexados, erros,
      aguardandoIA: semOcr, restantes: restantes ?? 0,
      degradado: ia.bloqueada ? ia.motivo : null,
    };
  } finally {
    await sb.rpc("docai_unlock");
  }
}

/** Lê a pasta de UM cliente: uma rodada por invocação (o runtime limita CPU por requisição). */
async function lerCliente(sb: SB, clientId: number, orcamentoMs = 45_000) {
  const r: any = await processar(sb, { clientId, orcamentoMs: Math.min(orcamentoMs, ORCAMENTO_MS) });
  return { ok: true, ...r };
}

/** Publica o token de cron numa tabela interna (só service_role lê) para o agendador autenticar. */
async function publicarTokenCron(sb: SB) {
  const token = Deno.env.get("DOCAI_CRON_SECRET");
  if (!token) return;
  try {
    await sb.from("docai_internal_config").upsert(
      { key: "cron_token", value: token, updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
  } catch { /* não bloqueia a execução */ }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const cronToken = Deno.env.get("DOCAI_CRON_SECRET");
  const cronHeader = req.headers.get("x-docai-cron");
  const viaCron = !!cronToken && cronHeader === cronToken;

  let ctx;
  if (viaCron) {
    ctx = { userId: "service-role", email: null, isAdmin: true, approved: true, isServiceRole: true };
  } else {
    try { ctx = await requireApprovedUser(req); }
    catch (resp) { if (resp instanceof Response) return resp; throw resp; }
  }

  const sb = adminClient();
  await publicarTokenCron(sb);


  try {
    const { op, params = {} } = await req.json().catch(() => ({ op: "processar", params: {} }));
    console.log("[docai-index] op:", op, "user:", ctx.userId);

    switch (op) {
      case "sincronizarPastas": {
        if (!ctx.isAdmin && !ctx.isServiceRole) return json({ error: "Apenas administradores" }, 403);
        return json(await sincronizarPastas({ profundidade: params.profundidade ?? 2 }));
      }

      case "enfileirar": {
        const ids: number[] = params.clientIds ?? (params.clientId ? [Number(params.clientId)] : []);
        if (!ids.length) return json({ error: "clientId é obrigatório" }, 400);
        const linhas = [];
        for (const id of ids.slice(0, 500)) {
          const { data: c } = await sb.from("advbox_clients").select("name").eq("advbox_id", id).maybeSingle();
          linhas.push({
            client_id: id,
            client_name: c?.name ?? null,
            status: "pending",
            priority: params.prioridade ?? 50,
            attempts: 0,
            last_error: null,
            finished_at: null,
            requested_by: ctx.isServiceRole ? null : ctx.userId,
            updated_at: new Date().toISOString(),
          });
        }
        const { error } = await sb.from("docai_queue").upsert(linhas, { onConflict: "client_id" });
        if (error) throw new Error(error.message);

        // Varre a pasta do Drive antes de processar (vincula a pasta se preciso e
        // detecta arquivos novos, alterados e removidos).
        const descobertas: any[] = [];
        for (const id of ids.slice(0, 20)) {
          try {
            descobertas.push({ clientId: id, ...(await descobrir(sb, id)) });
          } catch (e) {
            descobertas.push({ clientId: id, erro: (e as Error).message });
          }
        }
        // primeira rodada imediata para o cliente pedido
        const rodada = ids.length === 1 ? await processar(sb, { clientId: ids[0] }) : null;
        return json({
          enfileirados: linhas.length,
          arquivos: descobertas.reduce((s, d) => s + Number(d.total ?? 0), 0),
          novosOuAlterados: descobertas.reduce((s, d) => s + Number(d.novosOuAlterados ?? 0), 0),
          descobertas,
          rodada,
        });
      }

      case "descobrirTodos": {
        // Varre as pastas vinculadas, sincroniza a lista de arquivos e enfileira quem tem pendência.
        const inicio = Date.now();
        const { data: pastas } = await sb
          .from("docai_client_folders")
          .select("client_id, client_name")
          .order("last_walk_at", { ascending: true, nullsFirst: true })
          .limit(Number(params.limite ?? 60));
        const relatorio: any[] = [];
        for (const p of pastas ?? []) {
          if (Date.now() - inicio > 120_000) break;
          try {
            const r = await descobrir(sb, p.client_id);
            relatorio.push({ client_id: p.client_id, cliente: p.client_name, ...r });
            if (r.novosOuAlterados > 0) {
              await sb.from("docai_queue").upsert({
                client_id: p.client_id, client_name: p.client_name, status: "pending",
                priority: params.prioridade ?? 100, last_error: null, finished_at: null,
                updated_at: new Date().toISOString(),
              }, { onConflict: "client_id" });
            }
          } catch (e) {
            relatorio.push({ client_id: p.client_id, cliente: p.client_name, erro: (e as Error).message });
          }
        }
        return json({
          clientes: relatorio.length,
          comArquivos: relatorio.filter((r) => (r.total ?? 0) > 0).length,
          enfileirados: relatorio.filter((r) => (r.novosOuAlterados ?? 0) > 0).length,
          detalhe: relatorio,
        });
      }

      case "processar":
        return json(await processar(sb, params.clientId ? { clientId: Number(params.clientId) } : {}));

      case "lerCliente": {
        const clientId = Number(params.clientId || 0);
        if (!clientId) return json({ error: "clientId é obrigatório" }, 400);
        return json(await lerCliente(sb, clientId, Number(params.orcamentoMs ?? 90_000)));
      }



      case "reprocessarArquivo": {
        const driveFileId = String(params.driveFileId || "");
        if (!driveFileId) return json({ error: "driveFileId é obrigatório" }, 400);
        const { data: arq } = await sb.from("docai_files").select("*").eq("drive_file_id", driveFileId).maybeSingle();
        if (!arq) return json({ error: "Arquivo não indexado" }, 404);
        const st = await estado(sb);
        const r = await indexarArquivo(sb, arq, {
          embeddings: st?.embeddings_enabled !== false,
          ia: { bloqueada: false, motivo: null },
        });
        return json(r);
      }

      case "status": {
        const clientId = params.clientId ? Number(params.clientId) : null;
        const st = await estado(sb);
        if (!clientId) {
          const { count: fila } = await sb.from("docai_queue").select("client_id", { count: "exact", head: true }).in("status", ["pending", "running"]);
          return json({ motor: st, filaPendente: fila ?? 0 });
        }
        const { data: pasta } = await sb.from("docai_client_folders").select("*").eq("client_id", clientId).maybeSingle();
        const { data: fila } = await sb.from("docai_queue").select("*").eq("client_id", clientId).maybeSingle();
        const { data: arquivos } = await sb
          .from("docai_files")
          .select("drive_file_id,file_name,file_path,file_type,status,error,pages,chars,chunks_count,ocr_used,document_type,doc_date,web_view_link,indexed_at,size_bytes")
          .eq("client_id", clientId)
          .order("file_name");
        const resumo = { total: 0, indexados: 0, pendentes: 0, erros: 0, naoSuportados: 0, trechos: 0 };
        for (const a of arquivos ?? []) {
          resumo.total++;
          resumo.trechos += a.chunks_count ?? 0;
          if (a.status === "indexed") resumo.indexados++;
          else if (a.status === "error") resumo.erros++;
          else if (a.status === "unsupported") resumo.naoSuportados++;
          else resumo.pendentes++;
        }
        return json({ motor: st, pasta, fila, resumo, arquivos: arquivos ?? [] });
      }

      case "pausar": {
        if (!ctx.isAdmin && !ctx.isServiceRole) return json({ error: "Apenas administradores" }, 403);
        await pausarMotor(sb, "Pausado manualmente pelo administrador");
        return json({ ok: true });
      }

      case "retomar": {
        if (!ctx.isAdmin && !ctx.isServiceRole) return json({ error: "Apenas administradores" }, 403);
        await retomarMotor(sb);
        return json({ ok: true });
      }

      default:
        return json({ error: `Operação desconhecida: ${op}` }, 400);
    }
  } catch (e) {
    console.error("[docai-index] erro:", e);
    return json({ error: (e as Error).message }, 500);
  }
});
