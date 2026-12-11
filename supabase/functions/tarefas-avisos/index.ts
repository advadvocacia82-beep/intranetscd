/**
 * Avisos automáticos de tarefas por WhatsApp (instância do Escritório, a mesma
 * do botão "Enviar para Colaboradores").
 *
 * Chamado por agendamento a cada 15 minutos (acao "tick"). A própria função
 * decide o que está na hora, no fuso America/Fortaleza, só em dia útil:
 *  - manhã (08:00): resumo da IA + resumo semanal (segunda) + atrasadas + vence hoje
 *  - tarde (16:00): vencem amanhã (ou até o próximo dia útil)
 *  - sexta (17:00): relatório do gestor (grupo ou administradores)
 *  - novas tarefas: após cada sincronização, dentro do horário comercial
 * No máximo UMA mensagem por pessoa em cada horário. Cada envio é registrado em
 * `notificacoes_tarefas` com chave única ANTES de enviar: o mesmo aviso nunca sai duas vezes.
 *
 * Administradores também podem: "previa" (ver sem enviar), "testar" (enviar só
 * para o telefone de teste), "executar" (rodar o tick agora) e "reenviar".
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { requireApprovedUser } from "../_shared/auth.ts";
import { getZapiCredentials, zapiCall, ZapiConfigError } from "../_shared/zapi-client.ts";
import {
  type TarefaPainel, agendaProximaSemana, calcularKpis, diaDaSemana, diaDoPrazo, diaFortaleza, ehDiaUtil,
  estaConcluida, fmtDia, horaFortaleza, horarioDevido, mensagemGestor, mensagemManha, mensagemNovas,
  mensagemVenceAmanha, nomeDoDia, periodoDe, pertenceA, porColaborador, proximoDiaUtil, segundaDaSemana,
  somarDias, tipoIgnorado,
} from "../_shared/tarefas-painel-core.ts";
import {
  type ColaboradorAviso, carregarColaboradores, carregarConfig, carregarFeriados, carregarTarefas, telefoneEnvio,
} from "../_shared/tarefas-dados.ts";
import { obterAnalise, type AnaliseColaborador } from "../_shared/tarefas-ia.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Tipo = "manha" | "amanha" | "gestor" | "nova";

interface Envio {
  tipo: Tipo | "teste" | "reenvio";
  chave: string;
  colaborador_id: string | null;
  destino: string;           // telefone ou id do grupo
  grupo: boolean;
  mensagem: string;
  tarefa_ids: string[];
  data_ref: string;
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Envia pela Z-API; grupos vão pela instância Comercial (onde estão os grupos), pessoas pela do Escritório. */
async function enviarWhatsApp(destino: string, mensagem: string, grupo: boolean): Promise<{ ok: boolean; erro?: string }> {
  let creds;
  try { creds = getZapiCredentials(grupo ? "comercial" : "atendimento"); }
  catch (e) {
    if (e instanceof ZapiConfigError) return { ok: false, erro: e.message };
    throw e;
  }
  const r = await zapiCall(creds, "/send-text", { body: { phone: destino, message: mensagem } });
  const id = (r.data as any)?.messageId || (r.data as any)?.id || (r.data as any)?.zaapId;
  return r.ok && id ? { ok: true } : { ok: false, erro: r.error || "Z-API não confirmou o envio" };
}

async function instanciaConectada(grupo: boolean): Promise<boolean> {
  try {
    const st = await zapiCall(getZapiCredentials(grupo ? "comercial" : "atendimento"), "/status");
    return !!(st.data as any)?.connected;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Autenticação: agendamento (segredo do cron), chave de serviço, ou administrador logado.
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const porCron = !!Deno.env.get("LOVABLE_CRON_SECRET") && authenticateCronRequest(req) === null;
  const porServico = token && token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  let userId: string | null = null;
  if (!porCron && !porServico) {
    try {
      const ctx = await requireApprovedUser(req);
      userId = ctx.userId ?? null;
      if (!ctx.isServiceRole) {
        const { data: admin } = await sb.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
        if (!admin) return json({ error: "Apenas administradores." }, 403);
      }
    } catch (r) {
      if (r instanceof Response) return r;
      throw r;
    }
  }

  const body = await req.json().catch(() => ({}));
  const acao = String(body?.acao || ((porCron || porServico) ? "tick" : ""));

  try {
    const cfg = await carregarConfig(sb);
    if (!cfg) return json({ error: "Configuração dos avisos não encontrada (aplique a migration)." }, 500);
    const link = String(cfg.link_intranet || "");
    const agora = new Date();
    const hoje = diaFortaleza(agora);
    const hora = horaFortaleza(agora);

    // ── reenviar um aviso registrado ──
    if (acao === "reenviar") {
      const { data: n } = await sb.from("notificacoes_tarefas").select("*").eq("id", String(body?.id || "")).maybeSingle();
      if (!n) return json({ error: "Aviso não encontrado." }, 404);
      if (!n.mensagem) return json({ error: "Aviso sem mensagem." }, 400);
      const grupo = /(-group|@g\.us)$/.test(String(n.destino || ""));
      let destino = String(n.destino || "");
      if (cfg.modo_teste) {
        const t = telefoneEnvio(cfg.telefone_teste);
        if (!t) return json({ error: "Modo teste ligado sem telefone de teste." }, 400);
        destino = t;
      }
      const r = await registrarEEnviar(sb, {
        tipo: "reenvio", chave: `reenvio:${n.id}:${crypto.randomUUID()}`, colaborador_id: n.colaborador_id,
        destino, grupo: grupo && !cfg.modo_teste, mensagem: n.mensagem, tarefa_ids: n.tarefa_ids || [], data_ref: hoje,
      }, !!cfg.modo_teste, userId);
      return json(r);
    }

    const feriados = await carregarFeriados(sb);
    const colabs = await carregarColaboradores(sb);
    const tarefas = await carregarTarefas(sb);
    const ignorados: string[] = Array.isArray(cfg.tipos_ignorados) ? cfg.tipos_ignorados : [];
    const avisavel = (t: TarefaPainel) =>
      !estaConcluida(t) && !tipoIgnorado(t, ignorados) && (!cfg.ignorar_sem_prazo || !!diaDoPrazo(t.date_deadline));

    // ── montagem das mensagens (sem enviar) ──
    const montar = async (
      tipo: Tipo, opts: { soColab?: string | null; comIa?: boolean; jaEnviadas?: Set<string>; sufixo?: string } = {},
    ): Promise<Envio[]> => {
      const alvo = colabs.filter((c) => (!opts.soColab || c.id === opts.soColab));
      const envios: Envio[] = [];
      if (tipo === "manha") {
        const segunda = diaDaSemana(hoje) === 1 && cfg.aviso_semanal;
        const semAnt = { de: somarDias(segundaDaSemana(hoje), -7), ate: somarDias(segundaDaSemana(hoje), -1) };
        for (const c of alvo) {
          const minhas = tarefas.filter((t) => pertenceA(t, c));
          const abertas = minhas.filter(avisavel);
          const atrasadas = cfg.aviso_atrasada ? abertas.filter((t) => (diaDoPrazo(t.date_deadline) ?? "9999") < hoje) : [];
          const venceHoje = cfg.aviso_hoje ? abertas.filter((t) => diaDoPrazo(t.date_deadline) === hoje) : [];
          const semana = segunda ? {
            porDia: [0, 1, 2, 3, 4].map((i) => {
              const dia = somarDias(hoje, i);
              return { dia, tarefas: abertas.filter((t) => diaDoPrazo(t.date_deadline) === dia) };
            }),
            concluidasSemanaAnterior: calcularKpis(minhas, hoje, semAnt).concluidasPeriodo,
          } : null;
          const base = { nome: c.nome || "", hoje, atrasadas, venceHoje, semana, link };
          if (!mensagemManha(base)) continue;
          if (opts.jaEnviadas?.has(`manha:${hoje}:${c.id}${opts.sufixo ?? ""}`)) continue; // não chama a IA à toa
          let resumoIa: string | null = null;
          if (opts.comIa && cfg.ia_no_resumo) {
            try {
              const a = await obterAnalise(sb, { escopo: "colaborador", colaborador: c }, tarefas, hoje);
              resumoIa = (a.conteudo as AnaliseColaborador).resumo || null;
            } catch (e) {
              console.warn("[tarefas-avisos] IA indisponível para", c.nome, (e as Error).message);
            }
          }
          envios.push({
            tipo, chave: `manha:${hoje}:${c.id}`, colaborador_id: c.id, destino: telefoneEnvio(c.whatsapp) || "",
            grupo: false, mensagem: mensagemManha({ ...base, resumoIa }),
            tarefa_ids: [...atrasadas, ...venceHoje].map((t) => t.id), data_ref: hoje,
          });
        }
      }
      if (tipo === "amanha") {
        const alvoDia = proximoDiaUtil(hoje, feriados);
        const amanha = somarDias(hoje, 1);
        const rotulo = alvoDia === amanha ? "AMANHÃ" : `até ${nomeDoDia(alvoDia)} ${fmtDia(alvoDia).slice(0, 5)}`;
        for (const c of alvo) {
          const lista = tarefas.filter((t) => pertenceA(t, c) && avisavel(t)).filter((t) => {
            const p = diaDoPrazo(t.date_deadline);
            return !!p && p > hoje && p <= alvoDia;
          });
          const mensagem = mensagemVenceAmanha(c.nome || "", lista, link, rotulo);
          if (!mensagem) continue;
          envios.push({
            tipo, chave: `amanha:${hoje}:${c.id}`, colaborador_id: c.id, destino: telefoneEnvio(c.whatsapp) || "",
            grupo: false, mensagem, tarefa_ids: lista.map((t) => t.id), data_ref: hoje,
          });
        }
      }
      if (tipo === "gestor") {
        const periodo = periodoDe("semana", hoje);
        const semIgnoradas = tarefas.filter((t) => !tipoIgnorado(t, ignorados));
        const mensagem = mensagemGestor(porColaborador(semIgnoradas, colabs, hoje, periodo), hoje, periodo, link);
        if (cfg.gestor_destino === "grupo") {
          if (cfg.gestor_grupo_id) {
            envios.push({
              tipo, chave: `gestor:${hoje}:grupo`, colaborador_id: null, destino: String(cfg.gestor_grupo_id),
              grupo: true, mensagem, tarefa_ids: [], data_ref: hoje,
            });
          }
        } else {
          const { data: admins } = await sb.from("user_roles").select("user_id").eq("role", "admin");
          const ids = new Set(((admins || []) as any[]).map((a) => a.user_id));
          for (const c of colabs.filter((x) => x.intranet_user_id && ids.has(x.intranet_user_id))) {
            envios.push({
              tipo, chave: `gestor:${hoje}:${c.id}`, colaborador_id: c.id, destino: telefoneEnvio(c.whatsapp) || "",
              grupo: false, mensagem, tarefa_ids: [], data_ref: hoje,
            });
          }
        }
      }
      if (tipo === "nova") {
        const desde = cfg.novas_desde ? Date.parse(cfg.novas_desde) : NaN;
        const limite = Date.now() - 3 * 86_400_000; // só tarefas realmente recentes
        if (!Number.isNaN(desde)) {
          const novas = tarefas.filter((t) => {
            const vista = Date.parse(String(t.primeira_vez_vista_em || ""));
            return avisavel(t) && vista > desde && vista > limite;
          });
          for (const c of alvo) {
            const lista = novas.filter((t) => pertenceA(t, c));
            if (!lista.length) continue;
            envios.push({
              tipo, chave: `nova:${c.id}:${crypto.randomUUID()}`, colaborador_id: c.id,
              destino: telefoneEnvio(c.whatsapp) || "", grupo: false,
              mensagem: mensagemNovas(c.nome || "", lista, link), tarefa_ids: lista.map((t) => t.id), data_ref: hoje,
            });
          }
        }
      }
      return envios;
    };

    // ── prévia: o que sairia agora (nada é enviado nem registrado) ──
    if (acao === "previa") {
      const tipo = String(body?.tipo || "manha") as Tipo;
      if (!["manha", "amanha", "gestor", "nova"].includes(tipo)) return json({ error: "Tipo inválido." }, 400);
      const envios = await montar(tipo, { soColab: body?.colaborador_id || null, comIa: false });
      return json({
        ok: true, hoje, hora, dia_util: ehDiaUtil(hoje, feriados),
        envios: envios.map((e) => ({
          colaborador: colabs.find((c) => c.id === e.colaborador_id)?.nome || (e.grupo ? cfg.gestor_grupo_nome || "Grupo" : null),
          destino: e.destino || null, mensagem: e.mensagem, tarefas: e.tarefa_ids.length,
        })),
      });
    }

    // ── teste: manda a mensagem de um colaborador só para o telefone de teste ──
    if (acao === "testar") {
      const tel = telefoneEnvio(cfg.telefone_teste);
      if (!tel) return json({ error: "Cadastre o telefone de teste nas configurações." }, 400);
      const tipo = String(body?.tipo || "manha") as Tipo;
      const envios = await montar(tipo, { soColab: body?.colaborador_id || null, comIa: true });
      const e = envios[0];
      if (!e) return json({ ok: false, motivo: "Nada a avisar para este colaborador agora." });
      const r = await registrarEEnviar(sb, {
        ...e, tipo: "teste", chave: `teste:${crypto.randomUUID()}`, destino: tel, grupo: false,
        mensagem: `🧪 TESTE (${e.tipo}${e.colaborador_id ? ` – ${colabs.find((c) => c.id === e.colaborador_id)?.nome}` : ""})\n\n${e.mensagem}`,
      }, true, userId);
      return json(r);
    }

    if (acao !== "tick" && acao !== "executar") return json({ error: "Ação inválida." }, 400);

    // ── tick: decide o que está na hora ──
    if (!cfg.ativo) return json({ ok: true, pulado: "avisos desligados" });
    if (!ehDiaUtil(hoje, feriados)) return json({ ok: true, pulado: "fim de semana ou feriado", hoje });

    const devidos: Tipo[] = [];
    if (horarioDevido(hora, cfg.hora_manha) && (cfg.aviso_hoje || cfg.aviso_atrasada || cfg.aviso_semanal)) devidos.push("manha");
    if (horarioDevido(hora, cfg.hora_tarde) && cfg.aviso_amanha) devidos.push("amanha");
    if (diaDaSemana(hoje) === 5 && horarioDevido(hora, cfg.hora_gestor) && cfg.aviso_gestor) devidos.push("gestor");
    if (cfg.aviso_nova && hora >= cfg.novas_inicio && hora < cfg.novas_fim) devidos.push("nova");
    if (!devidos.length) return json({ ok: true, pulado: "nada na hora", hora });

    const modoTeste = !!cfg.modo_teste;
    const telTeste = telefoneEnvio(cfg.telefone_teste);
    if (modoTeste && !telTeste) return json({ ok: false, erro: "Modo teste ligado sem telefone de teste." });

    // Sem WhatsApp conectado não registra nada: o próximo tick tenta de novo.
    if (!(await instanciaConectada(false))) return json({ ok: false, erro: "WhatsApp do Escritório desconectado." });

    const resultado: Record<string, { enviados: number; erros: number; pulados: number }> = {};
    for (const tipo of devidos) {
      const r = { enviados: 0, erros: 0, pulados: 0 };
      resultado[tipo] = r;
      // Chaves já usadas hoje: não monta (nem chama a IA) de novo para quem já recebeu.
      const { data: jaHoje } = await sb.from("notificacoes_tarefas").select("chave").eq("data_ref", hoje).eq("tipo", tipo);
      const jaEnviadas = new Set(((jaHoje || []) as any[]).map((x) => x.chave));
      const envios = await montar(tipo, { comIa: tipo === "manha", jaEnviadas, sufixo: modoTeste ? ":teste" : "" });
      for (const e0 of envios) {
        const c = colabs.find((x) => x.id === e0.colaborador_id) as ColaboradorAviso | undefined;
        if (!e0.grupo && c && c.receber_alertas === false) { r.pulados++; continue; }
        let e = e0;
        if (modoTeste) {
          e = {
            ...e0, chave: `${e0.chave}:teste`, destino: telTeste!, grupo: false,
            mensagem: `🧪 TESTE – seria enviado para ${c?.nome || cfg.gestor_grupo_nome || "o grupo"}\n\n${e0.mensagem}`,
          };
        }
        if (!e.destino) { r.pulados++; continue; }
        if (e.grupo && !(await instanciaConectada(true))) { r.erros++; continue; }

        if (tipo === "nova" && c) {
          // Trava por tarefa: só entram as que ainda não foram avisadas a esta pessoa.
          const { data: travadas } = await sb.from("notificacoes_tarefas_novas")
            .upsert(e.tarefa_ids.map((id) => ({ tarefa_id: id, colaborador_id: c.id })), {
              onConflict: "tarefa_id,colaborador_id", ignoreDuplicates: true,
            })
            .select("tarefa_id");
          const ids = new Set(((travadas || []) as any[]).map((x) => x.tarefa_id));
          if (!ids.size) { r.pulados++; continue; }
          if (ids.size !== e.tarefa_ids.length) {
            const lista = tarefas.filter((t) => ids.has(t.id));
            const msg = mensagemNovas(c.nome || "", lista, link);
            e = { ...e, tarefa_ids: [...ids], mensagem: modoTeste ? `🧪 TESTE – seria enviado para ${c.nome}\n\n${msg}` : msg };
          }
        }

        const res = await registrarEEnviar(sb, e, modoTeste, null);
        if (res.duplicado) r.pulados++;
        else if (res.ok) r.enviados++;
        else r.erros++;
        if (tipo === "nova" && res.id) {
          await sb.from("notificacoes_tarefas_novas").update({ notificacao_id: res.id })
            .in("tarefa_id", e.tarefa_ids).eq("colaborador_id", e.colaborador_id);
        }
        if (!res.duplicado) await esperar(1500); // ritmo humano: evita bloqueio do número
      }
    }
    console.log("[tarefas-avisos]", hoje, hora, JSON.stringify(resultado));
    return json({ ok: true, hoje, hora, modo_teste: modoTeste, resultado });
  } catch (e) {
    console.error("[tarefas-avisos]", e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});

/** Registra com chave única ANTES de enviar (duplicado = não envia) e grava o resultado. */
async function registrarEEnviar(
  sb: any, e: Envio, modoTeste: boolean, userId: string | null,
): Promise<{ ok: boolean; duplicado?: boolean; id?: string; erro?: string }> {
  const { data: reg, error } = await sb.from("notificacoes_tarefas").insert({
    chave: e.chave, tipo: e.tipo, colaborador_id: e.colaborador_id, destino: e.destino,
    tarefa_id: e.tarefa_ids[0] ?? null, tarefa_ids: e.tarefa_ids, modo_teste: modoTeste,
    mensagem: e.mensagem, status_envio: "pendente", data_ref: e.data_ref, criado_por: userId,
  }).select("id").single();
  if (error) {
    if ((error as any).code === "23505") return { ok: false, duplicado: true };
    return { ok: false, erro: error.message };
  }
  const r = await enviarWhatsApp(e.destino, e.mensagem, e.grupo);
  await sb.from("notificacoes_tarefas").update({
    status_envio: r.ok ? "enviado" : "erro", erro: r.ok ? null : r.erro, enviado_em: r.ok ? new Date().toISOString() : null,
  }).eq("id", reg.id);
  return { ok: r.ok, id: reg.id, erro: r.erro };
}
