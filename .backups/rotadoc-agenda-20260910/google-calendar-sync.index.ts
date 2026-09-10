import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;

// Agenda GLOBAL do escritório: usa o token do próprio usuário quando existir;
// caso contrário cai para qualquer conexão Google do escritório (token compartilhado),
// para que todos vejam a mesma agenda sem precisar conectar individualmente.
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

  // Check if token is expired (with 5min buffer)
  if (new Date(tokenRow.expires_at) < new Date(Date.now() + 5 * 60 * 1000)) {
    // Refresh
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
    if (data.error) {
      console.error("Token refresh failed:", data);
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
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const isServiceRole = token === serviceRoleKey;

    let userId: string;

    if (isServiceRole) {
      // Called from another edge function with service role — userId must be in body
      const bodyText = await req.text();
      const body = JSON.parse(bodyText);
      if (!body.userId) {
        return new Response(JSON.stringify({ error: "userId required in body for service role calls" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      userId = body.userId;

      // Use admin client for all operations
      const adminClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        serviceRoleKey
      );

      return await handleAction(body, userId, adminClient, adminClient);
    } else {
      // Called from frontend with user JWT
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } }
      );

      const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims(token);
      if (claimsErr || !claimsData?.claims) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      userId = claimsData.claims.sub as string;

      const adminClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        serviceRoleKey
      );

      const body = await req.json();
      return await handleAction(body, userId, supabase, adminClient);
    }

  } catch (err) {
    console.error("google-calendar-sync error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function handleAction(body: any, userId: string, supabase: any, adminClient: any) {
  const action = body.action;

  // ─── LIST: Fetch Google Calendar events ───
  if (action === "list") {
    const { timeMin, timeMax } = body;
    const accessToken = await getValidToken(userId, adminClient);

    // Agenda global: mostra os agendamentos de todo o escritório
    let query = adminClient.from("agendamentos").select("*");
    if (timeMin) query = query.gte("data_hora", timeMin);
    if (timeMax) query = query.lte("data_hora", timeMax);
    const { data: localEvents } = await query.order("data_hora", { ascending: true });

    let googleEvents: any[] = [];
    if (accessToken) {
      const params = new URLSearchParams({
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
      });
      if (timeMin) params.set("timeMin", timeMin);
      if (timeMax) params.set("timeMax", timeMax);

      const gcalData = await gcalFetch(accessToken, `/calendars/primary/events?${params}`);
      if (gcalData.items) {
        googleEvents = gcalData.items
          .filter((e: any) => e.status !== "cancelled")
          .map((e: any) => ({
            id: `gcal_${e.id}`,
            google_event_id: e.id,
            cliente_nome: e.summary || "Sem título",
            tipo_atendimento: null,
            cliente_telefone: null,
            data_hora: e.start?.dateTime || e.start?.date,
            data_hora_fim: e.end?.dateTime || e.end?.date,
            observacoes: e.description || null,
            local: e.location || null,
            origem: "google",
            status: "confirmado",
          }));
      }
    }

    const trackedGoogleIds = new Set(
      (localEvents || []).filter((e: any) => e.google_event_id).map((e: any) => e.google_event_id)
    );
    const uniqueGoogleEvents = googleEvents.filter(
      (e: any) => !trackedGoogleIds.has(e.google_event_id)
    );

    return new Response(JSON.stringify({
      events: [...(localEvents || []), ...uniqueGoogleEvents],
      google_connected: !!accessToken,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // ─── CREATE: Create event locally + Google Calendar ───
  if (action === "create") {
    const { cliente_nome, cliente_telefone, tipo_atendimento, data_hora, data_hora_fim, observacoes, origem } = body;

    let googleEventId: string | null = null;
    const accessToken = await getValidToken(userId, adminClient);

    if (accessToken) {
      const endTime = data_hora_fim || new Date(new Date(data_hora).getTime() + 60 * 60 * 1000).toISOString();
      const gcalEvent = await gcalFetch(accessToken, "/calendars/primary/events", {
        method: "POST",
        body: JSON.stringify({
          summary: `${tipo_atendimento ? tipo_atendimento + " - " : ""}${cliente_nome}`,
          description: [
            cliente_telefone ? `Tel: ${cliente_telefone}` : null,
            observacoes,
          ].filter(Boolean).join("\n"),
          start: { dateTime: data_hora, timeZone: "America/Sao_Paulo" },
          end: { dateTime: endTime, timeZone: "America/Sao_Paulo" },
        }),
      });
      if (gcalEvent.id) {
        googleEventId = gcalEvent.id;
        console.log("Google Calendar event created:", gcalEvent.id);
      } else {
        console.error("Failed to create Google Calendar event:", JSON.stringify(gcalEvent));
      }
    } else {
      console.log("No Google Calendar access token available for user", userId);
    }

    // Use adminClient for insert to bypass RLS when called from service role
    const { data, error } = await adminClient.from("agendamentos").insert({
      user_id: userId,
      cliente_nome,
      cliente_telefone: cliente_telefone || null,
      tipo_atendimento: tipo_atendimento || null,
      data_hora,
      data_hora_fim: data_hora_fim || null,
      observacoes: observacoes || null,
      google_event_id: googleEventId,
      origem: origem || "intranet",
    }).select().single();

    if (error) throw error;

    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // ─── UPDATE: Update event locally + Google Calendar ───
  if (action === "update") {
    const { id, cliente_nome, cliente_telefone, tipo_atendimento, data_hora, data_hora_fim, observacoes, status } = body;

    const { data: existing } = await adminClient.from("agendamentos").select("*").eq("id", id).maybeSingle();
    if (!existing) {
      return new Response(JSON.stringify({ error: "Not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const accessToken = await getValidToken(userId, adminClient);
    if (accessToken && existing.google_event_id) {
      const endTime = (data_hora_fim || existing.data_hora_fim) ||
        new Date(new Date(data_hora || existing.data_hora).getTime() + 60 * 60 * 1000).toISOString();

      await gcalFetch(accessToken, `/calendars/primary/events/${existing.google_event_id}`, {
        method: "PATCH",
        body: JSON.stringify({
          summary: `${(tipo_atendimento || existing.tipo_atendimento) ? (tipo_atendimento || existing.tipo_atendimento) + " - " : ""}${cliente_nome || existing.cliente_nome}`,
          description: [
            (cliente_telefone || existing.cliente_telefone) ? `Tel: ${cliente_telefone || existing.cliente_telefone}` : null,
            observacoes || existing.observacoes,
          ].filter(Boolean).join("\n"),
          start: { dateTime: data_hora || existing.data_hora, timeZone: "America/Sao_Paulo" },
          end: { dateTime: endTime, timeZone: "America/Sao_Paulo" },
          ...(status === "cancelado" ? { status: "cancelled" } : {}),
        }),
      });
    }

    const updateData: any = {};
    if (cliente_nome) updateData.cliente_nome = cliente_nome;
    if (cliente_telefone !== undefined) updateData.cliente_telefone = cliente_telefone;
    if (tipo_atendimento !== undefined) updateData.tipo_atendimento = tipo_atendimento;
    if (data_hora) updateData.data_hora = data_hora;
    if (data_hora_fim !== undefined) updateData.data_hora_fim = data_hora_fim;
    if (observacoes !== undefined) updateData.observacoes = observacoes;
    if (status) updateData.status = status;

    const { data, error } = await adminClient.from("agendamentos").update(updateData).eq("id", id).select().single();
    if (error) throw error;

    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // ─── DELETE: Cancel event ───
  if (action === "delete") {
    const { id } = body;
    const { data: existing } = await adminClient.from("agendamentos").select("*").eq("id", id).maybeSingle();

    if (existing?.google_event_id) {
      const accessToken = await getValidToken(userId, adminClient);
      if (accessToken) {
        await gcalFetch(accessToken, `/calendars/primary/events/${existing.google_event_id}`, {
          method: "DELETE",
        });
      }
    }

    const { error } = await adminClient.from("agendamentos").update({ status: "cancelado" }).eq("id", id);
    if (error) throw error;

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // ─── AVAILABLE-SLOTS: Get free time slots ───
  if (action === "available-slots") {
    const { date } = body;
    const dayStart = `${date}T08:00:00-03:00`;
    const dayEnd = `${date}T18:00:00-03:00`;

    const dayOfWeek = new Date(date).getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return new Response(JSON.stringify({ slots: [], message: "Fim de semana" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: localEvents } = await adminClient
      .from("agendamentos")
      .select("data_hora, data_hora_fim")
      .neq("status", "cancelado")
      .gte("data_hora", dayStart)
      .lte("data_hora", dayEnd);

    const busySlots: { start: Date; end: Date }[] = (localEvents || []).map((e: any) => ({
      start: new Date(e.data_hora),
      end: new Date(e.data_hora_fim || new Date(new Date(e.data_hora).getTime() + 60 * 60 * 1000)),
    }));

    const accessToken = await getValidToken(userId, adminClient);
    if (accessToken) {
      const params = new URLSearchParams({
        timeMin: dayStart,
        timeMax: dayEnd,
        singleEvents: "true",
      });
      const gcalData = await gcalFetch(accessToken, `/calendars/primary/events?${params}`);
      if (gcalData.items) {
        for (const e of gcalData.items) {
          if (e.status === "cancelled") continue;
          busySlots.push({
            start: new Date(e.start?.dateTime || e.start?.date),
            end: new Date(e.end?.dateTime || e.end?.date),
          });
        }
      }
      console.log("Google Calendar events fetched for slots, busy:", busySlots.length);
    } else {
      console.log("No Google Calendar token for user", userId, "- using only local events");
    }

    const slots: string[] = [];
    for (let h = 8; h < 18; h++) {
      const slotStart = new Date(`${date}T${String(h).padStart(2, "0")}:00:00-03:00`);
      const slotEnd = new Date(slotStart.getTime() + 60 * 60 * 1000);

      const isBusy = busySlots.some((b: any) =>
        slotStart < b.end && slotEnd > b.start
      );

      if (!isBusy) {
        slots.push(`${String(h).padStart(2, "0")}:00`);
      }
    }

    console.log("Available slots for", date, ":", slots);
    return new Response(JSON.stringify({ slots, date }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ error: "Invalid action" }), {
    status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
