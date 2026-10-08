// Seção "Gerar Documentos Automáticos" do atendimento (resposta de formulário).
// Usa os modelos oficiais fixos com timbre; nada é inventado; cada geração/edição
// cria uma nova versão (nunca substitui a anterior) e registra no andamento.
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Scale,
  HandCoins,
  FileSignature,
  Package,
  Eye,
  Pencil,
  FileDown,
  FileText,
  CloudUpload,
  Loader2,
  AlertTriangle,
  Search,
  Folder,
  ChevronRight,
  ArrowLeft,
  UserCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePrecatorioClienteBusca, mascararDoc, type ClienteBusca } from "@/hooks/usePrecatorioClienteBusca";
import {
  TIPOS_DOCUMENTO,
  CAMPOS_QUALIFICACAO,
  extrairQualificacao,
  condicoesVazias,
  gerarDocumento,
  camposFaltantes,
  parseConteudo,
  type TipoDocumento,
  type Qualificacao,
  type CondicoesContrato,
} from "@/lib/formularios/documentosKit";
import { gerarDocx, gerarPdf, nomeArquivo, TIMBRE_URLS } from "@/lib/formularios/documentosKitExport";
import { toast } from "sonner";

interface DocGerado {
  id: string;
  resposta_id: string;
  tipo: TipoDocumento;
  versao: number;
  titulo: string;
  conteudo: string;
  dados: any;
  cliente_advbox_id: string | null;
  cliente_nome: string | null;
  drive_file_id: string | null;
  salvo_drive_em: string | null;
  user_email: string | null;
  created_at: string;
}

const ICONES: Record<TipoDocumento, typeof Scale> = {
  procuracao: Scale,
  hipossuficiencia: HandCoins,
  contrato: FileSignature,
};

const info = (t: TipoDocumento) => TIPOS_DOCUMENTO.find((x) => x.tipo === t)!;

interface Props {
  respostaId: string;
  dados: Record<string, unknown> | null;
  nome: string | null;
  cpf: string | null;
  /** Incrementar para abrir a revisão do kit completo (ex.: após cadastrar no ADVBox). */
  kitSinal?: number;
}

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function GerarDocumentosSection({ respostaId, dados, nome, cpf, kitSinal }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const chave = ["form-docs-gerados", respostaId];
  const lista = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("form_documentos_gerados")
        .select("*")
        .eq("resposta_id", respostaId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as DocGerado[];
    },
  });

  const [revisar, setRevisar] = useState<TipoDocumento[] | null>(null);
  const [q, setQ] = useState<Qualificacao>(() => extrairQualificacao(dados, { nome, cpf }));
  const [c, setC] = useState<CondicoesContrato>(condicoesVazias());
  const [gerando, setGerando] = useState(false);
  const [ver, setVer] = useState<DocGerado | null>(null);
  const [editar, setEditar] = useState<DocGerado | null>(null);
  const [textoEdit, setTextoEdit] = useState("");
  const [drive, setDrive] = useState<DocGerado | null>(null);
  const [baixando, setBaixando] = useState<string | null>(null);

  function abrir(tipos: TipoDocumento[]) {
    setQ(extrairQualificacao(dados, { nome, cpf }));
    setRevisar(tipos);
  }

  useEffect(() => {
    if (kitSinal) abrir(["procuracao", "hipossuficiencia", "contrato"]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitSinal]);

  async function evento(detalhe: string) {
    await (supabase as any).from("form_resposta_eventos").insert({
      resposta_id: respostaId,
      tipo: "documento",
      detalhe,
      user_id: user?.id ?? null,
    });
    qc.invalidateQueries({ queryKey: ["form-resposta"] });
  }

  async function proximaVersao(tipo: TipoDocumento) {
    const { data } = await (supabase as any)
      .from("form_documentos_gerados")
      .select("versao")
      .eq("resposta_id", respostaId)
      .eq("tipo", tipo)
      .order("versao", { ascending: false })
      .limit(1);
    return ((data?.[0]?.versao as number) ?? 0) + 1;
  }

  async function inserir(tipo: TipoDocumento, conteudo: string, extra: Record<string, unknown>) {
    const versao = await proximaVersao(tipo);
    const { error } = await (supabase as any).from("form_documentos_gerados").insert({
      resposta_id: respostaId,
      tipo,
      versao,
      titulo: info(tipo).titulo,
      conteudo,
      dados: extra,
      user_id: user?.id ?? null,
      user_email: user?.email ?? null,
    });
    if (error) throw error;
    return versao;
  }

  async function confirmarGeracao() {
    if (!revisar) return;
    setGerando(true);
    try {
      const feitos: string[] = [];
      for (const tipo of revisar) {
        const conteudo = gerarDocumento(tipo, q, c);
        const versao = await inserir(tipo, conteudo, {
          qualificacao: q,
          ...(tipo === "contrato" ? { condicoes: c } : {}),
          origem: "geracao",
        });
        feitos.push(`${info(tipo).titulo} (v${versao})`);
      }
      await evento(`Gerado: ${feitos.join(", ")}.`);
      toast.success(revisar.length > 1 ? "Kit de contratação gerado" : "Documento gerado");
      qc.invalidateQueries({ queryKey: chave });
      setRevisar(null);
    } catch (e) {
      toast.error("Não foi possível gerar: " + (e as Error).message);
    } finally {
      setGerando(false);
    }
  }

  async function salvarEdicao() {
    if (!editar) return;
    setGerando(true);
    try {
      const versao = await inserir(editar.tipo, textoEdit, {
        ...(editar.dados ?? {}),
        origem: "edicao",
        editado_de: editar.id,
      });
      await evento(`Editado: ${editar.titulo} — nova versão v${versao} (a v${editar.versao} foi mantida).`);
      toast.success(`Nova versão v${versao} salva`);
      qc.invalidateQueries({ queryKey: chave });
      setEditar(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGerando(false);
    }
  }

  async function exportar(d: DocGerado, ext: "docx" | "pdf") {
    setBaixando(d.id + ext);
    try {
      const blob = ext === "docx" ? await gerarDocx(d.conteudo) : await gerarPdf(d.conteudo);
      baixar(blob, nomeArquivo(`${info(d.tipo).arquivo}_v${d.versao}`, q.nome || nome, ext));
    } catch (e) {
      toast.error("Falha ao gerar o arquivo: " + (e as Error).message);
    } finally {
      setBaixando(null);
    }
  }

  const faltando = useMemo(() => {
    if (!revisar) return [] as string[];
    return Array.from(new Set(revisar.flatMap((t) => camposFaltantes(t, q, c))));
  }, [revisar, q, c]);

  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <FileSignature size={15} /> Gerar Documentos Automáticos
      </h3>
      <div className="grid gap-2 sm:grid-cols-3">
        {TIPOS_DOCUMENTO.map((t) => {
          const Icone = ICONES[t.tipo];
          return (
            <button
              key={t.tipo}
              type="button"
              onClick={() => abrir([t.tipo])}
              className="group flex items-center gap-3 rounded-2xl border border-border bg-card px-3 py-3 text-left text-sm shadow-sm transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icone size={18} />
              </span>
              <span className="font-medium leading-tight">Gerar {t.titulo.replace(" Ad Judicia", "")}</span>
            </button>
          );
        })}
      </div>
      <Button className="w-full rounded-2xl" onClick={() => abrir(["procuracao", "hipossuficiencia", "contrato"])}>
        <Package size={16} className="mr-2" /> Gerar Kit de Contratação
      </Button>

      {/* Documentos já gerados (histórico) */}
      {lista.isLoading ? (
        <p className="text-xs text-muted-foreground">Carregando documentos gerados…</p>
      ) : (lista.data ?? []).length > 0 ? (
        <ul className="space-y-1.5">
          {(lista.data ?? []).map((d) => {
            const Icone = ICONES[d.tipo];
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2 text-sm">
                <Icone size={15} className="text-primary" />
                <span className="min-w-0 flex-1 truncate">
                  {d.titulo} <span className="text-xs text-muted-foreground">v{d.versao} · {new Date(d.created_at).toLocaleString("pt-BR")}</span>
                </span>
                {d.dados?.origem === "edicao" && <Badge variant="outline" className="text-[10px]">editado</Badge>}
                {d.drive_file_id && <Badge variant="outline" className="text-[10px]">no Drive</Badge>}
                {d.cliente_nome && <Badge variant="outline" className="text-[10px]">{d.cliente_nome}</Badge>}
                <div className="flex gap-0.5">
                  <Button size="icon" variant="ghost" aria-label="Visualizar" title="Visualizar" onClick={() => setVer(d)}><Eye size={15} /></Button>
                  <Button size="icon" variant="ghost" aria-label="Editar" title="Editar" onClick={() => { setEditar(d); setTextoEdit(d.conteudo); }}><Pencil size={15} /></Button>
                  <Button size="icon" variant="ghost" aria-label="Baixar Word" title="Baixar Word" disabled={!!baixando} onClick={() => exportar(d, "docx")}>
                    {baixando === d.id + "docx" ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
                  </Button>
                  <Button size="icon" variant="ghost" aria-label="Baixar PDF" title="Baixar PDF" disabled={!!baixando} onClick={() => exportar(d, "pdf")}>
                    {baixando === d.id + "pdf" ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
                  </Button>
                  <Button size="icon" variant="ghost" aria-label="Salvar no Drive" title="Salvar no Drive" onClick={() => setDrive(d)}><CloudUpload size={15} /></Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* Revisão antes de gerar */}
      <Dialog open={!!revisar} onOpenChange={(v) => !v && setRevisar(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {revisar && revisar.length > 1 ? "Kit de Contratação — revisar dados" : revisar ? `${info(revisar[0]).titulo} — revisar dados` : ""}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Dados puxados do formulário. Confira, complete o que faltar e gere. O que ficar vazio sai em branco (____) para preencher à mão.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {CAMPOS_QUALIFICACAO.map((f) => (
              <div key={f.chave} className="space-y-1">
                <Label className="text-xs">{f.rotulo}</Label>
                <Input
                  value={q[f.chave]}
                  placeholder={f.chave === "nacionalidade" ? "brasileiro(a)" : ""}
                  onChange={(e) => setQ((x) => ({ ...x, [f.chave]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          {revisar?.includes("contrato") && (
            <div className="space-y-3 rounded-2xl border border-border bg-muted/30 p-3">
              <p className="text-sm font-semibold">Condições do contrato</p>
              <div className="space-y-1">
                <Label className="text-xs">Objeto da contratação</Label>
                <Textarea rows={2} value={c.objeto} placeholder="ex.: de indenização" onChange={(e) => setC({ ...c, objeto: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Honorários</Label>
                <Textarea rows={2} value={c.honorarios} placeholder="ex.: 30% do valor econômico obtido em ação de indenização" onChange={(e) => setC({ ...c, honorarios: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Forma de pagamento (opcional)</Label>
                <Textarea rows={2} value={c.forma_pagamento} placeholder="ex.: com entrada de R$ 400,00 em 18/08/2026 e o restante em 9 parcelas de R$ 400,00" onChange={(e) => setC({ ...c, forma_pagamento: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Instância</Label>
                  <Input value={c.instancia} onChange={(e) => setC({ ...c, instancia: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Foro</Label>
                  <Input value={c.foro} onChange={(e) => setC({ ...c, foro: e.target.value })} />
                </div>
              </div>
            </div>
          )}
          {faltando.length > 0 && (
            <Alert>
              <AlertTriangle size={16} />
              <AlertDescription>
                Ficarão em branco: {faltando.join(", ")}.
              </AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRevisar(null)}>Cancelar</Button>
            <Button onClick={confirmarGeracao} disabled={gerando}>
              {gerando && <Loader2 size={15} className="mr-2 animate-spin" />}
              {revisar && revisar.length > 1 ? "Gerar os 3 documentos" : "Gerar documento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Visualizar */}
      <Dialog open={!!ver} onOpenChange={(v) => !v && setVer(null)}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{ver?.titulo} · v{ver?.versao}</DialogTitle></DialogHeader>
          {ver && <PreviewA4 conteudo={ver.conteudo} />}
          <DialogFooter>
            {ver && (
              <>
                <Button variant="outline" onClick={() => exportar(ver, "docx")}><FileText size={15} className="mr-1.5" /> Baixar Word</Button>
                <Button variant="outline" onClick={() => exportar(ver, "pdf")}><FileDown size={15} className="mr-1.5" /> Baixar PDF</Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editar */}
      <Dialog open={!!editar} onOpenChange={(v) => !v && setEditar(null)}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader><DialogTitle>Editar {editar?.titulo}</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">
            Linha em branco separa parágrafos. Use **texto** para negrito. Ao salvar, cria uma nova versão; a anterior é mantida.
          </p>
          <div className="grid gap-3 lg:grid-cols-2">
            <Textarea className="min-h-[60vh] font-mono text-xs" value={textoEdit} onChange={(e) => setTextoEdit(e.target.value)} />
            <div className="max-h-[60vh] overflow-y-auto"><PreviewA4 conteudo={textoEdit} /></div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditar(null)}>Cancelar</Button>
            <Button onClick={salvarEdicao} disabled={gerando || textoEdit === editar?.conteudo}>
              {gerando && <Loader2 size={15} className="mr-2 animate-spin" />} Salvar nova versão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SalvarDocDrive
        doc={drive}
        nomeBusca={cpf || q.cpf || nome || q.nome}
        nomeCliente={q.nome || nome}
        onClose={() => setDrive(null)}
        onDone={async (msg) => { await evento(msg); qc.invalidateQueries({ queryKey: chave }); }}
      />
    </section>
  );
}

function PreviewA4({ conteudo }: { conteudo: string }) {
  const blocos = parseConteudo(conteudo);
  return (
    <div className="mx-auto w-full max-w-[640px] bg-white text-black shadow-md" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
      <img src={TIMBRE_URLS.cabecalho} alt="Timbre" className="block w-full" />
      <div className="space-y-2.5 px-10 py-6 text-[12px] leading-snug">
        {blocos.map((b, i) => (
          <p key={i} className={b.tipo === "paragrafo" ? "text-justify" : "text-center"} style={b.tipo === "titulo" ? { fontWeight: 700, fontSize: 13, marginBottom: 10 } : undefined}>
            {b.linhas.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {l.map((t, k) => (t.negrito ? <strong key={k}>{t.texto}</strong> : <span key={k}>{t.texto}</span>))}
              </span>
            ))}
          </p>
        ))}
      </div>
      <img src={TIMBRE_URLS.rodape} alt="Rodapé" className="block w-full" />
    </div>
  );
}

// ---------- Salvar no Drive (cliente confirmado + pasta escolhida) ----------
const FOLDER_MIME = "application/vnd.google-apps.folder";
async function driveOp(op: string, params: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke("google-drive-proxy", { body: { op, params } });
  if (error) throw new Error(error.message || "Erro ao acessar o Google Drive");
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as any;
}

function SalvarDocDrive({
  doc,
  nomeBusca,
  nomeCliente,
  onClose,
  onDone,
}: {
  doc: DocGerado | null;
  nomeBusca: string | null;
  nomeCliente: string | null;
  onClose: () => void;
  onDone: (msg: string) => Promise<void>;
}) {
  const open = !!doc;
  const [termo, setTermo] = useState("");
  const [cliente, setCliente] = useState<ClienteBusca | null>(null);
  const [confirmado, setConfirmado] = useState(false);
  const [pasta, setPasta] = useState<{ id: string; nome: string } | null>(null);
  const [trilha, setTrilha] = useState<{ id: string; nome: string }[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [iniciado, setIniciado] = useState<string | null>(null);

  if (open && iniciado !== doc!.id) {
    setIniciado(doc!.id);
    setTermo(nomeBusca || "");
    setCliente(null);
    setConfirmado(false);
    setPasta(null);
    setTrilha([]);
  }

  const busca = usePrecatorioClienteBusca(termo, open && !confirmado);
  const oficial = useQuery({
    queryKey: ["form-drive-oficial"],
    enabled: open && confirmado,
    queryFn: async () => (await driveOp("getOfficialFolder")) as { folderId: string; folderName: string },
    staleTime: 600000,
  });
  const candidatas = useQuery({
    queryKey: ["form-docs-drive-cand", cliente?.advbox_id, oficial.data?.folderId],
    enabled: open && confirmado && !!cliente && !!oficial.data?.folderId,
    queryFn: async () =>
      ((await driveOp("search", { query: (cliente!.name || "").split(" ")[0], inParent: oficial.data!.folderId, mimeType: FOLDER_MIME }))?.files ?? []) as { id: string; name: string }[],
  });
  const conteudo = useQuery({
    queryKey: ["form-drive-conteudo", pasta?.id],
    enabled: open && !!pasta?.id,
    queryFn: async () =>
      (((await driveOp("list", { folderId: pasta!.id }))?.files ?? []) as { id: string; name: string; mimeType: string }[]).filter((f) => f.mimeType === FOLDER_MIME),
  });

  function fechar() {
    setIniciado(null);
    onClose();
  }

  async function enviar() {
    if (!doc || !pasta || !cliente) return;
    setEnviando(true);
    try {
      const [docx, pdf] = await Promise.all([gerarDocx(doc.conteudo), gerarPdf(doc.conteudo)]);
      const base = `${info(doc.tipo).arquivo}_v${doc.versao}`;
      const ids: string[] = [];
      for (const [blob, ext, mime] of [
        [docx, "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
        [pdf, "pdf", "application/pdf"],
      ] as const) {
        const form = new FormData();
        form.append("file", new File([blob], nomeArquivo(base, nomeCliente || cliente.name, ext), { type: mime }));
        form.append("parentId", pasta.id);
        const { data, error } = await supabase.functions.invoke("google-drive-upload", { body: form });
        if (error) throw new Error(error.message);
        if ((data as any)?.error) throw new Error((data as any).error);
        ids.push((data as any)?.id);
      }
      await (supabase as any)
        .from("form_documentos_gerados")
        .update({
          drive_file_id: ids.join(","),
          drive_folder_id: pasta.id,
          salvo_drive_em: new Date().toISOString(),
          cliente_advbox_id: cliente.advbox_id,
          cliente_nome: cliente.name,
        })
        .eq("id", doc.id);
      await onDone(`${doc.titulo} v${doc.versao} salvo no Drive (Word e PDF) em "${pasta.nome}" — cliente ${cliente.name}.`);
      toast.success("Documento salvo no Drive (Word e PDF)");
      fechar();
    } catch (e) {
      toast.error("Falha ao salvar no Drive: " + (e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const btn = "flex w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm hover:border-primary/50";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && fechar()}>
      <DialogContent className="max-h-[88vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>Salvar no Drive — {doc?.titulo}</DialogTitle></DialogHeader>
        {!cliente || !confirmado ? (
          !cliente ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Confirme o cliente cadastrado. O documento fica vinculado a ele.</p>
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="CPF ou nome" />
              </div>
              {busca.isFetching && <p className="text-xs text-muted-foreground">Buscando…</p>}
              {!busca.isFetching && termo.trim().length >= 2 && !(busca.data ?? []).length && (
                <Alert><AlertTriangle size={16} /><AlertDescription>Cliente não encontrado no cadastro. Cadastre-o antes de salvar no Drive.</AlertDescription></Alert>
              )}
              {(busca.data ?? []).map((cl) => (
                <button key={cl.advbox_id} type="button" className={btn} onClick={() => setCliente(cl)}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{cl.name}</span>
                    <span className="block text-xs text-muted-foreground">{mascararDoc(cl.document) ?? "documento pendente"}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm">
                <p className="flex items-center gap-2 font-medium"><UserCheck size={16} className="text-primary" /> Confirma que é este cliente?</p>
                <p className="mt-1">{cliente.name}</p>
                <p className="text-xs text-muted-foreground">{mascararDoc(cliente.document) ?? "documento pendente"}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setCliente(null)}><ArrowLeft size={15} className="mr-1.5" /> Outro</Button>
                <Button onClick={() => setConfirmado(true)}>Confirmar cliente</Button>
              </div>
            </div>
          )
        ) : !pasta ? (
          <div className="space-y-2">
            {(oficial.isLoading || candidatas.isLoading) && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin" /> Consultando o Drive…</p>}
            {oficial.isError && <Alert variant="destructive"><AlertDescription>Não foi possível acessar a pasta do escritório.</AlertDescription></Alert>}
            <p className="text-sm text-muted-foreground">Escolha a pasta de <strong>{cliente.name}</strong>. Nenhuma pasta nova é criada.</p>
            {(candidatas.data ?? []).map((p) => (
              <button key={p.id} type="button" className={btn} onClick={() => setPasta({ id: p.id, nome: p.name })}>
                <Folder size={15} className="text-primary" /> <span className="truncate">{p.name}</span><ChevronRight size={14} className="ml-auto" />
              </button>
            ))}
            {oficial.data && (
              <button type="button" className={btn + " border-dashed"} onClick={() => setPasta({ id: oficial.data.folderId, nome: oficial.data.folderName })}>
                <Folder size={15} /> Abrir {oficial.data.folderName}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <Button variant="ghost" size="sm" onClick={() => { const t = [...trilha]; const ant = t.pop(); setTrilha(t); setPasta(ant ?? null); }}><ArrowLeft size={15} /></Button>
              <Folder size={15} className="text-primary" /><span className="truncate font-medium">{pasta.nome}</span>
            </div>
            {conteudo.isLoading ? (
              <p className="text-xs text-muted-foreground">Abrindo pasta…</p>
            ) : (
              (conteudo.data ?? []).map((p) => (
                <button key={p.id} type="button" className={btn} onClick={() => { setTrilha((t) => [...t, pasta]); setPasta({ id: p.id, nome: p.name }); }}>
                  <Folder size={15} className="text-muted-foreground" /> <span className="truncate">{p.name}</span><ChevronRight size={14} className="ml-auto" />
                </button>
              ))
            )}
            <Button className="w-full" onClick={enviar} disabled={enviando}>
              {enviando ? <Loader2 size={15} className="mr-2 animate-spin" /> : <CloudUpload size={15} className="mr-2" />}
              Salvar Word e PDF nesta pasta
            </Button>
          </div>
        )}
        <DialogFooter><Button variant="ghost" onClick={fechar}>Cancelar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
