import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, FileText, Image as ImageIcon, Loader2, Mic, Pencil, Plus, Square, Trash2, Upload,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { BUCKET_RESPOSTAS, urlTemporaria, useRespostasRapidas, type SetorWa } from "@/hooks/useRespostasRapidas";
import {
  codigoValido, normalizarCodigo, ordenarRespostas, preencherVariaveis, tipoPorArquivo,
  type RespostaRapida, type TipoResposta,
} from "@/lib/whatsapp/respostasRapidas";

const ICONE = { texto: null, audio: Mic, imagem: ImageIcon, arquivo: FileText } as const;
const MAX_ARQUIVO = 16 * 1024 * 1024; // limite do WhatsApp para mídia

const tabela = (nome: string) => supabase.from(nome as any) as any;
const erroTexto = (e: any) =>
  /ux_wa_respostas_rapidas_codigo|duplicate key/i.test(String(e?.message)) ? "Já existe uma resposta com esse código." : e?.message || String(e);

interface Rascunho {
  id?: string;
  codigo: string;
  titulo: string;
  etapa_id: string | null;
  tipo: TipoResposta;
  conteudo: string;
  arquivo_path: string | null;
  arquivo_nome: string | null;
  arquivo_mime: string | null;
  ativo: boolean;
}

const VAZIO: Rascunho = {
  codigo: "", titulo: "", etapa_id: null, tipo: "texto", conteudo: "",
  arquivo_path: null, arquivo_nome: null, arquivo_mime: null, ativo: true,
};

/** Cadastro da biblioteca de respostas rápidas do setor: etapas do funil + mensagens (texto, áudio, arquivo). */
export function RespostasRapidasConfig({ setor }: { setor: SetorWa }) {
  const { user } = useAuth();
  const { etapas, respostas, isLoading, recarregar } = useRespostasRapidas(setor);
  const [novaEtapa, setNovaEtapa] = useState("");
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const ordenadas = useMemo(() => ordenarRespostas(respostas, etapas), [respostas, etapas]);

  const addEtapa = async () => {
    const nome = novaEtapa.trim();
    if (!nome) return;
    const ordem = etapas.reduce((m, e) => Math.max(m, e.ordem), 0) + 1;
    const { error } = await tabela("wa_respostas_etapas").insert({ setor, nome, ordem, criado_por: user?.id });
    if (error) return toast({ title: "Erro", description: erroTexto(error), variant: "destructive" });
    setNovaEtapa("");
    recarregar();
  };
  const renomearEtapa = async (id: string, nome: string) => {
    if (!nome.trim()) return;
    const { error } = await tabela("wa_respostas_etapas").update({ nome: nome.trim() }).eq("id", id);
    if (error) toast({ title: "Erro", description: erroTexto(error), variant: "destructive" });
    recarregar();
  };
  const moverEtapa = async (i: number, dir: -1 | 1) => {
    const a = etapas[i], b = etapas[i + dir];
    if (!a || !b) return;
    await Promise.all([
      tabela("wa_respostas_etapas").update({ ordem: b.ordem }).eq("id", a.id),
      tabela("wa_respostas_etapas").update({ ordem: a.ordem }).eq("id", b.id),
    ]);
    recarregar();
  };
  const apagarEtapa = async (id: string) => {
    if (!confirm("Apagar a etapa? As respostas dela ficam como \"Sem etapa\".")) return;
    const { error } = await tabela("wa_respostas_etapas").delete().eq("id", id);
    if (error) toast({ title: "Erro", description: erroTexto(error), variant: "destructive" });
    recarregar();
  };

  const moverResposta = async (r: RespostaRapida, dir: -1 | 1) => {
    const mesmas = ordenadas.filter((x) => x.etapa_id === r.etapa_id);
    const i = mesmas.findIndex((x) => x.id === r.id);
    const outra = mesmas[i + dir];
    if (!outra) return;
    // reordena a etapa inteira com índices novos (evita empate de ordem)
    const nova = [...mesmas];
    nova.splice(i, 1);
    nova.splice(i + dir, 0, r);
    await Promise.all(nova.map((x, k) => tabela("wa_respostas_rapidas").update({ ordem: k + 1 }).eq("id", x.id)));
    recarregar();
  };
  const alternarAtivo = async (r: RespostaRapida, ativo: boolean) => {
    const { error } = await tabela("wa_respostas_rapidas").update({ ativo, atualizado_em: new Date().toISOString() }).eq("id", r.id);
    if (error) toast({ title: "Erro", description: erroTexto(error), variant: "destructive" });
    recarregar();
  };
  const apagarResposta = async (r: RespostaRapida) => {
    if (!confirm(`Apagar a resposta /${r.codigo}?`)) return;
    const { error } = await tabela("wa_respostas_rapidas").delete().eq("id", r.id);
    if (error) return toast({ title: "Erro", description: erroTexto(error), variant: "destructive" });
    if (r.arquivo_path) await supabase.storage.from(BUCKET_RESPOSTAS).remove([r.arquivo_path]);
    recarregar();
  };

  const grupos: Array<{ id: string | null; nome: string }> = [
    ...etapas.map((e) => ({ id: e.id as string | null, nome: e.nome })),
    { id: null, nome: "Sem etapa" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Respostas rápidas · {setor === "comercial" ? "Comercial" : "Escritório"}</p>
          <p className="text-xs text-muted-foreground">
            No chat, digite <b>/</b> e o código. Variáveis: <code>{"{primeiro_nome}"}</code>, <code>{"{nome}"}</code>, <code>{"{atendente}"}</code>.
          </p>
        </div>
        <Button size="sm" onClick={() => setEditando({ ...VAZIO })}><Plus className="h-4 w-4 mr-1" />Nova resposta</Button>
      </div>

      {/* Etapas do funil */}
      <div className="rounded-lg border p-3 space-y-2">
        <Label className="text-xs">Etapas do funil (ordem em que aparecem)</Label>
        {etapas.map((e, i) => (
          <div key={e.id} className="flex items-center gap-1.5">
            <Input className="h-8" defaultValue={e.nome} onBlur={(ev) => ev.target.value !== e.nome && renomearEtapa(e.id, ev.target.value)} />
            <Button size="icon" variant="ghost" className="h-8 w-8" disabled={i === 0} onClick={() => moverEtapa(i, -1)} aria-label="Subir etapa"><ArrowUp className="h-3.5 w-3.5" /></Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" disabled={i === etapas.length - 1} onClick={() => moverEtapa(i, 1)} aria-label="Descer etapa"><ArrowDown className="h-3.5 w-3.5" /></Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => apagarEtapa(e.id)} aria-label="Apagar etapa"><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>
        ))}
        <div className="flex gap-1.5">
          <Input className="h-8" placeholder="Nova etapa (ex.: Cadência SDR – Dia 1)" value={novaEtapa}
            onChange={(e) => setNovaEtapa(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addEtapa()} />
          <Button size="sm" variant="outline" className="h-8" onClick={addEtapa} disabled={!novaEtapa.trim()}>Adicionar</Button>
        </div>
      </div>

      {/* Respostas por etapa */}
      {isLoading && <p className="text-xs text-muted-foreground">Carregando…</p>}
      {grupos.map((g) => {
        const itens = ordenadas.filter((r) => (r.etapa_id ?? null) === g.id);
        if (!itens.length && g.id === null) return null;
        return (
          <div key={g.id ?? "sem"} className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g.nome}</div>
            {!itens.length && <p className="text-xs text-muted-foreground">Nenhuma resposta nesta etapa.</p>}
            {itens.map((r, k) => {
              const Icone = ICONE[r.tipo];
              return (
                <div key={r.id} className={`flex items-start gap-2 rounded-lg border p-2 ${r.ativo ? "" : "opacity-60"}`}>
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-xs font-semibold flex items-center gap-1.5">
                      /{r.codigo} {Icone && <Icone className="h-3 w-3 text-primary" />}
                      {r.titulo && <span className="font-sans font-normal text-muted-foreground truncate">· {r.titulo}</span>}
                    </div>
                    <div className="text-xs text-muted-foreground line-clamp-2">{r.conteudo || r.arquivo_nome}</div>
                  </div>
                  <Switch checked={r.ativo} onCheckedChange={(v) => alternarAtivo(r, v)} aria-label="Ativa" />
                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={k === 0} onClick={() => moverResposta(r, -1)} aria-label="Subir"><ArrowUp className="h-3.5 w-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={k === itens.length - 1} onClick={() => moverResposta(r, 1)} aria-label="Descer"><ArrowDown className="h-3.5 w-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditando({
                    id: r.id, codigo: r.codigo, titulo: r.titulo || "", etapa_id: r.etapa_id, tipo: r.tipo, conteudo: r.conteudo,
                    arquivo_path: r.arquivo_path, arquivo_nome: r.arquivo_nome, arquivo_mime: r.arquivo_mime, ativo: r.ativo,
                  })} aria-label="Editar"><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => apagarResposta(r)} aria-label="Apagar"><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              );
            })}
          </div>
        );
      })}

      {editando && (
        <EditorResposta
          setor={setor}
          inicial={editando}
          etapas={etapas}
          ordemNova={respostas.reduce((m, r) => Math.max(m, r.ordem), 0) + 1}
          onFechar={() => setEditando(null)}
          onSalvo={() => { setEditando(null); recarregar(); }}
        />
      )}
    </div>
  );
}

function EditorResposta({
  setor, inicial, etapas, ordemNova, onFechar, onSalvo,
}: {
  setor: SetorWa; inicial: Rascunho; etapas: { id: string; nome: string }[]; ordemNova: number;
  onFechar: () => void; onSalvo: () => void;
}) {
  const { user } = useAuth();
  const [r, setR] = useState<Rascunho>(inicial);
  const [salvando, setSalvando] = useState(false);
  const [enviandoArq, setEnviandoArq] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [previa, setPrevia] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const pedacos = useRef<Blob[]>([]);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Rascunho>) => setR((x) => ({ ...x, ...p }));

  useEffect(() => {
    let vivo = true;
    if (r.arquivo_path) urlTemporaria(r.arquivo_path).then((u) => vivo && setPrevia(u));
    else setPrevia(null);
    return () => { vivo = false; };
  }, [r.arquivo_path]);

  const subir = async (blob: Blob, nome: string, mime: string) => {
    if (blob.size > MAX_ARQUIVO) {
      toast({ title: "Arquivo grande demais", description: "O WhatsApp aceita até 16 MB.", variant: "destructive" });
      return;
    }
    setEnviandoArq(true);
    try {
      const ext = (nome.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
      const path = `${setor}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from(BUCKET_RESPOSTAS).upload(path, blob, { contentType: mime, upsert: false });
      if (error) throw error;
      const tipo = tipoPorArquivo(mime);
      set({ arquivo_path: path, arquivo_nome: nome, arquivo_mime: mime, tipo });
    } catch (e: any) {
      toast({ title: "Não foi possível enviar o arquivo", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setEnviandoArq(false);
    }
  };

  const gravar = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported?.("audio/ogg;codecs=opus") ? "audio/ogg;codecs=opus" : undefined;
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      pedacos.current = [];
      mr.ondataavailable = (ev) => ev.data.size > 0 && pedacos.current.push(ev.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const tipo = (mr.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(pedacos.current, { type: tipo });
        if (blob.size < 1024) return toast({ title: "Áudio vazio", description: "Grave novamente.", variant: "destructive" });
        await subir(blob, `audio-${r.codigo || "gravado"}.${tipo.includes("ogg") ? "ogg" : "webm"}`, tipo);
      };
      recRef.current = mr;
      mr.start();
      setGravando(true);
    } catch {
      toast({ title: "Microfone indisponível", description: "Permita o acesso ao microfone.", variant: "destructive" });
    }
  };
  const parar = () => { recRef.current?.stop(); recRef.current = null; setGravando(false); };

  const salvar = async () => {
    const codigo = normalizarCodigo(r.codigo);
    if (!codigoValido(codigo)) return toast({ title: "Código inválido", description: "Use letras, números, ponto, hífen ou _ (até 40).", variant: "destructive" });
    if (r.tipo === "texto" && !r.conteudo.trim()) return toast({ title: "Escreva a mensagem", variant: "destructive" });
    if (r.tipo !== "texto" && !r.arquivo_path) return toast({ title: "Grave ou envie o arquivo", variant: "destructive" });
    setSalvando(true);
    const dados = {
      setor, codigo, titulo: r.titulo.trim() || null, etapa_id: r.etapa_id, tipo: r.tipo,
      conteudo: r.tipo === "audio" ? "" : r.conteudo.trim(), ativo: r.ativo,
      arquivo_path: r.tipo === "texto" ? null : r.arquivo_path,
      arquivo_nome: r.tipo === "texto" ? null : r.arquivo_nome,
      arquivo_mime: r.tipo === "texto" ? null : r.arquivo_mime,
      atualizado_em: new Date().toISOString(),
    };
    const { error } = r.id
      ? await tabela("wa_respostas_rapidas").update(dados).eq("id", r.id)
      : await tabela("wa_respostas_rapidas").insert({ ...dados, ordem: ordemNova, criado_por: user?.id });
    setSalvando(false);
    if (error) return toast({ title: "Erro ao salvar", description: erroTexto(error), variant: "destructive" });
    // arquivo trocado: remove o antigo (não fica lixo no armazenamento)
    if (inicial.arquivo_path && inicial.arquivo_path !== dados.arquivo_path) {
      await supabase.storage.from(BUCKET_RESPOSTAS).remove([inicial.arquivo_path]);
    }
    toast({ title: "Resposta salva" });
    onSalvo();
  };

  const Icone = ICONE[r.tipo];
  // Cancelou depois de enviar um arquivo novo: apaga o arquivo que ficaria sem uso.
  const cancelar = async () => {
    if (gravando) return;
    if (r.arquivo_path && r.arquivo_path !== inicial.arquivo_path) {
      await supabase.storage.from(BUCKET_RESPOSTAS).remove([r.arquivo_path]);
    }
    onFechar();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && cancelar()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{r.id ? "Editar resposta" : "Nova resposta rápida"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Código (atalho)</Label>
              <Input className="h-9 font-mono" placeholder="D1-T1-M1.1" value={r.codigo} onChange={(e) => set({ codigo: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">Etapa</Label>
              <Select value={r.etapa_id ?? "sem"} onValueChange={(v) => set({ etapa_id: v === "sem" ? null : v })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sem">Sem etapa</SelectItem>
                  {etapas.map((e) => <SelectItem key={e.id} value={e.id}>{e.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="text-xs">Título (opcional, ajuda a achar)</Label>
            <Input className="h-9" value={r.titulo} onChange={(e) => set({ titulo: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">Tipo</Label>
            <Select value={r.tipo} onValueChange={(v) => set({ tipo: v as TipoResposta })}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="texto">Texto</SelectItem>
                <SelectItem value="audio">Áudio (vai como mensagem de voz)</SelectItem>
                <SelectItem value="imagem">Imagem</SelectItem>
                <SelectItem value="arquivo">Arquivo (PDF, documento…)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {r.tipo !== "texto" && (
            <div className="rounded-lg border p-3 space-y-2">
              <div className="flex flex-wrap gap-2">
                {r.tipo === "audio" && (
                  gravando ? (
                    <Button size="sm" variant="destructive" onClick={parar}><Square className="h-3.5 w-3.5 mr-1" />Parar gravação</Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={gravar} disabled={enviandoArq}><Mic className="h-3.5 w-3.5 mr-1" />Gravar áudio</Button>
                  )
                )}
                <Button size="sm" variant="outline" onClick={() => arquivoRef.current?.click()} disabled={enviandoArq || gravando}>
                  {enviandoArq ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1" />}
                  Enviar arquivo
                </Button>
                <input
                  ref={arquivoRef}
                  type="file"
                  className="hidden"
                  accept={r.tipo === "audio" ? "audio/*" : r.tipo === "imagem" ? "image/*" : "application/pdf,.doc,.docx,.xls,.xlsx,image/*,video/*"}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) subir(f, f.name, f.type || "application/octet-stream");
                  }}
                />
              </div>
              {gravando && <p className="text-xs text-destructive">● Gravando… clique em "Parar gravação" ao terminar.</p>}
              {r.arquivo_path && (
                <div className="space-y-1.5">
                  <div className="text-xs flex items-center gap-1.5">
                    {Icone && <Icone className="h-3.5 w-3.5 text-primary" />}{r.arquivo_nome}
                  </div>
                  {previa && r.tipo === "audio" && <audio controls src={previa} className="w-full h-9" />}
                  {previa && r.tipo === "imagem" && <img src={previa} alt="" className="max-h-40 rounded-md border" />}
                </div>
              )}
            </div>
          )}

          <div>
            <Label className="text-xs">{r.tipo === "texto" ? "Mensagem" : "Legenda (opcional; áudio não leva legenda)"}</Label>
            <Textarea rows={5} value={r.conteudo} onChange={(e) => set({ conteudo: e.target.value })} disabled={r.tipo === "audio"}
              placeholder="Olá, {primeiro_nome}! Aqui é {atendente}, da equipe…" />
            {r.conteudo && (
              <p className="text-[11px] text-muted-foreground mt-1">
                Exemplo: {preencherVariaveis(r.conteudo, { nome: "Mauro Ramos", atendente: "Sueli" })}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={r.ativo} onCheckedChange={(v) => set({ ativo: v })} /> <span className="text-sm">Ativa</span>
            {r.tipo !== "texto" && <Badge variant="outline" className="ml-auto">até 16 MB</Badge>}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={cancelar} disabled={gravando}>Cancelar</Button>
          <Button onClick={salvar} disabled={salvando || enviandoArq || gravando}>
            {salvando && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
