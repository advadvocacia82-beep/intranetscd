// Avaliação pública de satisfação de clientes.
// verify_jwt = false: quem responde é o cliente, sem conta na intranet.
// Segurança: só resolve o formulário pelo token longo e aleatório; nunca
// devolve respostas de outros clientes nem dados administrativos; grava
// tudo com service role; valida tipos, tamanhos e obrigatoriedade.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TIPOS = new Set(["estrelas", "sim_nao", "multipla", "texto"]);
const MAX_RESPOSTA_TEXTO = 2000;
const MAX_OPCOES = 20;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function admin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

type Pergunta = {
  id: string;
  ordem: number;
  tipo: string;
  titulo: string;
  obrigatoria: boolean;
  opcoes: unknown;
};

async function carregarFormulario(sb: ReturnType<typeof admin>, token: string) {
  const t = token.toLowerCase();
  const ehToken = t.length >= 20 && /^[a-f0-9]+$/.test(t);
  const ehSlug = /^[a-z0-9-]{3,40}$/.test(t);
  if (!ehToken && !ehSlug) return null;
  const { data } = await sb
    .from("avaliacao_formularios")
    .select("id, titulo, descricao, cor_primaria, ativo, publicado")
    .eq(ehToken ? "token_publico" : "slug", t)
    .maybeSingle();
  if (!data || !data.ativo || !data.publicado) return null;
  return data;
}

async function carregarPerguntas(sb: ReturnType<typeof admin>, formularioId: string) {
  const { data } = await sb
    .from("avaliacao_perguntas")
    .select("id, ordem, tipo, titulo, obrigatoria, opcoes")
    .eq("formulario_id", formularioId)
    .order("ordem", { ascending: true });
  return (data ?? []) as Pergunta[];
}

async function carregarConfig(sb: ReturnType<typeof admin>) {
  const { data } = await sb.from("avaliacao_config").select("*").eq("id", true).maybeSingle();
  return {
    nome_empresa: data?.nome_empresa ?? "SCD Advocacia",
    logo_url: data?.logo_url ?? null,
    google_review_url: data?.google_review_url ?? null,
    mensagem_agradecimento:
      data?.mensagem_agradecimento ??
      "Obrigado por compartilhar sua experiência! Sua opinião nos ajuda a melhorar continuamente.",
  };
}

function validarRespostas(perguntas: Pergunta[], respostas: Record<string, unknown>) {
  const limpas: Record<string, string | number> = {};
  const notas: number[] = [];

  for (const p of perguntas) {
    const bruta = respostas?.[p.id];
    const vazia = bruta === undefined || bruta === null || bruta === "";

    if (vazia) {
      if (p.obrigatoria) return { erro: `A pergunta "${p.titulo}" é obrigatória.` };
      continue;
    }

    if (p.tipo === "estrelas") {
      const n = Number(bruta);
      if (!Number.isInteger(n) || n < 1 || n > 5) {
        return { erro: `A avaliação de "${p.titulo}" deve ser de 1 a 5 estrelas.` };
      }
      limpas[p.id] = n;
      notas.push(n);
    } else if (p.tipo === "sim_nao") {
      const v = String(bruta);
      if (!["sim", "nao", "parcialmente"].includes(v)) {
        return { erro: `Resposta inválida para "${p.titulo}".` };
      }
      limpas[p.id] = v;
    } else if (p.tipo === "multipla") {
      const opcoes = Array.isArray(p.opcoes) ? p.opcoes.map(String).slice(0, MAX_OPCOES) : [];
      const v = String(bruta);
      if (!opcoes.includes(v)) {
        return { erro: `Escolha uma opção válida para "${p.titulo}".` };
      }
      limpas[p.id] = v;
    } else if (p.tipo === "texto") {
      const v = String(bruta).trim();
      if (v.length > MAX_RESPOSTA_TEXTO) {
        return { erro: `O texto de "${p.titulo}" passa do limite de ${MAX_RESPOSTA_TEXTO} caracteres.` };
      }
      if (v) limpas[p.id] = v;
    } else {
      return { erro: "Tipo de pergunta desconhecido." };
    }
  }

  // Rejeita respostas para perguntas que não existem no formulário.
  for (const chave of Object.keys(respostas ?? {})) {
    if (!perguntas.some((p) => p.id === chave)) {
      return { erro: "Resposta enviada para pergunta inexistente." };
    }
  }

  const notaMedia = notas.length
    ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 100) / 100
    : null;

  return { limpas, notaMedia };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const sb = admin();
  const url = new URL(req.url);

  try {
    if (req.method === "GET") {
      const token = url.searchParams.get("token") ?? "";
      const form = await carregarFormulario(sb, token);
      if (!form) return json({ erro: "Avaliação não encontrada ou indisponível." }, 404);

      const [perguntas, config] = await Promise.all([
        carregarPerguntas(sb, form.id),
        carregarConfig(sb),
      ]);

      await sb.from("avaliacao_eventos").insert({ formulario_id: form.id, tipo: "visualizacao" });

      return json({
        formulario: {
          titulo: form.titulo,
          descricao: form.descricao,
          cor_primaria: form.cor_primaria,
        },
        perguntas: perguntas.map((p) => ({
          id: p.id,
          tipo: p.tipo,
          titulo: p.titulo,
          obrigatoria: p.obrigatoria,
          opcoes: Array.isArray(p.opcoes) ? p.opcoes : [],
        })),
        config,
      });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") return json({ erro: "Pedido inválido." }, 400);

      const token = String(body.token ?? "");
      const form = await carregarFormulario(sb, token);
      if (!form) return json({ erro: "Avaliação não encontrada ou indisponível." }, 404);

      if (body.acao === "evento") {
        if (body.tipo !== "google_click") return json({ erro: "Evento inválido." }, 400);
        await sb.from("avaliacao_eventos").insert({ formulario_id: form.id, tipo: "google_click" });
        return json({ ok: true });
      }

      if (body.acao === "responder") {
        const perguntas = await carregarPerguntas(sb, form.id);
        if (!perguntas.length) return json({ erro: "Este formulário ainda não tem perguntas." }, 400);

        const respostas = (body.respostas ?? {}) as Record<string, unknown>;
        if (typeof respostas !== "object" || Array.isArray(respostas)) {
          return json({ erro: "Respostas inválidas." }, 400);
        }
        if (JSON.stringify(respostas).length > 50_000) {
          return json({ erro: "Respostas acima do tamanho permitido." }, 400);
        }

        const nome = String(body.nome ?? "").trim().replace(/\s+/g, " ");
        if (nome.length < 3 || nome.length > 120) {
          return json({ erro: "Informe seu nome completo (entre 3 e 120 caracteres)." }, 400);
        }

        const resultado = validarRespostas(perguntas, respostas);
        if ("erro" in resultado) return json({ erro: resultado.erro }, 400);

        const { error } = await sb.from("avaliacao_respostas").insert({
          formulario_id: form.id,
          nome_cliente: nome,
          nota_media: resultado.notaMedia,
          respostas: resultado.limpas,
        });
        if (error) {
          console.error("avaliacao-publica insert:", error);
          return json({ erro: "Não foi possível registrar sua avaliação. Tente novamente." }, 500);
        }

        const config = await carregarConfig(sb);
        return json({ ok: true, config });
      }

      return json({ erro: "Ação inválida." }, 400);
    }

    return json({ erro: "Método não permitido." }, 405);
  } catch (e) {
    console.error("avaliacao-publica erro:", e);
    return json({ erro: "Erro inesperado. Tente novamente." }, 500);
  }
});
