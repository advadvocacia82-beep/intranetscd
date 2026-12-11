/**
 * Assistente de Tarefas (IA) — roda sozinho e guarda tudo em `analises_ia`.
 *
 * Agenda (acao "tick", a cada 15 min, só em dia útil de Fortaleza, pulando `tarefas_feriados`):
 *   07:30 Plano do dia · de 2 em 2 h atualização curta (só se algo mudou) · 18:00 Fechamento ·
 *   sexta 17:00 Relatório da semana (por colaborador e para a gestão).
 * Também atende a tela: "gerar" (botão manual), "chat" (Pergunte à IA), "testar_envio" e "conferencia".
 *
 * A IA só LÊ o banco e escreve texto: nenhuma chamada desta função altera tarefa no ADVBox.
 * Custo: modelo configurável, limite diário de chamadas e registro em `tarefas_ia_uso`.
 * WhatsApp: desligado e em modo teste por padrão; cada envio tem chave única (nunca duplica).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { chamadaAgendada } from "../_shared/tarefas-cron.ts";
import {
  type ColaboradorPainel, type TarefaPainel, categoriaDe, concluidasNoPeriodo, contarBlocos, diaFortaleza, ehTarefaReal,
  estaConcluida, horaFortaleza, intervaloProximos3, primeiroNome, segundaDaSemana, separarPorBloco, somarDias, tarefasDe,
  normalizar, agendaDaSemana,
} from "../_shared/tarefas-painel-core.ts";
import {
  type ColaboradorAviso, carregarColaboradores, carregarFeriados, carregarTarefas, telefoneEnvio,
} from "../_shared/tarefas-dados.ts";
import {
  type ConfigIa, type ConteudoIa, type PacoteIa, type TipoIa, SISTEMA_CHAT, SISTEMA_RELATORIO, assinaturaDe, chaveDe,
  contextoChat, devidosAgora, mensagemUsuario, montarConteudo, pacoteColaborador, pacoteEquipe, retratoDe, tarefasCitadas,
  textoWhatsApp,
} from "../_shared/tarefas-assistente-core.ts";
import { IaIndisponivel, chamarOpenAI } from "../_shared/tarefas-openai.ts";
import { instanciaConectada, registrarEEnviar } from "../_shared/tarefas-envio.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-tarefas-cron",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TIPOS: TipoIa[] = ["plano_dia", "atualizacao", "fechamento", "semanal", "analise"];
const TIPO_ENVIO: Record<string, string> = { plano_dia: "ia_plano", fechamento: "ia_fechamento", semanal: "ia_semanal" };

interface Alvo { id: string; colaborador: ColaboradorAviso | null }

async function usoDoDia(sb: any, hoje: string): Promise<number> {
  const { count } = await sb.from("tarefas_ia_uso").select("id", { count: "exact", head: true }).eq("dia", hoje);
  return count ?? 0;
}

async function registrarUso(sb: any, u: Record<string, unknown>) {
  const { error } = await sb.from("tarefas_ia_uso").insert(u);
  if (error) console.warn("[tarefas-assistente] uso não registrado:", error.message);
}

/** Gera UM item (reserva a chave antes de chamar a IA, para duas execuções não pagarem pelo mesmo). */
async function gerarItem(sb: any, a: {
  cfg: ConfigIa; tipo: TipoIa; chave: string; alvo: Alvo; pacote: PacoteIa; hoje: string; hora: string;
  origem: "agenda" | "manual"; userId: string | null; retrato: Record<string, string> | null; assinatura: string | null;
  substituirId?: string | null;
}): Promise<{ ok: boolean; id?: string; conteudo?: ConteudoIa; texto?: string; duplicado?: boolean; erro?: string }> {
  const base = {
    tipo: a.tipo, escopo: a.alvo.colaborador ? "colaborador" : "equipe", colaborador_id: a.alvo.colaborador?.id ?? null,
    data: a.hoje, chave: a.chave, origem: a.origem, criado_por: a.userId,
  };
  let id = a.substituirId ?? null;
  if (!id) {
    const { data: reserva, error } = await sb.from("analises_ia").insert({ ...base, status: "gerando", conteudo: {} }).select("id").single();
    if (error) return (error as any).code === "23505" ? { ok: false, duplicado: true } : { ok: false, erro: error.message };
    id = reserva.id;
  }
  try {
    const r = await chamarOpenAI({
      modelo: a.cfg.modelo, sistema: SISTEMA_RELATORIO, usuario: mensagemUsuario(a.pacote, a.hoje, a.hora),
      json: true, maxTokens: a.tipo === "atualizacao" ? 350 : 800,
    });
    const conteudo = montarConteudo(a.tipo, a.pacote, r.texto, a.hoje, a.hora);
    const texto = textoWhatsApp(conteudo, a.cfg.link_intranet || "");
    const { error } = await sb.from("analises_ia").update({
      status: "pronto", conteudo, texto, modelo: r.modelo, tokens_entrada: r.tokens_entrada, tokens_saida: r.tokens_saida,
      retrato: a.retrato, assinatura: a.assinatura, criado_em: new Date().toISOString(), origem: a.origem, criado_por: a.userId,
    }).eq("id", id);
    if (error) throw new Error(error.message);
    await registrarUso(sb, {
      dia: a.hoje, tipo: a.tipo, origem: a.origem, colaborador_id: a.alvo.colaborador?.id ?? null, user_id: a.userId,
      modelo: r.modelo, tokens_entrada: r.tokens_entrada, tokens_saida: r.tokens_saida, ok: true,
    });
    return { ok: true, id: id!, conteudo, texto };
  } catch (e) {
    const erro = String((e as Error)?.message || e).slice(0, 400);
    // Falhou: solta a reserva para a próxima execução tentar de novo (a análise antiga, se havia, é mantida).
    if (!a.substituirId) await sb.from("analises_ia").delete().eq("id", id).eq("status", "gerando");
    await registrarUso(sb, {
      dia: a.hoje, tipo: a.tipo, origem: a.origem, colaborador_id: a.alvo.colaborador?.id ?? null, user_id: a.userId,
      modelo: a.cfg.modelo, ok: false, erro,
    });
    return { ok: false, erro };
  }
}

function pacoteDe(tipo: TipoIa, alvo: Alvo, colabs: ColaboradorPainel[], tarefas: TarefaPainel[], hoje: string, agora: number,
  feriados: string[], antes?: Record<string, string> | null): PacoteIa {
  return alvo.colaborador
    ? pacoteColaborador(tipo, alvo.colaborador, tarefas, hoje, agora, feriados, antes)
    : pacoteEquipe(tipo, colabs, tarefas, hoje, agora);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const agendada = await chamadaAgendada(req, sb);

  let userId: string | null = null;
  let isAdmin = false;
  if (!agendada) {
    try {
      const ctx = await requireApprovedUser(req);
      if (ctx.isServiceRole || !ctx.userId) return json({ error: "Use pela intranet." }, 403);
      userId = ctx.userId;
      const { data: admin } = await sb.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
      isAdmin = !!admin;
    } catch (r) {
      if (r instanceof Response) return r;
      throw r;
    }
  }
  const acao = String(body?.acao || (agendada ? "tick" : ""));

  try {
    const { data: cfgRow, error: cfgErr } = await sb.from("tarefas_ia_config").select("*").eq("id", 1).maybeSingle();
    if (cfgErr || !cfgRow) return json({ error: "Configuração do assistente não encontrada (aplique a migration 20261211190000)." }, 500);
    const cfg = cfgRow as ConfigIa;
    const agoraD = new Date();
    const agora = agoraD.getTime();
    const hoje = diaFortaleza(agoraD);
    const hora = horaFortaleza(agoraD);

    // ───────────── agenda ─────────────
    if (acao === "tick") {
      if (!agendada && !isAdmin) return json({ error: "Apenas administradores." }, 403);
      if (!cfg.automatico) return json({ ok: true, pulado: "assistente automático desligado" });
      const feriados = await carregarFeriados(sb);
      const devidos = devidosAgora(cfg, hoje, hora, feriados);
      if (!devidos.length) return json({ ok: true, pulado: "nada na hora (ou não é dia útil)", hoje, hora });

      // Reservas que ficaram presas (função interrompida): libera.
      await sb.from("analises_ia").delete().eq("status", "gerando").lt("criado_em", new Date(agora - 10 * 60_000).toISOString());

      const colabs = await carregarColaboradores(sb);
      const tarefas = await carregarTarefas(sb);
      const { data: jaHoje } = await sb.from("analises_ia").select("chave").eq("data", hoje);
      const feitas = new Set(((jaHoje || []) as any[]).map((x) => x.chave));
      const { data: retratosRows } = await sb.from("tarefas_ia_retratos").select("alvo, dia, assinatura, retrato");
      const retratos = new Map(((retratosRows || []) as any[]).map((r) => [r.alvo, r]));
      let usados = await usoDoDia(sb, hoje);
      const limite = Number(cfg.limite_diario) || 0;
      const inicio = Date.now();
      const resumo: Record<string, { gerados: number; sem_mudanca: number; sem_conteudo: number; erros: number }> = {};
      let limiteAtingido = false;

      const guardarRetrato = async (alvoId: string, assinatura: string, retrato: Record<string, string>) => {
        retratos.set(alvoId, { alvo: alvoId, dia: hoje, assinatura, retrato });
        await sb.from("tarefas_ia_retratos").upsert({ alvo: alvoId, dia: hoje, assinatura, retrato, atualizado_em: new Date().toISOString() });
      };

      for (const d of devidos) {
        const r = { gerados: 0, sem_mudanca: 0, sem_conteudo: 0, erros: 0 };
        resumo[d.tipo] = r;
        const fila: Array<() => Promise<void>> = [];
        let algumMudou = false;
        const tarde = d.tipo === "atualizacao" && d.faixa >= "14:00";

        for (const c of colabs) {
          const alvo: Alvo = { id: c.id, colaborador: c };
          const chave = chaveDe(d.tipo, hoje, d.faixa, c.id);
          if (feitas.has(chave)) continue;
          const minhas = tarefasDe(tarefas, c);
          const retrato = retratoDe(minhas);
          const venceHoje = contarBlocos(minhas, hoje).hoje > 0;
          const assinatura = assinaturaDe(retrato, tarde && venceHoje ? "tarde" : "");
          const anterior = retratos.get(c.id);
          if (d.tipo === "atualizacao") {
            // Primeira verificação do dia sem base: só registra o retrato (não há "antes" para comparar).
            if (!anterior || anterior.dia !== hoje) { await guardarRetrato(c.id, assinatura, retrato); r.sem_mudanca++; continue; }
            if (anterior.assinatura === assinatura) { r.sem_mudanca++; continue; } // nada mudou: IA não é chamada
          }
          const pacote = pacoteDe(d.tipo, alvo, colabs, tarefas, hoje, agora, feriados, anterior?.retrato ?? null);
          if (pacote.vazio) { await guardarRetrato(c.id, assinatura, retrato); r.sem_conteudo++; continue; }
          algumMudou = true;
          fila.push(async () => {
            const g = await gerarItem(sb, { cfg, tipo: d.tipo, chave, alvo, pacote, hoje, hora, origem: "agenda", userId: null, retrato, assinatura });
            if (g.ok) { r.gerados++; await guardarRetrato(c.id, assinatura, retrato); }
            else if (!g.duplicado) r.erros++;
          });
        }
        // Equipe (gestão): plano, fechamento e semanal sempre; atualização só se alguém mudou.
        const chaveEquipe = chaveDe(d.tipo, hoje, d.faixa, "equipe");
        if (!feitas.has(chaveEquipe) && (d.tipo !== "atualizacao" || algumMudou)) {
          const alvo: Alvo = { id: "equipe", colaborador: null };
          const pacote = pacoteDe(d.tipo, alvo, colabs, tarefas, hoje, agora, feriados);
          if (!pacote.vazio) {
            fila.push(async () => {
              const g = await gerarItem(sb, { cfg, tipo: d.tipo, chave: chaveEquipe, alvo, pacote, hoje, hora, origem: "agenda", userId: null, retrato: null, assinatura: null });
              if (g.ok) r.gerados++; else if (!g.duplicado) r.erros++;
            });
          }
        }

        // Executa 4 por vez, respeitando o limite diário e o tempo da função (o que sobrar fica para o próximo tick).
        for (let i = 0; i < fila.length; i += 4) {
          if (Date.now() - inicio > 95_000) break;
          const lote = fila.slice(i, i + 4).slice(0, Math.max(0, limite - usados));
          if (!lote.length) { limiteAtingido = true; break; }
          usados += lote.length;
          await Promise.all(lote.map((f) => f()));
        }
      }

      const envios = await enviarPendentes(sb, cfg, hoje, colabs);
      console.log("[tarefas-assistente]", hoje, hora, JSON.stringify({ resumo, usados, limite, limiteAtingido, envios }));
      return json({ ok: true, hoje, hora, resumo, uso_hoje: usados, limite_diario: limite, limite_atingido: limiteAtingido, envios });
    }

    // Daqui para baixo: ações da tela (usuário logado).
    if (!userId) return json({ error: "Ação inválida para o agendamento." }, 400);
    const colabs = await carregarColaboradores(sb);
    const proprio = colabs.find((c) => c.intranet_user_id === userId) || null;

    // ───────────── gerar agora (botão manual; nunca envia WhatsApp) ─────────────
    if (acao === "gerar") {
      const tipo = (TIPOS.includes(body?.tipo) ? body.tipo : "analise") as TipoIa;
      const escopo = body?.escopo === "equipe" ? "equipe" : "colaborador";
      if (escopo === "equipe" && !isAdmin) return json({ error: "A visão da equipe é só para administradores." }, 403);
      let alvo: Alvo;
      if (escopo === "equipe") alvo = { id: "equipe", colaborador: null };
      else {
        const pedido = String(body?.colaborador_id || "") || proprio?.id || "";
        if (!pedido) return json({ error: "Seu usuário não está vinculado a um colaborador do ADVBox." }, 404);
        if (!isAdmin && pedido !== proprio?.id) return json({ error: "Você só pode gerar a sua própria análise." }, 403);
        const c = colabs.find((x) => x.id === pedido);
        if (!c) return json({ error: "Colaborador não encontrado ou inativo." }, 404);
        alvo = { id: c.id, colaborador: c };
      }
      const chave = chaveDe(tipo, hoje, tipo === "atualizacao" ? `manual-${hora}` : "", alvo.id);
      const { data: existente } = await sb.from("analises_ia").select("id, conteudo, texto, criado_em, status").eq("chave", chave).maybeSingle();
      const forcar = !!body?.forcar && isAdmin; // refazer no mesmo dia: só administrador
      if (existente?.status === "pronto" && !forcar) {
        return json({ ok: true, nova: false, id: existente.id, conteudo: existente.conteudo, texto: existente.texto, criado_em: existente.criado_em });
      }
      const usados = await usoDoDia(sb, hoje);
      if (usados >= (Number(cfg.limite_diario) || 0)) {
        return json({ error: `Limite diário de ${cfg.limite_diario} chamadas à IA atingido. Um administrador pode aumentar em Configurações.` }, 429);
      }
      const feriados = await carregarFeriados(sb);
      const tarefas = await carregarTarefas(sb);
      const pacote = pacoteDe(tipo, alvo, colabs, tarefas, hoje, agora, feriados, null);
      if (pacote.vazio) return json({ ok: true, nova: false, vazio: true, mensagem: "Nada a relatar agora: nenhuma tarefa pendente, atrasada ou concluída no período." });
      const g = await gerarItem(sb, {
        cfg, tipo, chave, alvo, pacote, hoje, hora, origem: "manual", userId, retrato: null, assinatura: null,
        substituirId: existente?.id ?? null,
      });
      if (g.duplicado) return json({ error: "Esta análise já está sendo gerada. Aguarde alguns segundos." }, 409);
      if (!g.ok) return json({ error: `A IA não respondeu: ${g.erro}` }, 503);
      return json({ ok: true, nova: true, id: g.id, conteudo: g.conteudo, texto: g.texto, criado_em: new Date().toISOString() });
    }

    // ───────────── Pergunte à IA ─────────────
    if (acao === "chat") {
      const pergunta = String(body?.pergunta || "").trim().slice(0, 600);
      if (pergunta.length < 3) return json({ error: "Escreva a pergunta." }, 400);
      if (!isAdmin && !proprio) return json({ error: "Seu usuário não está vinculado a um colaborador do ADVBox." }, 404);
      const usados = await usoDoDia(sb, hoje);
      if (usados >= (Number(cfg.limite_diario) || 0)) return json({ error: `Limite diário de ${cfg.limite_diario} chamadas à IA atingido.` }, 429);
      const todas = await carregarTarefas(sb);
      // Colaborador comum: a IA só recebe as tarefas dele.
      const visiveis = isAdmin ? colabs : [proprio!];
      const tarefas = isAdmin ? todas : tarefasDe(todas, proprio!);
      const ctx = contextoChat(pergunta, tarefas, visiveis, hoje, agora);
      const historico = (Array.isArray(body?.historico) ? body.historico : []).slice(-6)
        .filter((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string")
        .map((m: any) => ({ role: m.role, content: String(m.content).slice(0, 1500) }));
      try {
        const r = await chamarOpenAI({
          modelo: cfg.modelo, sistema: `${SISTEMA_CHAT}\n\nHoje é ${hoje}, ${hora} (Fortaleza).\n\n${ctx.texto}`,
          usuario: pergunta, historico, maxTokens: 700,
        });
        await registrarUso(sb, {
          dia: hoje, tipo: "chat", origem: "chat", colaborador_id: proprio?.id ?? null, user_id: userId, modelo: r.modelo,
          tokens_entrada: r.tokens_entrada, tokens_saida: r.tokens_saida, ok: true, pergunta,
        });
        return json({ ok: true, resposta: r.texto.trim(), tarefas: tarefasCitadas(r.texto, ctx.citaveis, hoje), linhas_consultadas: ctx.linhas });
      } catch (e) {
        const erro = String((e as Error)?.message || e).slice(0, 300);
        await registrarUso(sb, { dia: hoje, tipo: "chat", origem: "chat", user_id: userId, modelo: cfg.modelo, ok: false, erro, pergunta });
        return json({ error: e instanceof IaIndisponivel ? `A IA está indisponível agora (${erro}).` : erro }, 503);
      }
    }

    if (!isAdmin) return json({ error: "Apenas administradores." }, 403);

    // ───────────── enviar UMA análise para o telefone de teste (clique do administrador) ─────────────
    if (acao === "testar_envio") {
      const tel = telefoneEnvio(cfg.telefone_teste);
      if (!tel) return json({ error: "Cadastre o telefone de teste do assistente nas configurações." }, 400);
      const { data: a } = await sb.from("analises_ia").select("id, texto, tipo, colaborador_id").eq("id", String(body?.id || "")).maybeSingle();
      if (!a?.texto) return json({ error: "Análise não encontrada." }, 404);
      const nome = colabs.find((c) => c.id === a.colaborador_id)?.nome || "a equipe";
      const r = await registrarEEnviar(sb, {
        tipo: "teste", chave: `teste:ia:${crypto.randomUUID()}`, colaborador_id: a.colaborador_id, destino: tel, grupo: false,
        mensagem: `🧪 TESTE – seria enviado para ${nome}\n\n${a.texto}`, tarefa_ids: [], data_ref: hoje,
      }, true, userId);
      return json(r);
    }

    // ───────────── conferência dos números (Parte 5 do pedido) ─────────────
    if (acao === "conferencia") {
      const contar = async (f: (q: any) => any) => {
        const { count, error } = await f(sb.from("advbox_tarefas_cache").select("id", { count: "exact", head: true }));
        return error ? null : (count ?? 0);
      };
      const porTipo: Record<string, { pendentes: number | null; concluidas: number | null }> = {};
      for (const cat of ["tarefa", "comentario", "alerta"]) {
        porTipo[cat] = {
          pendentes: await contar((q) => q.eq("categoria", cat).neq("status", "completed")),
          concluidas: await contar((q) => q.eq("categoria", cat).eq("status", "completed")),
        };
      }
      const totalCache = await contar((q) => q);
      const totalPendentes = await contar((q) => q.neq("status", "completed"));
      const { data: runs } = await sb.from("advbox_sync_runs")
        .select("started_at, finished_at, status, records_synced, error_message, payload")
        .eq("function_name", "advbox-tarefas-cache-sync").order("started_at", { ascending: false }).limit(1);
      const tarefas = await carregarTarefas(sb, 45);
      const p3 = intervaloProximos3(hoje);
      const seg = segundaDaSemana(hoje);
      const pessoas = (Array.isArray(body?.nomes) && body.nomes.length ? body.nomes : ["sueli", "cleciana", "leonardo"])
        .map((n: string) => colabs.find((c) => normalizar(c.nome).split(" ").includes(normalizar(n))))
        .filter(Boolean) as ColaboradorAviso[];
      const porPessoa = pessoas.map((c) => {
        const minhas = tarefasDe(tarefas, c);
        const cont = contarBlocos(minhas, hoje);             // mesma conta do Painel e do menu
        const blocos = separarPorBloco(minhas, hoje);        // mesma lista de Minhas Tarefas
        const agenda = [...agendaDaSemana(minhas, seg), ...agendaDaSemana(minhas, somarDias(seg, 7))]; // mesma Agenda
        const naAgenda = (de: string, ate: string) => agenda.filter((d) => d.dia >= de && d.dia <= ate).reduce((s, d) => s + d.tarefas.length, 0);
        return {
          nome: c.nome,
          painel: { atrasadas: cont.atrasadas, hoje: cont.hoje, amanha: cont.amanha, proximos3: cont.proximos3 },
          minhas_tarefas: { atrasadas: blocos.atrasadas.length, hoje: blocos.hoje.length, amanha: blocos.amanha.length, proximos3: blocos.proximos3.length },
          agenda: { hoje: naAgenda(hoje, hoje), amanha: naAgenda(somarDias(hoje, 1), somarDias(hoje, 1)), proximos3: naAgenda(p3.de, p3.ate) },
          pendentes_reais: cont.pendentes,
          comentarios_abertos: minhas.filter((t) => categoriaDe(t) === "comentario" && !estaConcluida(t)).length,
        };
      });
      const semanas = [0, 1, 2, 3].map((i) => {
        const de = somarDias(seg, -7 * i);
        const lista = concluidasNoPeriodo(tarefas, { de, ate: somarDias(de, 6) });
        return {
          semana: `${de} a ${somarDias(de, 6)}`, concluidas: lista.length,
          com_data_do_advbox: lista.filter((t) => t.conclusao_origem === "advbox").length,
        };
      });
      const { data: avisos } = await sb.from("tarefas_avisos_config").select("ativo, modo_teste").eq("id", 1).maybeSingle();
      const { data: cron, error: cronErr } = await sb.rpc("tarefas_cron_listar");
      return json({
        ok: true, hoje, hora,
        contagem: {
          antes: { tudo_contado_como_tarefa_pendente: totalPendentes, total_no_cache: totalCache },
          depois: porTipo,
        },
        coleta: runs?.[0] ?? null,
        proximos3_intervalo: p3,
        por_pessoa: porPessoa,
        concluidas_4_semanas: semanas,
        tarefas_reais_pendentes: tarefas.filter((t) => ehTarefaReal(t) && !estaConcluida(t)).length,
        avisos_config: avisos ?? null,
        ia_config: { automatico: cfg.automatico, enviar_whatsapp: cfg.enviar_whatsapp, modo_teste: cfg.modo_teste, modelo: cfg.modelo, limite_diario: cfg.limite_diario },
        uso_ia_hoje: await usoDoDia(sb, hoje),
        agendamentos: cronErr ? { erro: cronErr.message } : (cron ?? []),
      });
    }

    return json({ error: "Ação inválida." }, 400);
  } catch (e) {
    console.error("[tarefas-assistente]", e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});

/**
 * Envia por WhatsApp o que foi gerado hoje e ainda não saiu (plano, fechamento, semanal).
 * Só roda com `enviar_whatsapp` ligado; em modo teste tudo vai para o telefone de teste.
 * Só entram análises criadas DEPOIS da última mudança na configuração (ligar o envio à tarde
 * não despeja os relatórios da manhã).
 */
async function enviarPendentes(sb: any, cfg: ConfigIa & { atualizado_em?: string }, hoje: string, colabs: ColaboradorAviso[]) {
  const out = { enviados: 0, erros: 0, pulados: 0, motivo: "" };
  if (!cfg.enviar_whatsapp) { out.motivo = "envio por WhatsApp desligado"; return out; }
  const modoTeste = !!cfg.modo_teste;
  const telTeste = telefoneEnvio(cfg.telefone_teste);
  if (modoTeste && !telTeste) { out.motivo = "modo teste sem telefone de teste"; return out; }
  const tipos = [cfg.enviar_plano && "plano_dia", cfg.enviar_fechamento && "fechamento", cfg.enviar_semanal && "semanal"].filter(Boolean) as string[];
  if (!tipos.length) { out.motivo = "nenhum tipo de envio ligado"; return out; }
  const desde = new Date(Math.max(Date.now() - 3 * 3_600_000, Date.parse(String(cfg.atualizado_em || "")) || 0)).toISOString();
  const { data: prontos } = await sb.from("analises_ia")
    .select("id, chave, tipo, escopo, colaborador_id, texto").eq("data", hoje).eq("status", "pronto").eq("origem", "agenda")
    .in("tipo", tipos).gte("criado_em", desde);
  if (!prontos?.length) return out;
  const { data: jaRows } = await sb.from("notificacoes_tarefas").select("chave").eq("data_ref", hoje).like("chave", "ia:%");
  const ja = new Set(((jaRows || []) as any[]).map((x) => x.chave));
  let conectado: boolean | null = null;
  for (const a of prontos as any[]) {
    const chave = `ia:${a.chave}${modoTeste ? ":teste" : ""}`;
    if (ja.has(chave) || !a.texto) continue;
    const c = colabs.find((x) => x.id === a.colaborador_id) || null;
    let destino = "";
    let nome = "";
    let tipoEnvio = TIPO_ENVIO[a.tipo] || "ia_plano";
    if (a.escopo === "equipe") {
      // Para a gestão só vai o resumo SEMANAL da equipe.
      if (a.tipo !== "semanal" || !cfg.enviar_gestao) { out.pulados++; continue; }
      destino = telefoneEnvio(cfg.telefone_gestao) || "";
      nome = "a gestão";
      tipoEnvio = "ia_gestao";
    } else {
      if (!c || c.receber_alertas === false) { out.pulados++; continue; }
      destino = telefoneEnvio(c.whatsapp) || "";
      nome = primeiroNome(c.nome);
    }
    if (modoTeste) destino = telTeste!;
    if (!destino) { out.pulados++; continue; }
    if (conectado === null) conectado = await instanciaConectada(false);
    if (!conectado) { out.motivo = "WhatsApp do Escritório desconectado"; return out; }
    const r = await registrarEEnviar(sb, {
      tipo: tipoEnvio, chave, colaborador_id: a.colaborador_id, destino, grupo: false,
      mensagem: modoTeste ? `🧪 TESTE – seria enviado para ${nome}\n\n${a.texto}` : a.texto, tarefa_ids: [], data_ref: hoje,
    }, modoTeste, null);
    if (r.duplicado) out.pulados++; else if (r.ok) out.enviados++; else out.erros++;
    if (!r.duplicado) await esperar(1500);
  }
  return out;
}
