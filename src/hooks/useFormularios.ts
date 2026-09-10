import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  normalizarCampo,
  type CampoFormulario,
  type StatusResposta,
  type ArquivoResposta,
} from "@/lib/formularios/tipos";
import { MODELOS_INICIAIS } from "@/lib/formularios/modelos";

const BUCKET = "formularios-captacao";
const sb = supabase as any;

export interface Formulario {
  id: string;
  nome: string;
  area: string;
  descricao: string | null;
  slug: string;
  token_publico: string;
  ativo: boolean;
  expira_em: string | null;
  is_modelo: boolean;
  created_at: string;
  updated_at: string;
  respostas?: number;
}

export interface FormConfig {
  consentimento_texto: string;
  formatos_permitidos: string[];
  tamanho_max_mb: number;
  max_arquivos: number;
  mensagem_inicial: string;
  mensagem_final: string;
  validade_dias: number;
  retencao_dias: number;
  notificar_emails: string[];
  obrigatorios_padrao: string[];
}

export interface RespostaFormulario {
  id: string;
  formulario_id: string;
  nome: string | null;
  cpf: string | null;
  telefone: string | null;
  cidade: string | null;
  area: string | null;
  assunto: string | null;
  dados: Record<string, unknown>;
  status: StatusResposta;
  observacoes: string | null;
  consentimento_aceito: boolean;
  consentimento_em: string | null;
  created_at: string;
  form_formularios?: { nome: string; area: string } | null;
  arquivos?: number;
}

export interface EventoResposta {
  id: string;
  tipo: string;
  de_status: string | null;
  para_status: string | null;
  detalhe: string | null;
  created_at: string;
}

// ─── Configurações ──────────────────────────────────────────
export function useFormConfig() {
  return useQuery<FormConfig>({
    queryKey: ["form-config"],
    queryFn: async () => {
      const { data, error } = await sb.from("form_config").select("*").eq("id", true).maybeSingle();
      if (error) throw error;
      return {
        consentimento_texto: data?.consentimento_texto ?? "",
        formatos_permitidos: (data?.formatos_permitidos ?? []) as string[],
        tamanho_max_mb: data?.tamanho_max_mb ?? 15,
        max_arquivos: data?.max_arquivos ?? 15,
        mensagem_inicial: data?.mensagem_inicial ?? "",
        mensagem_final: data?.mensagem_final ?? "",
        validade_dias: data?.validade_dias ?? 0,
        retencao_dias: data?.retencao_dias ?? 0,
        notificar_emails: (data?.notificar_emails ?? []) as string[],
        obrigatorios_padrao: (data?.obrigatorios_padrao ?? []) as string[],
      };
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useSalvarFormConfig() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (cfg: FormConfig) => {
      const { error } = await sb
        .from("form_config")
        .update({ ...cfg, updated_by: user?.id ?? null, updated_at: new Date().toISOString() })
        .eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["form-config"] });
      toast.success("Configurações salvas");
    },
    onError: (e: Error) => toast.error(e.message || "Erro ao salvar"),
  });
}

// ─── Formulários ────────────────────────────────────────────
export function useFormularios() {
  return useQuery<Formulario[]>({
    queryKey: ["formularios"],
    queryFn: async () => {
      const [{ data, error }, { data: respostas }] = await Promise.all([
        sb.from("form_formularios").select("*").order("created_at"),
        sb.from("form_respostas").select("formulario_id"),
      ]);
      if (error) throw error;
      const contagem = new Map<string, number>();
      (respostas ?? []).forEach((r: any) => {
        contagem.set(r.formulario_id, (contagem.get(r.formulario_id) ?? 0) + 1);
      });
      return (data ?? []).map((f: any) => ({ ...f, respostas: contagem.get(f.id) ?? 0 }));
    },
    refetchOnWindowFocus: false,
  });
}

export function useFormulario(id?: string) {
  return useQuery<{ formulario: Formulario; campos: CampoFormulario[] } | null>({
    queryKey: ["formulario", id],
    enabled: !!id,
    queryFn: async () => {
      const [{ data: form, error }, { data: campos, error: e2 }] = await Promise.all([
        sb.from("form_formularios").select("*").eq("id", id).maybeSingle(),
        sb.from("form_campos").select("*").eq("formulario_id", id).order("ordem"),
      ]);
      if (error) throw error;
      if (e2) throw e2;
      if (!form) return null;
      return {
        formulario: form as Formulario,
        campos: (campos ?? []).map((c: any) => normalizarCampo(c)),
      };
    },
    refetchOnWindowFocus: false,
  });
}

function slugify(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export function useSalvarFormulario() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (payload: {
      id?: string;
      nome: string;
      area: string;
      descricao?: string | null;
      ativo?: boolean;
      expira_em?: string | null;
      campos: CampoFormulario[];
    }) => {
      let id = payload.id;
      if (!id) {
        const slug = `${slugify(payload.nome)}-${Math.random().toString(36).slice(2, 7)}`;
        const { data, error } = await sb
          .from("form_formularios")
          .insert({
            nome: payload.nome,
            area: payload.area,
            descricao: payload.descricao ?? null,
            slug,
            ativo: payload.ativo ?? true,
            ...(payload.expira_em === undefined ? {} : { expira_em: payload.expira_em }),
            created_by: user?.id ?? null,
          })
          .select("id")
          .single();
        if (error) throw error;
        id = data.id;
      } else {
        const { error } = await sb
          .from("form_formularios")
          .update({
            nome: payload.nome,
            area: payload.area,
            descricao: payload.descricao ?? null,
            ...(payload.ativo === undefined ? {} : { ativo: payload.ativo }),
            ...(payload.expira_em === undefined ? {} : { expira_em: payload.expira_em }),
          })
          .eq("id", id);
        if (error) throw error;
      }

      // Perguntas: substitui pelo conjunto atual (ordem já normalizada).
      const { error: delErr } = await sb.from("form_campos").delete().eq("formulario_id", id);
      if (delErr) throw delErr;
      if (payload.campos.length) {
        const { error: insErr } = await sb
          .from("form_campos")
          .insert(payload.campos.map((c, i) => linhaCampo(id!, c, i)));
        if (insErr) throw insErr;
      }
      return id!;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ["formularios"] });
      qc.invalidateQueries({ queryKey: ["formulario", id] });
      toast.success("Formulário salvo");
    },
    onError: (e: Error) => toast.error(e.message || "Erro ao salvar formulário"),
  });
}

/** Linha da tabela de perguntas a partir de um campo já normalizado. */
function linhaCampo(formularioId: string, c: CampoFormulario, i: number) {
  return {
    formulario_id: formularioId,
    chave: c.chave,
    rotulo: c.rotulo,
    tipo: c.tipo,
    ajuda: c.ajuda ?? null,
    obrigatorio: !!c.obrigatorio,
    ordem: i,
    opcoes: c.opcoes ?? [],
    condicao_chave: c.condicao_chave || null,
    condicao_valores: c.condicao_valores ?? [],
    etapa: c.etapa ?? 1,
    etapa_titulo: c.etapa_titulo ?? null,
    ativo: c.ativo !== false,
  };
}

export function useAlternarAtivo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await sb.from("form_formularios").update({ ativo }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["formularios"] });
      toast.success("Status atualizado");
    },
    onError: (e: Error) => toast.error(e.message || "Erro ao atualizar"),
  });
}

/** Duplica um formulário com todas as perguntas; a cópia começa desativada. */
export function useDuplicarFormulario() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      const [{ data: form, error }, { data: campos, error: e2 }] = await Promise.all([
        sb.from("form_formularios").select("*").eq("id", id).maybeSingle(),
        sb.from("form_campos").select("*").eq("formulario_id", id).order("ordem"),
      ]);
      if (error) throw error;
      if (e2) throw e2;
      if (!form) throw new Error("Formulário não encontrado.");

      const nome = `${form.nome} (cópia)`;
      const { data: novo, error: e3 } = await sb
        .from("form_formularios")
        .insert({
          nome,
          area: form.area,
          descricao: form.descricao,
          slug: `${slugify(nome)}-${Math.random().toString(36).slice(2, 7)}`,
          ativo: false,
          created_by: user?.id ?? null,
        })
        .select("id")
        .single();
      if (e3) throw e3;

      if ((campos ?? []).length) {
        const rows = (campos ?? []).map((c: any, i: number) =>
          linhaCampo(novo.id, normalizarCampo(c), i)
        );
        const { error: e4 } = await sb.from("form_campos").insert(rows);
        if (e4) throw e4;
      }
      return novo.id as string;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["formularios"] });
      toast.success("Cópia criada. Ela começa desativada, revise antes de publicar.");
    },
    onError: (e: Error) => toast.error(e.message || "Erro ao duplicar"),
  });
}

/** Cria os modelos iniciais que ainda não existem, comparando pelo título. */
export function useCriarModelosIniciais() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async () => {
      const { data: existentes } = await sb.from("form_formularios").select("nome, area");
      const nomes = new Set((existentes ?? []).map((f: any) => String(f.nome).toLowerCase()));
      const areas = new Set((existentes ?? []).map((f: any) => f.area));
      const criar = MODELOS_INICIAIS.filter(
        (m) => !nomes.has(m.nome.toLowerCase()) && !areas.has(m.area)
      );
      for (const modelo of criar) {
        const { data, error } = await sb
          .from("form_formularios")
          .insert({
            nome: modelo.nome,
            area: modelo.area,
            descricao: modelo.descricao,
            slug: `${modelo.slug}-${Math.random().toString(36).slice(2, 7)}`,
            created_by: user?.id ?? null,
          })
          .select("id")
          .single();
        if (error) throw error;
        const rows = modelo.campos.map((c, i) => linhaCampo(data.id, c, i));
        const { error: e2 } = await sb.from("form_campos").insert(rows);
        if (e2) throw e2;
      }
      return criar.length;
    },
    onSuccess: (qtd) => {
      qc.invalidateQueries({ queryKey: ["formularios"] });
      toast.success(qtd ? `${qtd} modelo(s) criado(s)` : "Todos os modelos já existem");
    },
    onError: (e: Error) => toast.error(e.message || "Erro ao criar modelos"),
  });
}

// ─── Respostas ──────────────────────────────────────────────
export function useRespostas(filtros: { status: string; area: string; busca: string }) {
  return useQuery<RespostaFormulario[]>({
    queryKey: ["form-respostas", filtros.status, filtros.area],
    queryFn: async () => {
      let q = sb
        .from("form_respostas")
        .select("*, form_formularios(nome, area)")
        .order("created_at", { ascending: false })
        .limit(500);
      if (filtros.status !== "__all__") q = q.eq("status", filtros.status);
      if (filtros.area !== "__all__") q = q.eq("area", filtros.area);
      const { data, error } = await q;
      if (error) throw error;

      const ids = (data ?? []).map((r: any) => r.id);
      const contagem = new Map<string, number>();
      if (ids.length) {
        const { data: arquivos } = await sb
          .from("form_resposta_arquivos")
          .select("resposta_id")
          .in("resposta_id", ids);
        (arquivos ?? []).forEach((a: any) =>
          contagem.set(a.resposta_id, (contagem.get(a.resposta_id) ?? 0) + 1)
        );
      }
      return (data ?? []).map((r: any) => ({ ...r, arquivos: contagem.get(r.id) ?? 0 }));
    },
    refetchOnWindowFocus: false,
    select: (rows) => {
      const termo = filtros.busca.trim().toLowerCase();
      if (!termo) return rows;
      const digitos = termo.replace(/\D/g, "");
      return rows.filter(
        (r) =>
          (r.nome ?? "").toLowerCase().includes(termo) ||
          (r.cidade ?? "").toLowerCase().includes(termo) ||
          (digitos && (r.cpf ?? "").replace(/\D/g, "").includes(digitos)) ||
          (digitos && (r.telefone ?? "").replace(/\D/g, "").includes(digitos))
      );
    },
  });
}

export function useRespostaDetalhe(id?: string) {
  return useQuery<{
    resposta: RespostaFormulario;
    campos: CampoFormulario[];
    arquivos: ArquivoResposta[];
    eventos: EventoResposta[];
  } | null>({
    queryKey: ["form-resposta", id],
    enabled: !!id,
    queryFn: async () => {
      const { data: resposta, error } = await sb
        .from("form_respostas")
        .select("*, form_formularios(nome, area)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!resposta) return null;

      const [{ data: campos }, { data: arquivos }, { data: eventos }] = await Promise.all([
        sb.from("form_campos").select("*").eq("formulario_id", resposta.formulario_id).order("ordem"),
        sb.from("form_resposta_arquivos").select("*").eq("resposta_id", id).order("created_at"),
        sb
          .from("form_resposta_eventos")
          .select("*")
          .eq("resposta_id", id)
          .order("created_at", { ascending: false }),
      ]);
      return {
        resposta: resposta as RespostaFormulario,
        campos: (campos ?? []).map((c: any) => normalizarCampo(c)),
        arquivos: (arquivos ?? []) as ArquivoResposta[],
        eventos: (eventos ?? []) as EventoResposta[],
      };
    },
    refetchOnWindowFocus: false,
  });
}

export function useAtualizarResposta() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (p: {
      id: string;
      status?: StatusResposta;
      statusAnterior?: string;
      observacoes?: string | null;
      /** Registro livre na linha do tempo (ex.: pedido de documentos). */
      evento?: { tipo: string; detalhe: string };
    }) => {
      const patch: Record<string, unknown> = {};
      if (p.status) patch.status = p.status;
      if (p.observacoes !== undefined) patch.observacoes = p.observacoes;
      if (p.status || p.observacoes !== undefined) {
        patch.analisado_por = user?.id ?? null;
        patch.analisado_em = new Date().toISOString();
      }
      const { error } = await sb.from("form_respostas").update(patch).eq("id", p.id);
      if (error) throw error;

      if (p.status) {
        await sb.from("form_resposta_eventos").insert({
          resposta_id: p.id,
          tipo: "status",
          de_status: p.statusAnterior ?? null,
          para_status: p.status,
          user_id: user?.id ?? null,
        });
      }
      if (p.evento) {
        await sb.from("form_resposta_eventos").insert({
          resposta_id: p.id,
          tipo: p.evento.tipo,
          detalhe: p.evento.detalhe,
          user_id: user?.id ?? null,
        });
      }
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["form-resposta", vars.id] });
      qc.invalidateQueries({ queryKey: ["form-respostas"] });
      toast.success("Atendimento atualizado");
    },
    onError: (e: Error) => toast.error(e.message || "Erro ao atualizar"),
  });
}

export interface PossivelCliente {
  advbox_id: number | null;
  nome: string;
  cpf: string | null;
  telefone: string | null;
  motivo: string;
}

/**
 * Procura pessoas já cadastradas parecidas com a resposta (CPF, telefone ou nome).
 * Nunca vincula nada: serve apenas para a equipe confirmar manualmente.
 */
export function usePossiveisClientes(p: {
  respostaId?: string;
  nome?: string | null;
  cpf?: string | null;
  telefone?: string | null;
}) {
  return useQuery<PossivelCliente[]>({
    queryKey: ["form-possiveis-clientes", p.respostaId],
    enabled: !!p.respostaId,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const achados = new Map<string, PossivelCliente>();
      const cpf = (p.cpf ?? "").replace(/\D/g, "");
      const fone = (p.telefone ?? "").replace(/\D/g, "").slice(-8);
      const nome = (p.nome ?? "").trim();

      function guardar(row: any, motivo: string) {
        const chave = String(row.advbox_id ?? row.id ?? row.name ?? Math.random());
        if (!achados.has(chave)) {
          achados.set(chave, {
            advbox_id: row.advbox_id ?? null,
            nome: row.name ?? row.nome ?? "Sem nome",
            cpf: row.cpf ?? row.document ?? null,
            telefone: row.phone ?? row.telefone ?? null,
            motivo,
          });
        }
      }

      if (cpf.length >= 11) {
        const { data } = await sb
          .from("advbox_clients")
          .select("advbox_id, name, cpf, document, phone")
          .or(`cpf.eq.${cpf},document.eq.${cpf}`)
          .limit(5);
        (data ?? []).forEach((r: any) => guardar(r, "CPF igual"));
      }
      if (fone.length >= 8) {
        const { data } = await sb
          .from("advbox_clients")
          .select("advbox_id, name, cpf, document, phone")
          .ilike("phone", `%${fone}%`)
          .limit(5);
        (data ?? []).forEach((r: any) => guardar(r, "Telefone parecido"));
      }
      if (nome.length >= 5) {
        const { data } = await sb
          .from("advbox_clients")
          .select("advbox_id, name, cpf, document, phone")
          .ilike("name", `%${nome}%`)
          .limit(5);
        (data ?? []).forEach((r: any) => guardar(r, "Nome parecido"));
      }
      return [...achados.values()];
    },
  });
}

/** Link temporário para visualizar um documento privado. */
export async function urlAssinada(path: string, segundos = 300): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, segundos);
  if (error) throw error;
  return data.signedUrl;
}

export async function baixarArquivo(path: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw error;
  return data;
}
