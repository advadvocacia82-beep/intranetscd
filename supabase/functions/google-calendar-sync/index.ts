import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { AGENDA_TZ, normalizarInstante, paredeFortaleza, isoBanco } from "../_shared/agendaTz.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;

/** Fuso oficial do escritório. */
const TZ = AGENDA_TZ;
const OFFSET = "-03:00";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// Agenda GLOBAL do escritório: usa o token do próprio usuário quando existir;
// caso contrário cai para qualquer conexão Google do escritório (token compartilhado).
async function getValidToken(userId: string, adminClient: any) {
  let tokenRow: any = null;

  const { data: own } = await adminClient
    .from("google_calendar_tokens")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  tokenRow = own;

  if (!tokenRow) {
    const { data: shared } = await adminClient
      .from("google_calendar_tokens")
      .select("*")
      .not("refresh_token", "is", null)
      .order("updated_at", { ascending: false, nullsFirst: false })
      .limit(1);
    tokenRow = shared?.[0] || null;
  }

  if (!tokenRow) return null;

  if (new Date(tokenRow.expires_at) < new Date(Date.now() + 5 * 60 * 1000)) {
    if (!tokenRow.refresh_token) {
      console.error("[agenda] token expirado sem refresh_token para", tokenRow.user_id);
      return null;
    }
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        refresh_token: tokenRow.refresh_token,
        grant_type: "refresh_token",
      }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      console.error("[agenda] refresh do token falhou:", JSON.stringify(data));
      return null;
    }

    const expiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString();
    await adminClient
      .from("google_calendar_tokens")
      .update({ access_token: data.access_token, expires_at: expiresAt })
      .eq("user_id", tokenRow.user_id);

    return data.access_token;
  }

  return tokenRow.access_token;
}

async function gcalFetch(accessToken: string, path: string, options: any = {}) {
  const res = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) {
    console.error(`[agenda] Google ${res.status} ${path}: ${text.slice(0, 400)}`);
    return { ok: false, status: res.status, data };
  }
  return { ok: true, status: res.status, data };
}

/**
 * Fim válido do evento: usa o fim informado quando ele for posterior ao início
 * (respeitando exatamente a duração escolhida, inclusive 2h ou virada de dia).
 * Caso contrário, aplica 1h de duração padrão.
 */
const fimPadrao = (inicio: string, fim?: string | null) => {
  const ini = normalizarInstante(inicio);
  if (fim) {
    const f = normalizarInstante(fim);
    if (f.getTime() > ini.getTime()) return f.toISOString();
  }
  return new Date(ini.getTime() + 60 * 60 * 1000).toISOString();
};

const tituloEvento = (a: { titulo?: string | null; tipo_atendimento?: string | null; cliente_nome?: string | null }) =>
  a.titulo?.trim() ||
  `${a.tipo_atendimento ? `${a.tipo_atendimento} - ` : ""}${a.cliente_nome || "Atendimento"}`;

const descricaoEvento = (a: any) =>
  [
    a.cliente_telefone ? `Tel: ${a.cliente_telefone}` : null,
    a.descricao,
    a.observacoes,
  ].filter(Boolean).join("\n") || undefined;

const emails = (lista?: unknown): string[] =>
  Array.isArray(lista)
    ? (lista as string[]).map((e) => String(e).trim().toLowerCase()).filter((e) => /.+@.+\..+/.test(e))
    : [];

const extrairMeet = (ev: any): string | null =>
  ev?.hangoutLink ||
  ev?.conferenceData?.entryPoints?.find((p: any) => p.entryPointType === "video")?.uri ||
  null;

/** Corpo do evento do Google a partir dos dados do agendamento. */
function corpoEvento(a: any, criarMeet: boolean) {
  const inicio = a.data_hora;
  const fim = fimPadrao(inicio, a.data_hora_fim);
  const convidados = emails(a.participantes);
  const lembretes = Array.isArray(a.lembretes_minutos) ? a.lembretes_minutos.filter((m: any) => Number.isFinite(m)) : [];

  const inicioEnviado = paredeFortaleza(inicio);
  const fimEnviado = paredeFortaleza(fim);
  console.log("[agenda] horario original:", inicio, "| fim original:", a.data_hora_fim ?? "(vazio)",
    "| enviado ao Google:", inicioEnviado, "->", fimEnviado,
    "| fuso:", TZ,
    "| duracao(min):", Math.round((normalizarInstante(fim).getTime() - normalizarInstante(inicio).getTime()) / 60000));

  const body: any = {
    summary: tituloEvento(a),
    description: descricaoEvento(a),
    location: a.local || undefined,
    start: { dateTime: inicioEnviado, timeZone: TZ },
    end: { dateTime: fimEnviado, timeZone: TZ },
  };
  if (convidados.length) body.attendees = convidados.map((email) => ({ email }));
  if (lembretes.length) {
    body.reminders = { useDefault: false, overrides: lembretes.map((minutes: number) => ({ method: "popup", minutes })) };
  }
  if (criarMeet) {
    body.conferenceData = {
      createRequest: {
        requestId: `scd-${a.id || crypto.randomUUID()}`,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }
  return body;
}

/** Agendamentos que se sobrepõem ao horário informado (aviso, não bloqueio). */
async function conflitos(adminClient: any, inicio: string, fim: string, ignorarId?: string) {
  const { data } = await adminClient
    .from("agendamentos")
    .select("id, cliente_nome, data_hora, data_hora_fim")
    .neq("status", "cancelado")
    .lt("data_hora", fim)
    .gte("data_hora", new Date(new Date(inicio).getTime() - 12 * 60 * 60 * 1000).toISOString());
  return (data || []).filter((e: any) => {
    if (ignorarId && e.id === ignorarId) return false;
    const eIni = new Date(e.data_hora).getTime();
    const eFim = new Date(fimPadrao(e.data_hora, e.data_hora_fim)).getTime();
    return eIni < new Date(fim).getTime() && eFim > new Date(inicio).getTime();
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);

    const token = authHeader.replace("Bearer ", "");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const isServiceRole = token === serviceRoleKey;

    const adminClient = createClient(Deno.env.get("SUPABASE_URL")!, serviceRoleKey);

    if (isServiceRole) {
      const body = JSON.parse(await req.text());
      if (!body.userId) return json({ error: "userId required in body for service role calls" }, 400);
      return await handleAction(body, body.userId, adminClient, adminClient);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims) return json({ error: "Unauthorized" }, 401);

    const body = await req.json();
    return await handleAction(body, claimsData.claims.sub as string, supabase, adminClient);
  } catch (err) {
    console.error("google-calendar-sync error:", err);
    return json({ error: (err as Error).message }, 500);
  }
});

async function handleAction(body: any, userId: string, _supabase: any, adminClient: any) {
  const action = body.action;

  // ─── LIST: agenda local + Google, com retorno das alterações feitas no Google ───
  if (action === "list") {
    const { timeMin, timeMax } = body;
    const accessToken = await getValidToken(userId, adminClient);

    let query = adminClient.from("agendamentos").select("*");
    if (timeMin) query = query.gte("data_hora", timeMin);
    if (timeMax) query = query.lte("data_hora", timeMax);
    const { data: localEvents } = await query.order("data_hora", { ascending: true });

    let googleItems: any[] = [];
    if (accessToken) {
      const params = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", maxResults: "250" });
      if (timeMin) params.set("timeMin", timeMin);
      if (timeMax) params.set("timeMax", timeMax);
      const r = await gcalFetch(accessToken, `/calendars/primary/events?${params}`);
      googleItems = r.ok ? (r.data.items || []) : [];
    }

    // Google → Intranet: reflete alterações e cancelamentos nos registros já vinculados
    const porGoogleId = new Map<string, any>();
    for (const e of localEvents || []) if (e.google_event_id) porGoogleId.set(e.google_event_id, e);

    // Evento movido no Google pode ter saído da janela consultada: busca pelo google_event_id
    const idsGoogle = googleItems.map((e: any) => e.id).filter((id: string) => id && !porGoogleId.has(id));
    if (idsGoogle.length) {
      const { data: vinculados } = await adminClient
        .from("agendamentos").select("*").in("google_event_id", idsGoogle);
      for (const e of vinculados || []) porGoogleId.set(e.google_event_id, e);
    }

    const atualizados: any[] = [];
    for (const ev of googleItems) {
      const local = porGoogleId.get(ev.id);
      if (!local) continue;
      const remotoEm = ev.updated ? new Date(ev.updated).getTime() : 0;
      const conhecidoEm = local.google_updated_at ? new Date(local.google_updated_at).getTime() : 0;
      if (remotoEm <= conhecidoEm) continue;

      const inicioGoogle = ev.start?.dateTime || ev.start?.date;
      const fimGoogle = ev.end?.dateTime || ev.end?.date;
      console.log("[agenda] Google -> intranet", ev.id, "| retornado pelo Google:", inicioGoogle, "->", fimGoogle,
        "| fuso do evento:", ev.start?.timeZone || TZ, "| atualizado em:", ev.updated);

      const patch: any = {
        titulo: ev.summary ?? local.titulo,
        descricao: ev.description ?? local.descricao,
        local: ev.location ?? local.local,
        participantes: Array.isArray(ev.attendees)
          ? emails(ev.attendees.map((p: any) => p.email))
          : local.participantes,
        lembretes_minutos: Array.isArray(ev.reminders?.overrides)
          ? ev.reminders.overrides.map((r: any) => r.minutes).filter((m: any) => Number.isFinite(m))
          : local.lembretes_minutos,
        data_hora: inicioGoogle ? isoBanco(inicioGoogle) : local.data_hora,
        data_hora_fim: fimGoogle ? isoBanco(fimGoogle) : local.data_hora_fim,
        meet_link: extrairMeet(ev) ?? local.meet_link,
        google_html_link: ev.htmlLink ?? local.google_html_link,
        google_updated_at: ev.updated ?? new Date().toISOString(),
      };
      if (ev.status === "cancelled") patch.status = "cancelado";

      const { data: novo } = await adminClient
        .from("agendamentos").update(patch).eq("id", local.id).select().maybeSingle();
      if (novo) { atualizados.push(novo); porGoogleId.set(ev.id, novo); }
    }

    const locaisFinais = (localEvents || []).map((e: any) => {
      const at = atualizados.find((a) => a.id === e.id);
      return at || e;
    });

    const rastreados = new Set(locaisFinais.filter((e: any) => e.google_event_id).map((e: any) => e.google_event_id));
    const somenteGoogle = googleItems
      .filter((e: any) => e.status !== "cancelled" && !rastreados.has(e.id))
      .map((e: any) => ({
        id: `gcal_${e.id}`,
        google_event_id: e.id,
        cliente_nome: e.summary || "Sem título",
        titulo: e.summary || null,
        tipo_atendimento: null,
        cliente_telefone: null,
        data_hora: e.start?.dateTime || e.start?.date,
        data_hora_fim: e.end?.dateTime || e.end?.date,
        observacoes: e.description || null,
        local: e.location || null,
        meet_link: extrairMeet(e),
        google_html_link: e.htmlLink || null,
        participantes: (e.attendees || []).map((a: any) => a.email).filter(Boolean),
        origem: "google",
        status: "confirmado",
      }));

    return json({
      events: [...locaisFinais, ...somenteGoogle],
      google_connected: !!accessToken,
      sincronizados_do_google: atualizados.length,
    });
  }

  // ─── CREATE: cria na intranet + Google Calendar (Meet opcional), sem duplicar ───
  if (action === "create") {
    const {
      cliente_nome, cliente_telefone, tipo_atendimento, data_hora, data_hora_fim,
      observacoes, origem, titulo, descricao, local, participantes, lembretes_minutos, gerar_meet,
    } = body;

    if (!data_hora) return json({ error: "Informe a data e a hora do agendamento" }, 400);
    const inicio = isoBanco(data_hora);
    const fim = fimPadrao(inicio, data_hora_fim ? isoBanco(data_hora_fim) : null);

    // Trava anti-duplicidade: mesmo cliente, mesmo horário, ainda ativo
    const { data: jaExiste } = await adminClient
      .from("agendamentos")
      .select("*")
      .eq("data_hora", inicio)
      .eq("cliente_nome", cliente_nome ?? "")
      .neq("status", "cancelado")
      .maybeSingle();
    if (jaExiste) return json({ ...jaExiste, duplicado_evitado: true });

    const { data: criado, error } = await adminClient.from("agendamentos").insert({
      user_id: userId,
      cliente_nome,
      cliente_telefone: cliente_telefone || null,
      tipo_atendimento: tipo_atendimento || null,
      data_hora: inicio,
      data_hora_fim: fim,
      observacoes: observacoes || null,
      titulo: titulo || null,
      descricao: descricao || null,
      local: local || null,
      participantes: emails(participantes),
      lembretes_minutos: Array.isArray(lembretes_minutos) ? lembretes_minutos : [],
      gerar_meet: !!gerar_meet,
      origem: origem || "intranet",
    }).select().single();
    if (error) throw error;

    let atual = criado;
    const accessToken = await getValidToken(userId, adminClient);
    let avisoGoogle: string | null = null;

    if (accessToken) {
      const r = await gcalFetch(
        accessToken,
        `/calendars/primary/events?conferenceDataVersion=1&sendUpdates=${emails(participantes).length ? "all" : "none"}`,
        { method: "POST", body: JSON.stringify(corpoEvento(criado, !!gerar_meet)) },
      );
      if (r.ok && r.data.id) {
        const { data: comGoogle } = await adminClient.from("agendamentos").update({
          google_event_id: r.data.id,
          meet_link: extrairMeet(r.data),
          google_html_link: r.data.htmlLink || null,
          google_updated_at: r.data.updated || new Date().toISOString(),
        }).eq("id", criado.id).select().single();
        atual = comGoogle || criado;
        if (gerar_meet && !atual.meet_link) {
          avisoGoogle = "O evento foi criado, mas o Google não devolveu o link do Meet. Abra o evento no Google para gerar o link.";
        }
      } else {
        avisoGoogle = "O agendamento foi salvo na intranet, mas o Google Calendar recusou a criação do evento.";
      }
    } else {
      avisoGoogle = "Google Calendar não conectado: o agendamento ficou somente na intranet.";
    }

    return json({ ...atual, aviso: avisoGoogle, conflitos: await conflitos(adminClient, inicio, fim, criado.id) });
  }

  // ─── UPDATE: atualiza o MESMO evento no Google (sem duplicar) ───
  if (action === "update") {
    const { id } = body;
    const { data: existing } = await adminClient.from("agendamentos").select("*").eq("id", id).maybeSingle();
    if (!existing) return json({ error: "Not found" }, 404);

    const campos = [
      "cliente_nome", "cliente_telefone", "tipo_atendimento", "data_hora", "data_hora_fim",
      "observacoes", "status", "titulo", "descricao", "local", "participantes", "lembretes_minutos", "gerar_meet",
    ];
    const updateData: any = {};
    for (const c of campos) if (body[c] !== undefined) updateData[c] = body[c];
    if (updateData.participantes) updateData.participantes = emails(updateData.participantes);
    if (updateData.data_hora) updateData.data_hora = isoBanco(updateData.data_hora);
    if (updateData.data_hora_fim) updateData.data_hora_fim = isoBanco(updateData.data_hora_fim);

    // Sincronização automática nunca sobrescreve edição mais recente feita no Google.
    if (body.automatico === true && existing.google_updated_at) {
      const remoto = new Date(existing.google_updated_at).getTime();
      const localEm = new Date(existing.updated_at || existing.created_at || 0).getTime();
      if (remoto > localEm) {
        console.log("[agenda] sincronizacao automatica ignorada: versao do Google e mais recente", id);
        return json({ ...existing, aviso: "A versão do Google Calendar é mais recente e foi mantida." });
      }
    }

    const alvo = { ...existing, ...updateData };
    alvo.data_hora_fim = fimPadrao(alvo.data_hora, alvo.data_hora_fim);
    updateData.data_hora_fim = alvo.data_hora_fim;

    const accessToken = await getValidToken(userId, adminClient);
    let avisoGoogle: string | null = null;

    if (accessToken) {
      const criarMeet = !!alvo.gerar_meet && !existing.meet_link;
      const sendUpdates = emails(alvo.participantes).length ? "all" : "none";

      if (existing.google_event_id) {
        const corpo: any = corpoEvento(alvo, criarMeet);
        if (alvo.status === "cancelado") corpo.status = "cancelled";
        const r = await gcalFetch(
          accessToken,
          `/calendars/primary/events/${existing.google_event_id}?conferenceDataVersion=1&sendUpdates=${sendUpdates}`,
          { method: "PATCH", body: JSON.stringify(corpo) },
        );
        if (r.ok) {
          updateData.meet_link = extrairMeet(r.data) ?? existing.meet_link;
          updateData.google_html_link = r.data.htmlLink ?? existing.google_html_link;
          updateData.google_updated_at = r.data.updated || new Date().toISOString();
        } else {
          avisoGoogle = "A alteração foi salva na intranet, mas o Google Calendar não aceitou a atualização.";
        }
      } else {
        const r = await gcalFetch(
          accessToken,
          `/calendars/primary/events?conferenceDataVersion=1&sendUpdates=${sendUpdates}`,
          { method: "POST", body: JSON.stringify(corpoEvento(alvo, !!alvo.gerar_meet)) },
        );
        if (r.ok && r.data.id) {
          updateData.google_event_id = r.data.id;
          updateData.meet_link = extrairMeet(r.data);
          updateData.google_html_link = r.data.htmlLink || null;
          updateData.google_updated_at = r.data.updated || new Date().toISOString();
        } else {
          avisoGoogle = "Não foi possível criar o evento no Google Calendar agora.";
        }
      }
    }

    const { data, error } = await adminClient.from("agendamentos").update(updateData).eq("id", id).select().single();
    if (error) throw error;

    return json({
      ...data,
      aviso: avisoGoogle,
      conflitos: data.status === "cancelado" ? [] : await conflitos(adminClient, data.data_hora, fimPadrao(data.data_hora, data.data_hora_fim), id),
    });
  }

  // ─── DELETE: cancela na intranet e no Google, avisando os convidados ───
  if (action === "delete") {
    const { id } = body;
    const { data: existing } = await adminClient.from("agendamentos").select("*").eq("id", id).maybeSingle();
    if (!existing) return json({ error: "Not found" }, 404);

    let avisoGoogle: string | null = null;
    if (existing.google_event_id) {
      const accessToken = await getValidToken(userId, adminClient);
      if (accessToken) {
        const r = await gcalFetch(
          accessToken,
          `/calendars/primary/events/${existing.google_event_id}?sendUpdates=all`,
          { method: "DELETE" },
        );
        // 404/410 = já não existe no Google; segue o cancelamento local
        if (!r.ok && ![404, 410].includes(r.status)) {
          avisoGoogle = "O agendamento foi cancelado na intranet, mas o Google Calendar não confirmou a exclusão.";
        }
      }
    }

    const { error } = await adminClient.from("agendamentos")
      .update({ status: "cancelado", google_updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw error;

    return json({ success: true, aviso: avisoGoogle });
  }

  // ─── AVAILABLE-SLOTS: horários livres (fuso America/Fortaleza) ───
  if (action === "available-slots") {
    const { date } = body;
    const dayStart = `${date}T08:00:00${OFFSET}`;
    const dayEnd = `${date}T18:00:00${OFFSET}`;

    const dayOfWeek = new Date(`${date}T12:00:00${OFFSET}`).getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return json({ slots: [], message: "Fim de semana" });
    }

    const { data: localEvents } = await adminClient
      .from("agendamentos")
      .select("data_hora, data_hora_fim")
      .neq("status", "cancelado")
      .gte("data_hora", dayStart)
      .lte("data_hora", dayEnd);

    const busySlots: { start: Date; end: Date }[] = (localEvents || []).map((e: any) => ({
      start: new Date(e.data_hora),
      end: new Date(fimPadrao(e.data_hora, e.data_hora_fim)),
    }));

    const accessToken = await getValidToken(userId, adminClient);
    if (accessToken) {
      const params = new URLSearchParams({ timeMin: dayStart, timeMax: dayEnd, singleEvents: "true" });
      const r = await gcalFetch(accessToken, `/calendars/primary/events?${params}`);
      for (const e of (r.ok ? r.data.items || [] : [])) {
        if (e.status === "cancelled") continue;
        busySlots.push({
          start: new Date(e.start?.dateTime || e.start?.date),
          end: new Date(e.end?.dateTime || e.end?.date),
        });
      }
    }

    const slots: string[] = [];
    for (let h = 8; h < 18; h++) {
      const slotStart = new Date(`${date}T${String(h).padStart(2, "0")}:00:00${OFFSET}`);
      const slotEnd = new Date(slotStart.getTime() + 60 * 60 * 1000);
      if (!busySlots.some((b) => slotStart < b.end && slotEnd > b.start)) {
        slots.push(`${String(h).padStart(2, "0")}:00`);
      }
    }

    return json({ slots, date });
  }

  return json({ error: "Invalid action" }, 400);
}
