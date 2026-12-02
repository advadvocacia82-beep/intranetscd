import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import {
  ArrowLeft, Loader2, Plus, Trash2, Sparkles, MessageSquare, FileText, Upload, Copy, AlertTriangle, ExternalLink, Gavel,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useInssJudicialMutations, useInssJudicialProcesso } from "@/hooks/useInssJudicial";
import { CamposForm, type Campo } from "@/components/inss-judicial/CamposForm";
import {
  CATEGORIAS_DOCUMENTOS, FASES_INSS_JUDICIAL, TIPOS_MOVIMENTACAO, calcularStatus, diasAte, fmtData, fmtMoeda, somarDias,
} from "@/lib/inssJudicial";
import { StatusBadge } from "./InssJudicial";

const SN = ["Sim", "Não"] as const;

const C_CLIENTE: Campo[] = [
  { k: "cliente_nome", label: "Nome" }, { k: "cpf", label: "CPF" }, { k: "data_nascimento", label: "Data de nascimento", type: "date" },
  { k: "telefone", label: "Telefone" }, { k: "whatsapp", label: "WhatsApp" }, { k: "endereco", label: "Endereço" },
];
const C_PREV: Campo[] = [
  { k: "tipo_beneficio", label: "Tipo do benefício" }, { k: "nb", label: "NB" }, { k: "der", label: "DER", type: "date" },
  { k: "dib", label: "DIB", type: "date" }, { k: "dip", label: "DIP", type: "date" }, { k: "rmi", label: "RMI (R$)", type: "number" },
  { k: "valor_causa", label: "Valor da causa (R$)", type: "number" }, { k: "data_requerimento_adm", label: "Data do requerimento administrativo", type: "date" },
  { k: "data_indeferimento", label: "Data do indeferimento", type: "date" }, { k: "motivo_indeferimento", label: "Motivo do indeferimento", type: "textarea" },
];
const C_PROC: Campo[] = [
  { k: "numero_processo", label: "Número do processo" }, { k: "tribunal", label: "Tribunal" }, { k: "vara", label: "Vara/Juizado" },
  { k: "comarca", label: "Comarca" }, { k: "magistrado", label: "Magistrado" }, { k: "data_ajuizamento", label: "Data do ajuizamento", type: "date" },
  { k: "sistema", label: "Processo eletrônico", type: "select", options: ["PJe", "eProc", "Outro"] }, { k: "responsavel", label: "Responsável" },
  { k: "justica_gratuita", label: "Justiça gratuita", type: "bool" }, { k: "segredo_justica", label: "Segredo de justiça", type: "bool" },
];
const C_PERICIA: Campo[] = [
  { k: "tipo", label: "Tipo da perícia" }, { k: "perito", label: "Médico perito" }, { k: "especialidade", label: "Especialidade" },
  { k: "data", label: "Data", type: "date" }, { k: "hora", label: "Hora", type: "time" }, { k: "local", label: "Local" },
  { k: "endereco", label: "Endereço" }, { k: "link", label: "Link, se virtual" }, { k: "assistente", label: "Assistente técnico" },
  { k: "quesitos", label: "Quesitos apresentados", type: "textarea" }, { k: "documentos_enviados", label: "Documentos enviados", type: "textarea" },
  { k: "laudo_juntado", label: "Laudo juntado", type: "bool" }, { k: "resultado", label: "Resultado", type: "select", options: ["Favorável", "Desfavorável", "Parcial"] },
  { k: "c_avisado", label: "Cliente avisado", type: "check" }, { k: "c_docs", label: "Documentos médicos organizados", type: "check" },
  { k: "c_laudos_rec", label: "Laudos recentes separados", type: "check" }, { k: "c_laudos_ant", label: "Laudos antigos separados", type: "check" },
  { k: "c_exames", label: "Exames separados", type: "check" }, { k: "c_receitas", label: "Receitas", type: "check" },
  { k: "c_atestados", label: "Atestados", type: "check" }, { k: "c_quesitos", label: "Quesitos protocolados", type: "check" },
  { k: "c_orientado", label: "Cliente orientado para perícia", type: "check" },
];
const C_AUD: Campo[] = [
  { k: "tipo", label: "Tipo da audiência" }, { k: "data", label: "Data", type: "date" }, { k: "hora", label: "Horário", type: "time" },
  { k: "modalidade", label: "Modalidade", type: "select", options: ["Presencial", "Virtual"] }, { k: "forum", label: "Fórum" },
  { k: "sala", label: "Sala" }, { k: "link", label: "Link da audiência" }, { k: "testemunhas", label: "Testemunhas", type: "textarea" },
  { k: "cliente_comunicado", label: "Cliente comunicado", type: "bool" }, { k: "ata_anexada", label: "Ata anexada", type: "bool" },
  { k: "resultado", label: "Resultado", type: "textarea" },
];
const C_DECISAO: Campo[] = [
  { k: "data", label: "Data da sentença", type: "date" }, { k: "resultado", label: "Resultado", type: "select", options: ["Procedente", "Parcialmente procedente", "Improcedente"] },
  { k: "beneficio", label: "Benefício concedido" }, { k: "dib", label: "DIB determinada", type: "date" }, { k: "rmi", label: "Valor da RMI (R$)", type: "number" },
  { k: "prazo_implantacao", label: "Prazo para implantação (dias)", type: "number" }, { k: "honorarios", label: "Honorários" },
  { k: "tutela", label: "Tutela concedida", type: "bool" }, { k: "observacoes", label: "Observações", type: "textarea" },
];
const C_RECURSO: Campo[] = [
  { k: "tipo", label: "Tipo de recurso" }, { k: "quem", label: "Quem recorreu", type: "select", options: ["Parte autora", "INSS"] },
  { k: "data_intimacao", label: "Data da intimação", type: "date" }, { k: "prazo", label: "Prazo", type: "date" },
  { k: "data_protocolo", label: "Data do protocolo", type: "date" }, { k: "turma", label: "Tribunal/Turma Recursal" },
  { k: "resultado", label: "Resultado", type: "textarea" },
];
const C_CUMP: Campo[] = [
  { k: "transito", label: "Data do trânsito em julgado", type: "date" }, { k: "calculo_apresentado", label: "Cálculo apresentado", type: "bool" },
  { k: "data_base", label: "Data-base do cálculo", type: "date" }, { k: "principal", label: "Valor principal", type: "number" },
  { k: "juros", label: "Juros", type: "number" }, { k: "correcao", label: "Correção monetária", type: "number" },
  { k: "honorarios", label: "Honorários", type: "number" }, { k: "total", label: "Valor total", type: "number" },
  { k: "inss_impugnou", label: "INSS impugnou?", type: "select", options: SN }, { k: "valor_inss", label: "Valor reconhecido pelo INSS", type: "number" },
  { k: "valor_homologado", label: "Valor homologado pelo Juízo", type: "number" },
];
const STATUS_RPV = ["Solicitada", "Expedida", "Cadastrada", "Aguardando pagamento", "Depositada", "Aguardando alvará", "Alvará expedido", "Pago", "Finalizado"];
const C_RPV: Campo[] = [
  { k: "tipo", label: "Tipo", type: "select", options: ["RPV", "Precatório"] }, { k: "numero", label: "Número da requisição" },
  { k: "tribunal", label: "Tribunal responsável" }, { k: "data_requisicao", label: "Data da requisição", type: "date" },
  { k: "data_expedicao", label: "Data da expedição", type: "date" }, { k: "data_cadastro", label: "Data do cadastro", type: "date" },
  { k: "principal", label: "Valor principal", type: "number" }, { k: "hon_contratuais", label: "Honorários contratuais", type: "number" },
  { k: "hon_sucumbenciais", label: "Honorários sucumbenciais", type: "number" }, { k: "total", label: "Valor total", type: "number" },
  { k: "banco", label: "Banco" }, { k: "agencia", label: "Agência" }, { k: "conta", label: "Conta judicial" },
  { k: "data_deposito", label: "Data do depósito", type: "date" }, { k: "data_pagamento", label: "Data do pagamento", type: "date" },
  { k: "data_alvara", label: "Data do alvará", type: "date" }, { k: "alvara", label: "Alvará expedido?", type: "bool" },
  { k: "cliente_recebeu", label: "Cliente recebeu?", type: "bool" }, { k: "honorarios_recebidos", label: "Honorários do escritório recebidos?", type: "bool" },
];
const C_IMPL: Campo[] = [
  { k: "beneficio", label: "Benefício concedido" }, { k: "nb", label: "NB" }, { k: "dib", label: "DIB", type: "date" },
  { k: "dip", label: "DIP", type: "date" }, { k: "rmi", label: "RMI (R$)", type: "number" }, { k: "prazo_dias", label: "Prazo determinado pelo juiz (dias)", type: "number" },
  { k: "data_intimacao", label: "Data da intimação do INSS", type: "date" }, { k: "data_limite", label: "Data limite para implantação", type: "date" },
  { k: "data_efetiva", label: "Data efetiva da implantação", type: "date" }, { k: "carta", label: "Carta de concessão anexada", type: "bool" },
  { k: "hiscre", label: "HISCRE anexado", type: "bool" }, { k: "primeiro_pagamento", label: "Primeiro pagamento conferido", type: "bool" },
  { k: "valores", label: "Valores conferidos", type: "bool" },
];
const C_MOV: Campo[] = [
  { k: "data", label: "Data", type: "date" }, { k: "tipo", label: "Tipo de movimentação", type: "select", options: TIPOS_MOVIMENTACAO },
  { k: "responsavel", label: "Responsável" }, { k: "documento", label: "Documento", full: true }, { k: "descricao", label: "Descrição", type: "textarea" },
];
const C_PRAZO: Campo[] = [
  { k: "tipo", label: "Tipo do prazo" }, { k: "data_intimacao", label: "Data da intimação", type: "date" }, { k: "data_ciencia", label: "Data da ciência", type: "date" },
  { k: "dias", label: "Quantidade de dias", type: "number" }, { k: "dias_uteis", label: "Dias úteis (desligado = corridos)", type: "bool" },
  { k: "data_final", label: "Data final", type: "date" }, { k: "responsavel", label: "Responsável" },
  { k: "status", label: "Status", type: "select", options: ["aberto", "cumprido", "cancelado"] }, { k: "providencia", label: "Providência necessária", type: "textarea" },
];

function rpvStatus(r: any): string {
  if (r.cliente_recebeu && r.honorarios_recebidos) return "Finalizado";
  if (r.data_pagamento) return "Pago";
  if (r.alvara) return "Alvará expedido";
  if (r.data_deposito) return "Aguardando alvará";
  if (r.data_cadastro) return "Aguardando pagamento";
  if (r.data_expedicao) return "Expedida";
  if (r.data_requisicao || r.numero) return "Solicitada";
  return "—";
}

export default function InssJudicialProcesso() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const { data, isLoading } = useInssJudicialProcesso(id);
  const { salvarProcesso, excluirProcesso, salvar, excluir } = useInssJudicialMutations();
  const [p, setP] = useState<Record<string, any> | null>(null);
  const [aba, setAba] = useState("geral");
  const [dlg, setDlg] = useState<{ tipo: "mov" | "prazo" | "pericia" | "audiencia" | "recurso"; v: Record<string, any>; idx?: number } | null>(null);
  const [ia, setIa] = useState<{ modo: string; texto: string; docs?: string[] } | null>(null);
  const [iaLoading, setIaLoading] = useState<string | null>(null);
  const [docCat, setDocCat] = useState(CATEGORIAS_DOCUMENTOS[0]);
  const [docLink, setDocLink] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [docsCliente, setDocsCliente] = useState<any[]>([]);

  // Edições ainda não salvas: uma nova busca (ex.: depois de lançar movimentação, prazo ou documento) NÃO pode
  // apagar o que o usuário digitou. Só sincroniza com o banco ao trocar de processo ou quando não há edição pendente.
  const sujoRef = useRef(false);
  useEffect(() => {
    const novo = data?.processo;
    if (!novo) return;
    setP((atual) => (!atual || atual.id !== novo.id || !sujoRef.current ? novo : atual));
  }, [data?.processo]);
  useEffect(() => {
    if (!data?.processo?.cliente_advbox_id) return;
    (supabase as any).from("docai_files").select("id,file_name,document_type,web_view_link,status").eq("client_id", data.processo.cliente_advbox_id).order("file_name").limit(300)
      .then(({ data: d }: any) => setDocsCliente(d ?? []));
  }, [data?.processo?.cliente_advbox_id]);

  // Ordem importa: sem processo (inexistente, excluído ou sem permissão) mostra a mensagem em vez de girar para sempre.
  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!data?.processo) return <div className="p-10 text-center text-muted-foreground">Processo não encontrado ou sem permissão de acesso.</div>;
  if (!p) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  const { movs, prazos, docs } = data;
  const abertos = prazos.filter((z: any) => z.status === "aberto");
  const status = calcularStatus(p.fase, p.arquivado, abertos[0]?.data_final);
  const impl = p.implantacao || {};
  const implAtrasada = impl.data_limite && !impl.data_efetiva && diasAte(impl.data_limite) < 0;

  const salvarTudo = (extra: Record<string, any> = {}) => {
    // ultima_analise_ia é gravada só pela função de IA: mandar a cópia local (antiga) apagava a análise.
    const { created_at, updated_at, created_by, ultima_analise_ia, ...v } = { ...p, ...extra };
    salvarProcesso.mutate(v, { onSuccess: () => { sujoRef.current = false; } });
  };
  const setJ = (k: string, v: any) => { sujoRef.current = true; setP({ ...p, [k]: v }); };

  const salvarDlg = async () => {
    if (!dlg) return;
    const v = dlg.v;
    if (dlg.tipo === "mov") {
      if (!v.tipo) return toast.error("Informe o tipo");
      salvar.mutate({ t: "inss_judicial_movimentacoes", v: { ...v, processo_id: p.id } }, { onSuccess: () => setDlg(null) });
      return;
    }
    if (dlg.tipo === "prazo") {
      let fim = v.data_final;
      const base = v.data_ciencia || v.data_intimacao;
      if (!fim && base && v.dias) fim = somarDias(base, v.dias, v.dias_uteis !== false);
      if (!v.tipo || !fim) return toast.error("Informe o tipo e a data final (ou intimação + dias)");
      const novo = !v.id;
      salvar.mutate({ t: "inss_judicial_prazos", v: { ...v, data_final: fim, processo_id: p.id } }, {
        onSuccess: async () => {
          setDlg(null);
          if (novo && user) {
            // Aparece também no painel geral de prazos/tarefas da intranet
            await (supabase as any).from("prazos_processuais").insert({
              titulo: `INSS Judicial — ${v.tipo} — ${p.cliente_nome}`, descricao: `Processo ${p.numero_processo}. ${v.providencia ?? ""}`,
              data_prazo: fim, tipo_prazo: "judicial", status: "pendente", responsavel_id: user.id,
            }).then(({ error }: any) => {
              if (error) toast.warning(`O prazo foi salvo no processo, mas não entrou no painel geral de Prazos: ${error.message}`);
            });
          }
        },
      });
      return;
    }
    const chave = dlg.tipo === "pericia" ? "pericias" : dlg.tipo === "audiencia" ? "audiencias" : "recursos";
    const arr = [...(p[chave] || [])];
    if (dlg.idx !== undefined) arr[dlg.idx] = v; else arr.push(v);
    const np = { ...p, [chave]: arr };
    setP(np);
    salvarTudo({ [chave]: arr });
    if (dlg.tipo === "audiencia" && dlg.idx === undefined && v.data && user) {
      const inicio = new Date(`${v.data}T${v.hora || "09:00"}:00-03:00`).toISOString();
      const { error } = await supabase.from("agenda_eventos").insert({
        titulo: `Audiência — ${p.cliente_nome}`, descricao: `${v.tipo ?? ""} • Processo ${p.numero_processo}${v.link ? `\n${v.link}` : ""}`,
        data_inicio: inicio, local: [v.forum, v.sala].filter(Boolean).join(" — ") || v.modalidade || null, created_by: user.id,
      });
      toast[error ? "error" : "success"](error ? "Audiência salva, mas não entrou na Agenda" : "Audiência adicionada à Agenda");
    }
    setDlg(null);
  };

  const removerItem = (chave: string, idx: number) => {
    const arr = (p[chave] || []).filter((_: any, i: number) => i !== idx);
    setP({ ...p, [chave]: arr }); salvarTudo({ [chave]: arr });
  };

  const chamarIa = async (modo: string) => {
    setIaLoading(modo);
    try {
      const { data: r, error } = await supabase.functions.invoke("inss-judicial-ia", { body: { processo_id: p.id, modo } });
      if (error || r?.error) throw new Error(r?.error || "Não foi possível consultar a IA");
      setIa({ modo, texto: r.texto, docs: r.documentos_consultados });
      // A análise é salva no servidor: mostra na aba IA sem precisar recarregar a página.
      if (modo === "analisar" && r.texto) setP((x) => (x ? { ...x, ultima_analise_ia: r.texto } : x));
    } catch (e: any) { toast.error(e.message); } finally { setIaLoading(null); }
  };

  const enviarDoc = async (file?: File) => {
    if (!file && !docLink.trim()) return;
    setEnviando(true);
    try {
      let storage_path: string | null = null;
      if (file) {
        storage_path = `${p.id}/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
        const { error } = await supabase.storage.from("inss-judicial").upload(storage_path, file);
        if (error) throw error;
      }
      await salvar.mutateAsync({ t: "inss_judicial_documentos", v: { processo_id: p.id, categoria: docCat, nome: file?.name || docLink, storage_path, link: file ? null : docLink.trim() } });
      setDocLink("");
    } catch (e: any) { toast.error(e.message); } finally { setEnviando(false); }
  };
  const abrirDoc = async (d: any) => {
    if (d.link) return window.open(d.link, "_blank");
    const { data: s, error } = await supabase.storage.from("inss-judicial").createSignedUrl(d.storage_path, 300);
    if (error) return toast.error(`Não foi possível abrir o documento: ${error.message}`);
    if (s?.signedUrl) window.open(s.signedUrl, "_blank");
  };

  const secao = (titulo: string, campos: Campo[]) => (
    <Card className="rounded-2xl"><CardHeader className="pb-3"><CardTitle className="text-base">{titulo}</CardTitle></CardHeader>
      <CardContent><CamposForm campos={campos} valor={p} onChange={setP} /></CardContent></Card>
  );
  const objSecao = (k: string, titulo: string, campos: Campo[], extra?: React.ReactNode) => (
    <Card className="rounded-2xl"><CardHeader className="pb-3 flex flex-row items-center justify-between"><CardTitle className="text-base">{titulo}</CardTitle>{extra}</CardHeader>
      <CardContent className="space-y-4"><CamposForm campos={campos} valor={p[k] || {}} onChange={(v) => setJ(k, v)} />
        <div className="flex justify-end"><Button onClick={() => salvarTudo()} disabled={salvarProcesso.isPending}>Salvar</Button></div></CardContent></Card>
  );
  const listaSecao = (chave: string, tipo: "pericia" | "audiencia" | "recurso", titulo: string, resumo: (x: any) => string) => (
    <Card className="rounded-2xl">
      <CardHeader className="pb-3 flex flex-row items-center justify-between"><CardTitle className="text-base">{titulo}</CardTitle>
        <Button size="sm" onClick={() => setDlg({ tipo, v: {} })}><Plus className="w-4 h-4 mr-1" />Adicionar</Button></CardHeader>
      <CardContent className="space-y-2">
        {(p[chave] || []).length === 0 && <p className="text-sm text-muted-foreground">Nenhum registro.</p>}
        {(p[chave] || []).map((x: any, i: number) => (
          <div key={i} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <button className="text-left text-sm flex-1" onClick={() => setDlg({ tipo, v: x, idx: i })}>{resumo(x)}</button>
            <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => removerItem(chave, i)}><Trash2 className="w-4 h-4" /></Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );

  const ultimo = movs[0];
  const camposDlg = dlg ? { mov: C_MOV, prazo: C_PRAZO, pericia: C_PERICIA, audiencia: C_AUD, recurso: C_RECURSO }[dlg.tipo] : [];
  const tituloDlg = dlg ? { mov: "Movimentação", prazo: "Prazo judicial", pericia: "Perícia judicial", audiencia: "Audiência", recurso: "Recurso" }[dlg.tipo] : "";

  return (
    <div className="max-w-[1400px] space-y-5">
      <div className="flex flex-wrap items-start gap-4">
        <Button variant="ghost" size="icon" onClick={() => nav("/juridico/inss-judicial")}><ArrowLeft className="w-5 h-5" /></Button>
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><Gavel size={24} /></div>
        <div className="flex-1 min-w-[240px]">
          <h1 className="text-2xl font-display font-bold">{p.cliente_nome}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-sm text-muted-foreground">
            <span className="font-mono">{p.numero_processo}</span><StatusBadge s={status} /><Badge variant="outline">{p.fase}</Badge>
            {p.cliente_advbox_id && (
              <Link to={`/juridico/clientes?busca=${encodeURIComponent(p.cliente_nome)}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                Página do cliente <ExternalLink className="w-3 h-3" /></Link>
            )}
          </div>
        </div>
        <Select value={p.fase} onValueChange={(f) => { setP({ ...p, fase: f }); salvarTudo({ fase: f });
          salvar.mutate({ t: "inss_judicial_movimentacoes", v: { processo_id: p.id, tipo: "Outro", descricao: `Fase atualizada para: ${f}`, origem: "automatica" } }); }}>
          <SelectTrigger className="w-[260px]"><SelectValue /></SelectTrigger>
          <SelectContent>{FASES_INSS_JUDICIAL.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {implAtrasada && (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="w-4 h-4" /> O INSS ultrapassou o prazo judicial para implantação ({fmtData(impl.data_limite)}).
        </div>
      )}
      {abertos.filter((z: any) => diasAte(z.data_final) <= 7).map((z: any) => {
        const d = diasAte(z.data_final);
        return (
          <div key={z.id} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${d <= 2 ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-orange-300 bg-orange-50 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300"}`}>
            <AlertTriangle className="w-4 h-4" /> Prazo "{z.tipo}" {d < 0 ? `venceu há ${-d} dia(s)` : d === 0 ? "vence HOJE" : `vence em ${d} dia(s)`} — {fmtData(z.data_final)}
          </div>
        );
      })}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => setDlg({ tipo: "mov", v: {} })}><Plus className="w-4 h-4 mr-1" />Nova movimentação</Button>
        <Button size="sm" variant="outline" onClick={() => setDlg({ tipo: "prazo", v: { dias_uteis: true, status: "aberto" } })}><Plus className="w-4 h-4 mr-1" />Novo prazo</Button>
        <Button size="sm" variant="outline" onClick={() => setDlg({ tipo: "audiencia", v: {} })}><Plus className="w-4 h-4 mr-1" />Nova audiência</Button>
        <Button size="sm" variant="outline" onClick={() => setDlg({ tipo: "pericia", v: {} })}><Plus className="w-4 h-4 mr-1" />Nova perícia</Button>
        <Button size="sm" variant="outline" onClick={() => setAba("documentos")}><Upload className="w-4 h-4 mr-1" />Adicionar documento</Button>
        <Button size="sm" variant="outline" onClick={() => setAba("rpv")}><Plus className="w-4 h-4 mr-1" />Registrar RPV</Button>
        <Button size="sm" variant="outline" onClick={() => setAba("implantacao")}><Plus className="w-4 h-4 mr-1" />Registrar implantação</Button>
        <Button size="sm" variant="outline" disabled={!!iaLoading} onClick={() => chamarIa("peticao")}>
          {iaLoading === "peticao" ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <FileText className="w-4 h-4 mr-1" />}Gerar petição</Button>
        <Button size="sm" variant="outline" disabled={!!iaLoading} onClick={() => chamarIa("explicar")}>
          {iaLoading === "explicar" ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <MessageSquare className="w-4 h-4 mr-1" />}Explicar ao cliente</Button>
        <Button size="sm" disabled={!!iaLoading} onClick={() => chamarIa("analisar")}>
          {iaLoading === "analisar" ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1" />}Analisar processo com IA</Button>
      </div>

      <Tabs value={aba} onValueChange={setAba}>
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="geral">Dados</TabsTrigger>
          <TabsTrigger value="timeline">Linha do tempo ({movs.length})</TabsTrigger>
          <TabsTrigger value="prazos">Prazos Judiciais ({abertos.length})</TabsTrigger>
          <TabsTrigger value="pericia">Perícia Judicial</TabsTrigger>
          <TabsTrigger value="audiencias">Audiências</TabsTrigger>
          <TabsTrigger value="decisao">Decisão / Sentença</TabsTrigger>
          <TabsTrigger value="cumprimento">Cumprimento de Sentença</TabsTrigger>
          <TabsTrigger value="rpv">RPV / Precatório</TabsTrigger>
          <TabsTrigger value="implantacao">Implantação Judicial</TabsTrigger>
          <TabsTrigger value="documentos">Documentos</TabsTrigger>
          <TabsTrigger value="ia">IA</TabsTrigger>
        </TabsList>

        <TabsContent value="geral" className="space-y-4 mt-4">
          {secao("Dados do cliente", C_CLIENTE)}
          {secao("Dados previdenciários", C_PREV)}
          {secao("Dados do processo", C_PROC)}
          <div className="flex justify-between">
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="ghost" className="text-destructive"><Trash2 className="w-4 h-4 mr-1" />Excluir processo</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Excluir este processo e todo o histórico dele?</AlertDialogTitle></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction className="bg-destructive text-destructive-foreground" onClick={() => excluirProcesso.mutate(p.id, { onSuccess: () => nav("/juridico/inss-judicial") })}>Excluir</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button onClick={() => salvarTudo()} disabled={salvarProcesso.isPending}>Salvar dados</Button>
          </div>
        </TabsContent>

        <TabsContent value="timeline" className="mt-4">
          <Card className="rounded-2xl"><CardContent className="p-5">
            {movs.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma movimentação registrada.</p> : (
              <ol className="relative border-l border-border ml-2 space-y-5">
                {movs.map((m: any) => (
                  <li key={m.id} className="ml-5">
                    <span className="absolute -left-1.5 mt-1.5 w-3 h-3 rounded-full bg-primary" />
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-semibold tabular-nums">{fmtData(m.data)}</span><Badge variant="secondary">{m.tipo}</Badge>
                      {m.origem === "automatica" && <span className="text-xs text-muted-foreground">automática</span>}
                      <Button size="icon" variant="ghost" className="h-7 w-7 ml-auto text-destructive" onClick={() => excluir.mutate({ t: "inss_judicial_movimentacoes", id: m.id })}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                    {m.descricao && <p className="text-sm mt-1 whitespace-pre-wrap">{m.descricao}</p>}
                    <div className="text-xs text-muted-foreground mt-1">{[m.documento && `Documento: ${m.documento}`, m.responsavel && `Responsável: ${m.responsavel}`].filter(Boolean).join(" • ")}</div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="prazos" className="mt-4">
          <Card className="rounded-2xl"><CardContent className="p-5 space-y-2">
            {prazos.length === 0 && <p className="text-sm text-muted-foreground">Nenhum prazo cadastrado.</p>}
            {prazos.map((z: any) => {
              const d = diasAte(z.data_final);
              const cls = z.status !== "aberto" ? "bg-muted text-muted-foreground" : d <= 2 ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" : "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300";
              return (
                <div key={z.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2">
                  <button className="flex-1 text-left" onClick={() => setDlg({ tipo: "prazo", v: z })}>
                    <div className="font-medium text-sm">{z.tipo}</div>
                    <div className="text-xs text-muted-foreground">Final {fmtData(z.data_final)} • {z.dias ?? "—"} dias {z.dias_uteis ? "úteis" : "corridos"} • {z.responsavel || "sem responsável"}{z.providencia ? ` • ${z.providencia}` : ""}</div>
                  </button>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${cls}`}>{z.status !== "aberto" ? z.status : d < 0 ? `Vencido há ${-d}d` : d === 0 ? "Vence hoje" : `${d} dia(s)`}</span>
                  {z.status === "aberto" && <Button size="sm" variant="outline" onClick={() => salvar.mutate({ t: "inss_judicial_prazos", v: { id: z.id, status: "cumprido" } })}>Cumprido</Button>}
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => excluir.mutate({ t: "inss_judicial_prazos", id: z.id })}><Trash2 className="w-4 h-4" /></Button>
                </div>
              );
            })}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="pericia" className="mt-4">{listaSecao("pericias", "pericia", "Perícia Judicial", (x) => `${fmtData(x.data)} ${x.hora ?? ""} — ${x.tipo || "Perícia"}${x.perito ? ` • Dr(a). ${x.perito}` : ""}${x.resultado ? ` • ${x.resultado}` : ""}`)}</TabsContent>
        <TabsContent value="audiencias" className="mt-4">{listaSecao("audiencias", "audiencia", "Audiências", (x) => `${fmtData(x.data)} ${x.hora ?? ""} — ${x.tipo || "Audiência"} • ${x.modalidade ?? ""}`)}</TabsContent>
        <TabsContent value="decisao" className="space-y-4 mt-4">
          {objSecao("decisao", "Decisão / Sentença", C_DECISAO)}
          {listaSecao("recursos", "recurso", "Recursos", (x) => `${x.tipo || "Recurso"} — ${x.quem ?? ""} • prazo ${fmtData(x.prazo)}${x.turma ? ` • ${x.turma}` : ""}`)}
        </TabsContent>
        <TabsContent value="cumprimento" className="mt-4">{objSecao("cumprimento", "Cumprimento de Sentença", C_CUMP)}</TabsContent>
        <TabsContent value="rpv" className="mt-4">
          {objSecao("rpv", "RPV / Precatório", C_RPV, <Badge>{rpvStatus(p.rpv || {})}</Badge>)}
          <p className="text-xs text-muted-foreground mt-2">O status ({STATUS_RPV.join(" → ")}) é calculado automaticamente pelas datas preenchidas. Total: {fmtMoeda(p.rpv?.total)}</p>
        </TabsContent>
        <TabsContent value="implantacao" className="mt-4">{objSecao("implantacao", "Implantação Judicial", C_IMPL,
          impl.data_efetiva ? <Badge>Implantado</Badge> : implAtrasada ? <Badge variant="destructive">Prazo do INSS vencido</Badge> : null)}</TabsContent>

        <TabsContent value="documentos" className="space-y-4 mt-4">
          <Card className="rounded-2xl"><CardHeader className="pb-3"><CardTitle className="text-base">Documentos do processo</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2 items-center">
                <Select value={docCat} onValueChange={setDocCat}>
                  <SelectTrigger className="w-[230px]"><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIAS_DOCUMENTOS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
                <label className="inline-flex">
                  <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) enviarDoc(f); }} />
                  <span className="inline-flex items-center h-10 px-4 rounded-md bg-primary text-primary-foreground text-sm cursor-pointer">
                    {enviando ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />}Enviar arquivo</span>
                </label>
                <Input className="max-w-xs" placeholder="ou cole um link (Drive, PJe...)" value={docLink} onChange={(e) => setDocLink(e.target.value)} />
                <Button variant="outline" onClick={() => enviarDoc()} disabled={!docLink.trim()}>Adicionar link</Button>
              </div>
              {docs.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum documento anexado ao processo.</p> : (
                CATEGORIAS_DOCUMENTOS.filter((c) => docs.some((d: any) => d.categoria === c)).map((c) => (
                  <div key={c}><div className="text-xs font-semibold uppercase text-muted-foreground mb-1">{c}</div>
                    {docs.filter((d: any) => d.categoria === c).map((d: any) => (
                      <div key={d.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 mb-1">
                        <FileText className="w-4 h-4 text-muted-foreground" />
                        <button className="flex-1 text-left text-sm hover:underline truncate" onClick={() => abrirDoc(d)}>{d.nome}</button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => excluir.mutate({ t: "inss_judicial_documentos", id: d.id })}><Trash2 className="w-4 h-4" /></Button>
                      </div>
                    ))}</div>
                ))
              )}
            </CardContent></Card>
          <Card className="rounded-2xl"><CardHeader className="pb-3"><CardTitle className="text-base">Documentos do cliente na pasta do Drive ({docsCliente.length})</CardTitle></CardHeader>
            <CardContent>
              {!p.cliente_advbox_id ? <p className="text-sm text-muted-foreground">Vincule o processo a um cliente cadastrado para ver os documentos dele.</p>
                : docsCliente.length === 0 ? <p className="text-sm text-muted-foreground">Não foram encontrados documentos vinculados a este cliente.</p> : (
                <div className="grid md:grid-cols-2 gap-1">
                  {docsCliente.map((d) => (
                    <a key={d.id} href={d.web_view_link} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm rounded px-2 py-1 hover:bg-accent truncate">
                      <FileText className="w-3.5 h-3.5 shrink-0 text-muted-foreground" /><span className="truncate">{d.file_name}</span>
                      {d.status !== "indexed" && <span className="text-[10px] text-muted-foreground ml-auto">aguardando leitura</span>}
                    </a>
                  ))}
                </div>
              )}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="ia" className="mt-4">
          <Card className="rounded-2xl"><CardHeader className="pb-3 flex flex-row items-center justify-between"><CardTitle className="text-base">Última análise com IA</CardTitle>
            <Button size="sm" disabled={!!iaLoading} onClick={() => chamarIa("analisar")}>{iaLoading === "analisar" ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1" />}Analisar agora</Button></CardHeader>
            <CardContent className="prose prose-sm dark:prose-invert max-w-none">
              {p.ultima_analise_ia ? <ReactMarkdown>{p.ultima_analise_ia}</ReactMarkdown> : <p className="text-muted-foreground">Nenhuma análise ainda.</p>}
            </CardContent></Card>
        </TabsContent>
      </Tabs>

      {ultimo && <p className="text-xs text-muted-foreground">Último andamento: {fmtData(ultimo.data)} — {ultimo.tipo}</p>}

      <Dialog open={!!dlg} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{tituloDlg}</DialogTitle></DialogHeader>
          {dlg && <CamposForm campos={camposDlg} valor={dlg.v} onChange={(v) => setDlg({ ...dlg, v })} />}
          {dlg?.tipo === "prazo" && !dlg.v.data_final && (dlg.v.data_ciencia || dlg.v.data_intimacao) && dlg.v.dias && (
            <p className="text-xs text-muted-foreground">Data final calculada: {fmtData(somarDias(dlg.v.data_ciencia || dlg.v.data_intimacao, dlg.v.dias, dlg.v.dias_uteis !== false))}</p>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setDlg(null)}>Cancelar</Button><Button onClick={salvarDlg}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!ia} onOpenChange={(o) => !o && setIa(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{ia?.modo === "explicar" ? "Mensagem para o cliente" : ia?.modo === "peticao" ? "Minuta de petição" : "Análise do processo"}</DialogTitle></DialogHeader>
          {ia?.modo === "explicar" ? <Textarea rows={8} value={ia.texto} onChange={(e) => setIa({ ...ia, texto: e.target.value })} />
            : <div className="prose prose-sm dark:prose-invert max-w-none"><ReactMarkdown>{ia?.texto ?? ""}</ReactMarkdown></div>}
          {ia?.docs && ia.modo !== "explicar" && <p className="text-xs text-muted-foreground">Documentos do cliente consultados: {ia.docs.length || "nenhum encontrado"}</p>}
          <DialogFooter><Button variant="outline" onClick={() => { navigator.clipboard.writeText(ia?.texto ?? ""); toast.success("Copiado"); }}><Copy className="w-4 h-4 mr-1" />Copiar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
