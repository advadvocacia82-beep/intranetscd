// Importa/sincroniza reuniões do Tactiq para `tactiq_meetings` (upsert por tactiq_id, sem duplicar).
// Chamadas: usuário aprovado (botão) ou rotina horária ({ cron: true }), que só dispara a sincronização.
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";
import { adminClient, TactiqMcp, obterAcesso, conteudo, acharLista, acharCursor } from "../_shared/tactiq.ts";

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// O Tactiq libera no máximo 10 transcrições completas por hora.
const DETALHES_POR_RODADA = 10;
const MAX_PAGINAS = 60;

function props(t: any): Record<string, any> { return t?.inputSchema?.properties ?? {}; }

function escolherFerramentas(tools: any[]) {
  const nome = (t: any) => `${t.name} ${t.description ?? ""}`.toLowerCase();
  const listar =
    tools.find((t) => /list.*meeting|meetings.*list|list_meetings|get_meetings/.test(t.name.toLowerCase())) ||
    tools.find((t) => /(list|search)/.test(t.name.toLowerCase()) && /meeting/.test(nome(t))) ||
    tools.find((t) => /search/.test(t.name.toLowerCase()));
  const detalhe =
    tools.find((t) => /transcript/.test(t.name.toLowerCase())) ||
    tools.find((t) => /(get|detail|read|fetch).*meeting|meeting.*(detail|get)/.test(t.name.toLowerCase())) ||
    tools.find((t) => /transcri/.test(nome(t)) && t !== listar);
  return { listar, detalhe };
}

function argId(t: any): string {
  const p = props(t);
  const req: string[] = t?.inputSchema?.required ?? [];
  return req.find((k) => /id/i.test(k)) || Object.keys(p).find((k) => /id/i.test(k)) || req[0] || "meetingId";
}

function str(v: any): string | null { return typeof v === "string" && v.trim() ? v.trim() : null; }

function normalizarReuniao(m: any) {
  const id = str(m.id) || str(m.meetingId) || str(m.meeting_id) || str(m.uuid) || (typeof m.id === "number" ? String(m.id) : null);
  const data = str(m.startTime) || str(m.start_time) || str(m.startedAt) || str(m.date) || str(m.createdAt) || str(m.created_at);
  const partsRaw = m.participants ?? m.attendees ?? m.speakers ?? [];
  const participantes = Array.isArray(partsRaw)
    ? [...new Set(partsRaw.map((p: any) => (typeof p === "string" ? p : p?.name || p?.displayName || p?.email)).filter(Boolean))]
    : [];
  const dur = Number(m.duration ?? m.durationSeconds ?? m.duration_seconds ?? 0) || null;
  return {
    tactiq_id: id,
    titulo: str(m.title) || str(m.name) || str(m.meetingTitle) || "Reunião",
    data_reuniao: data && !isNaN(Date.parse(data)) ? new Date(data).toISOString() : null,
    participantes,
    duracao_segundos: dur && dur > 100000 ? Math.round(dur / 1000) : dur,
    link: str(m.url) || str(m.link) || str(m.meetingUrl) || null,
  };
}

function textoTranscricao(obj: any): string {
  if (!obj) return "";
  if (typeof obj === "string") return obj;
  const t = obj.transcript ?? obj.transcription ?? obj.captions ?? obj.meeting?.transcript;
  if (typeof t === "string") return t;
  if (Array.isArray(t)) {
    return t.map((l: any) => {
      if (typeof l === "string") return l;
      const quem = l.speaker || l.speakerName || l.name || "";
      const txt = l.text || l.content || l.caption || "";
      return quem ? `${quem}: ${txt}` : txt;
    }).filter(Boolean).join("\n");
  }
  if (typeof obj.texto === "string") return obj.texto;
  return "";
}

function resumoDe(obj: any): string | null {
  const s = obj?.summary ?? obj?.overview ?? obj?.meeting?.summary;
  if (typeof s === "string") return s;
  if (s && typeof s === "object") return JSON.stringify(s);
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const body = await req.json().catch(() => ({}));
  const db = adminClient();
  let userId: string | null = null;
  const modo = body.cron === true ? "automatico" : "manual";

  if (modo === "manual") {
    try { userId = (await requireApprovedUser(req)).userId; } catch (r) { if (r instanceof Response) return r; throw r; }
  }

  const { data: con } = await db.from("tactiq_connection").select("access_token").eq("id", "global").maybeSingle();
  if (!con?.access_token) return json({ ok: false, error: "Tactiq não conectado" }, modo === "automatico" ? 200 : 400);

  // Trava: uma sincronização por vez
  const { data: emAndamento } = await db.from("tactiq_sync_runs").select("id")
    .eq("status", "executando").gte("started_at", new Date(Date.now() - 10 * 60_000).toISOString()).limit(1);
  if (emAndamento?.length) return json({ ok: false, error: "Já existe uma sincronização em andamento. Aguarde alguns minutos." }, 409);

  const { data: run } = await db.from("tactiq_sync_runs").insert({ iniciado_por: userId, modo }).select("id").single();
  const fim = async (patch: Record<string, unknown>) =>
    db.from("tactiq_sync_runs").update({ ...patch, finished_at: new Date().toISOString() }).eq("id", run!.id);

  let encontradas = 0, novas = 0, atualizadas = 0, erros = 0;
  try {
    const mcp = new TactiqMcp(await obterAcesso(db));
    await mcp.iniciar();
    const tools = await mcp.ferramentas();
    const nomes = new Set(tools.map((t: any) => t.name));
    if (!nomes.has("search_meetings") || !nomes.has("get_transcript")) {
      throw new Error("O Tactiq mudou as ferramentas disponíveis; avise o suporte da Intranet.");
    }
    const JOB = { job_want: "sincronizar reuniões com a intranet do escritório" };

    const { data: existentes } = await db.from("tactiq_meetings").select("tactiq_id");
    const jaTem = new Set((existentes ?? []).map((e: any) => e.tactiq_id));

    const gravar = async (lista: any[]) => {
      const linhas = lista.map(normalizarReuniao).filter((m) => m.tactiq_id);
      for (const m of linhas) { encontradas++; if (jaTem.has(m.tactiq_id)) atualizadas++; else { novas++; jaTem.add(m.tactiq_id!); } }
      if (!linhas.length) return;
      const { error } = await db.from("tactiq_meetings").upsert(
        linhas.map((m, i) => ({ ...m, raw: lista[i] ?? null, updated_at: new Date().toISOString() })),
        { onConflict: "tactiq_id" },
      );
      if (error) { erros += linhas.length; console.error("[tactiq-sync] upsert", error.message); }
    };

    // 1) Histórico completo: busca por janelas de datas (máx. 50 por chamada); divide a janela se lotar.
    const buscar = async (de: Date, ate: Date, prof = 0): Promise<void> => {
      const res = conteudo(await mcp.chamar("search_meetings", {
        ...JOB, dateFrom: de.toISOString().replace(/\.\d+Z$/, "Z"), dateTo: ate.toISOString().replace(/\.\d+Z$/, "Z"), limit: 50,
      }));
      const lista = acharLista(res);
      if (lista.length >= 50 && prof < 8 && ate.getTime() - de.getTime() > 3600_000) {
        const meio = new Date((de.getTime() + ate.getTime()) / 2);
        await buscar(de, meio, prof + 1);
        await buscar(new Date(meio.getTime() + 1000), ate, prof + 1);
        return;
      }
      await gravar(lista);
    };
    const historicoCompleto = body.completo === true || jaTem.size === 0 || modo === "manual";
    const agora = new Date();
    const inicio = historicoCompleto ? new Date("2019-01-01T00:00:00Z") : new Date(agora.getTime() - 3 * 86400_000);
    for (let d = new Date(inicio); d < agora; ) {
      const prox = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 3, 1));
      await buscar(d, prox > agora ? agora : new Date(prox.getTime() - 1000));
      d = prox;
    }

    // 2) Transcrições que faltam (paginadas), em lotes
    let semPlano = false;
    let limiteHora = false;
    const { data: faltando, count } = await db.from("tactiq_meetings")
      .select("id, tactiq_id", { count: "exact" }).eq("tem_transcricao", false)
      .order("data_reuniao", { ascending: false }).limit(DETALHES_POR_RODADA);
    const restantes = Math.max(0, (count ?? 0) - (faltando?.length ?? 0));
    for (const f of faltando ?? []) {
      try {
        const linhas: string[] = [];
        const falantes = new Set<string>();
        for (let page = 1; page <= 40; page++) {
          const res = conteudo(await mcp.chamar("get_transcript", { ...JOB, meetingId: f.tactiq_id, page }));
          for (const e of res?.entries ?? []) {
            const t = String(e.text ?? "").trim();
            if (!t) continue;
            const seg = Number(e.startSeconds ?? 0);
            const hh = `${String(Math.floor(seg / 3600)).padStart(2, "0")}:${String(Math.floor(seg / 60) % 60).padStart(2, "0")}:${String(seg % 60).padStart(2, "0")}`;
            if (e.speaker) falantes.add(String(e.speaker));
            linhas.push(`[${hh}] ${e.speaker ? e.speaker + ": " : ""}${t}`);
          }
          if (!res?.hasMore) break;
        }
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString(), tem_transcricao: true,
          transcricao_original: linhas.join("\n") || "(reunião sem falas transcritas)" };
        if (falantes.size) patch.participantes = [...falantes];
        await db.from("tactiq_meetings").update(patch).eq("id", f.id);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/per hour|try again in/i.test(msg)) { limiteHora = true; break; }
        if (/access_required|plan|upgrade/i.test(msg)) { semPlano = true; break; }
        erros++;
        console.error("[tactiq-sync] transcrição", f.tactiq_id, msg);
      }
    }

    await db.from("tactiq_connection").update({ plano_transcricao: !semPlano, ultimo_erro: null }).eq("id", "global");
    const mensagem = semPlano
      ? "Reuniões listadas, mas o plano do Tactiq não libera a transcrição completa (precisa do plano Team). Use 'Importar arquivo do Tactiq'."
      : (restantes > 0 || limiteHora) ? `O Tactiq libera 10 transcrições por hora. Faltam ${(count ?? 0)} no total; a Intranet continua sozinha a cada hora (cerca de ${Math.ceil((count ?? 0) / 10)} h).` : restantes > 0 ? `Faltam ${restantes} transcrições; continuam na próxima rodada.` : "Sincronização concluída.";
    await fim({ status: "concluido", encontradas, novas, atualizadas, erros, mensagem });
    return json({ ok: true, encontradas, novas, atualizadas, erros, restantes, sem_plano: semPlano, mensagem });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[tactiq-sync] falha", msg);
    await db.from("tactiq_connection").update({ ultimo_erro: msg }).eq("id", "global");
    await fim({ status: "erro", encontradas, novas, atualizadas, erros: erros + 1, mensagem: msg });
    return json({ ok: false, error: msg }, 500);
  }
});
