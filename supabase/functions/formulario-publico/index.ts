// Formulário público de captação de clientes.
// verify_jwt = false: quem preenche é o cliente, sem conta na intranet.
// Segurança: só resolve o formulário pelo token longo e aleatório; nunca
// devolve respostas nem lista arquivos; grava tudo com service role em bucket
// privado; valida tipo/tamanho de arquivo e o consentimento LGPD.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { aplicarFormularioNoLead } from "../_shared/comercial-formulario.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BUCKET = "formularios-captacao";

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

function formatoPermitido(mime: string, permitidos: string[]) {
  const m = (mime || "").toLowerCase();
  return permitidos.some((f) => {
    const alvo = String(f).toLowerCase();
    return alvo.endsWith("/") ? m.startsWith(alvo) : m === alvo;
  });
}

function limpar(nome: string) {
  return nome.replace(/[^\w.\-() ]+/g, "_").slice(0, 120) || "arquivo";
}

async function carregarConfig(sb: ReturnType<typeof admin>) {
  const { data } = await sb.from("form_config").select("*").eq("id", true).maybeSingle();
  return {
    consentimento_texto: data?.consentimento_texto ?? "",
    formatos_permitidos: (data?.formatos_permitidos ?? []) as string[],
    tamanho_max_mb: data?.tamanho_max_mb ?? 15,
    max_arquivos: data?.max_arquivos ?? 15,
    mensagem_inicial: data?.mensagem_inicial ?? "",
    mensagem_final: data?.mensagem_final ?? "Recebemos suas informações.",
  };
}

async function carregarFormulario(sb: ReturnType<typeof admin>, token: string) {
  if (!token || token.length < 20) return null;
  const { data } = await sb
    .from("form_formularios")
    .select("id, nome, area, descricao, ativo, expira_em")
    .eq("token_publico", token)
    .maybeSingle();
  return data ?? null;
}

function vencido(expiraEm?: string | null) {
  if (!expiraEm) return false;
  const t = new Date(expiraEm).getTime();
  return Number.isFinite(t) && t < Date.now();
}

/** Confere o formato das respostas que possuem regra própria. */
function valorInvalido(tipo: string, valor: unknown): string | null {
  const texto = valor == null ? "" : String(valor).trim();
  if (!texto) return null;
  if (tipo === "cpf" && texto.replace(/\D/g, "").length !== 11) return "CPF incompleto";
  if (tipo === "telefone" && texto.replace(/\D/g, "").length < 10) return "Telefone incompleto";
  if (tipo === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(texto)) return "E-mail inválido";
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const sb = admin();
    const contentType = req.headers.get("content-type") ?? "";

    // ── Envio (multipart) ──────────────────────────────────
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const token = String(form.get("token") ?? "");
      const formulario = await carregarFormulario(sb, token);
      if (!formulario) return json({ error: "Formulário não encontrado." }, 404);
      if (!formulario.ativo) return json({ error: "Este formulário está desativado." }, 403);
      if (vencido(formulario.expira_em)) {
        return json({ error: "O prazo deste link terminou." }, 403);
      }

      if (String(form.get("consentimento")) !== "true") {
        return json({ error: "É necessário aceitar o consentimento." }, 400);
      }

      let respostas: Record<string, unknown> = {};
      try {
        respostas = JSON.parse(String(form.get("respostas") ?? "{}"));
      } catch {
        return json({ error: "Dados inválidos." }, 400);
      }

      const cfg = await carregarConfig(sb);
      const { data: campos } = await sb
        .from("form_campos")
        .select("chave, rotulo, tipo, obrigatorio, condicao_chave, condicao_valores, ativo")
        .eq("formulario_id", formulario.id)
        .eq("ativo", true)
        .order("ordem");

      // Revalidação server-side dos campos obrigatórios visíveis.
      for (const campo of campos ?? []) {
        const cond = Array.isArray(campo.condicao_valores) ? campo.condicao_valores : [];
        if (campo.condicao_chave && cond.length) {
          const atual = respostas[campo.condicao_chave];
          const lista = Array.isArray(atual) ? atual.map(String) : [String(atual ?? "")];
          if (!cond.some((v: string) => lista.includes(v))) continue;
        }
        if (["anexo", "foto", "arquivo"].includes(campo.tipo)) continue;
        const valor = respostas[campo.chave];
        const vazio = valor == null || (Array.isArray(valor) ? valor.length === 0 : String(valor).trim() === "");
        if (campo.obrigatorio && vazio) {
          return json({ error: `Preencha o campo "${campo.rotulo}".` }, 400);
        }
        const problema = valorInvalido(campo.tipo, valor);
        if (problema) return json({ error: `"${campo.rotulo}": ${problema}.` }, 400);
      }

      const arquivos = form.getAll("arquivos").filter((f): f is File => f instanceof File);
      if (arquivos.length > cfg.max_arquivos) {
        return json({ error: `Máximo de ${cfg.max_arquivos} arquivos.` }, 400);
      }
      for (const arq of arquivos) {
        if (!formatoPermitido(arq.type, cfg.formatos_permitidos)) {
          return json({ error: `"${arq.name}": formato não permitido.` }, 400);
        }
        if (arq.size > cfg.tamanho_max_mb * 1024 * 1024) {
          return json({ error: `"${arq.name}": maior que ${cfg.tamanho_max_mb} MB.` }, 400);
        }
      }

      const texto = (chave: string) => {
        const v = respostas[chave];
        return v == null || Array.isArray(v) ? null : String(v).slice(0, 300) || null;
      };

      const { data: resposta, error: insErr } = await sb
        .from("form_respostas")
        .insert({
          formulario_id: formulario.id,
          nome: texto("nome"),
          cpf: texto("cpf"),
          telefone: texto("telefone"),
          cidade: texto("cidade"),
          area: formulario.area,
          assunto: texto("assunto"),
          dados: respostas,
          status: "novo",
          consentimento_aceito: true,
          consentimento_em: new Date().toISOString(),
          consentimento_texto: cfg.consentimento_texto,
          origem_user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
        })
        .select("id")
        .single();
      if (insErr) {
        console.error("[formulario-publico] insert erro:", insErr);
        return json({ error: "Não foi possível registrar o envio." }, 500);
      }

      const enviados: string[] = [];
      for (const [i, arq] of arquivos.entries()) {
        const campoChave = String(form.get(`campo_${i}`) ?? "documentos");
        const path = `${formulario.id}/${resposta.id}/${Date.now()}-${i}-${limpar(arq.name)}`;
        const buf = new Uint8Array(await arq.arrayBuffer());
        const { error: upErr } = await sb.storage
          .from(BUCKET)
          .upload(path, buf, { contentType: arq.type || "application/octet-stream", upsert: false });
        if (upErr) {
          console.error("[formulario-publico] upload erro:", upErr);
          continue;
        }
        await sb.from("form_resposta_arquivos").insert({
          resposta_id: resposta.id,
          campo_chave: campoChave,
          nome: arq.name.slice(0, 200),
          mime: arq.type || null,
          tamanho: arq.size,
          storage_path: path,
        });
        enviados.push(arq.name);
      }

      await sb.from("form_resposta_eventos").insert({
        resposta_id: resposta.id,
        tipo: "recebido",
        para_status: "novo",
        detalhe: `Recebido pelo formulário público com ${enviados.length} documento(s).`,
      });

      // Lead do WhatsApp Comercial: casa pelo telefone e grava as informações para qualificação.
      // Nunca move etapa/status do CRM e nunca derruba o envio do formulário.
      try {
        await aplicarFormularioNoLead(sb, {
          id: resposta.id,
          formulario_id: formulario.id,
          nome: texto("nome"),
          telefone: texto("telefone"),
          cidade: texto("cidade"),
          area: formulario.area,
          assunto: texto("assunto"),
          dados: respostas,
        });
      } catch (e) {
        console.error("[formulario-publico] vínculo com lead falhou (não afeta o envio)", e);
      }

      return json({ ok: true, mensagem_final: cfg.mensagem_final, arquivos: enviados.length });
    }

    // ── Leitura do formulário (JSON) ───────────────────────
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const token = String(body?.token ?? new URL(req.url).searchParams.get("token") ?? "");
    const formulario = await carregarFormulario(sb, token);
    if (!formulario) return json({ error: "Formulário não encontrado." }, 404);
    if (!formulario.ativo) return json({ error: "Este formulário está desativado.", inativo: true }, 403);
    if (vencido(formulario.expira_em)) {
      return json({ error: "O prazo deste link terminou.", vencido: true }, 403);
    }

    const cfg = await carregarConfig(sb);
    const { data: campos } = await sb
      .from("form_campos")
      .select(
        "chave, rotulo, tipo, ajuda, obrigatorio, ordem, opcoes, condicao_chave, condicao_valores, etapa, etapa_titulo, ativo",
      )
      .eq("formulario_id", formulario.id)
      .eq("ativo", true)
      .order("ordem");

    return json({
      formulario: {
        nome: formulario.nome,
        area: formulario.area,
        descricao: formulario.descricao,
      },
      campos: campos ?? [],
      config: {
        consentimento_texto: cfg.consentimento_texto,
        formatos_permitidos: cfg.formatos_permitidos,
        tamanho_max_mb: cfg.tamanho_max_mb,
        max_arquivos: cfg.max_arquivos,
        mensagem_inicial: cfg.mensagem_inicial,
      },
    });
  } catch (e) {
    console.error("[formulario-publico] erro:", e);
    return json({ error: "Erro inesperado." }, 500);
  }
});
