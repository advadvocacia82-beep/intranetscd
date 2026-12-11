import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Eye, Loader2, Megaphone, Pause, Play, Plus, Rocket, Trash2, Users, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useRespostasRapidas } from "@/hooks/useRespostasRapidas";
import { diaMais } from "@/lib/crm/followups";
import { formatarTelefone } from "../../../supabase/functions/_shared/potenciais-core";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";

type TipoPublico = "potenciais" | "etapas" | "sem_resposta";
interface Publico { tipo: TipoPublico; de?: string; ate?: string; min_mensagens?: number; etapas?: string[]; dias_sem_resposta?: number }
interface Campanha {
  id: string; nome: string; publico: Publico; resposta_id: string | null; incluir_saida: boolean; status: string;
  limite_diario: number; intervalo_min_seg: number; intervalo_max_seg: number; hora_inicio: string; hora_fim: string;
  total: number; criado_em: string; aprovado_em: string | null; concluido_em: string | null; ultimo_envio_em: string | null;
}

const STATUS: Record<string, { rotulo: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  rascunho: { rotulo: "Rascunho", variant: "outline" },
  aprovada: { rotulo: "Enviando", variant: "default" },
  pausada: { rotulo: "Pausada", variant: "secondary" },
  concluida: { rotulo: "Concluída", variant: "secondary" },
  cancelada: { rotulo: "Cancelada", variant: "destructive" },
};

const tabela = (n: string) => supabase.from(n as any) as any;
const erroMsg = (e: any) => e?.message || String(e);

function descreverPublico(p: Publico, stageLabels: Record<string, string>) {
  if (p.tipo === "potenciais") return `Potenciais leads de ${p.de?.split("-").reverse().join("/")} a ${p.ate?.split("-").reverse().join("/")} (${p.min_mensagens}+ msgs)`;
  if (p.tipo === "etapas") return `Etapas: ${(p.etapas || []).map((e) => stageLabels[e] || e).join(", ")}`;
  return `Sem resposta há ${p.dias_sem_resposta}+ dias`;
}

/** Remarketing: campanhas com aprovação, limite diário, horário, intervalo aleatório e opt-out. */
export function RemarketingPainel({ stageLabels }: { stageLabels: Record<string, string> }) {
  const qc = useQueryClient();
  const { isAdmin } = useUserRole();
  const { respostas } = useRespostasRapidas("comercial");
  const [editando, setEditando] = useState<Campanha | null | "nova">(null);
  const [verDest, setVerDest] = useState<Campanha | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const { data: campanhas = [], isLoading } = useQuery({
    queryKey: ["crm-remarketing-campanhas"],
    refetchOnMount: "always",
    refetchInterval: 60_000,
    queryFn: async () => {
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
      return (await fetchAllPaginated((from, to) =>
        tabela("crm_remarketing_campanhas").select("*").order("criado_em", { ascending: false }).order("id").range(from, to))) as Campanha[];
    },
  });
  const ids = campanhas.filter((c) => c.status !== "rascunho").map((c) => c.id);
  const { data: estat = {} } = useQuery({
    queryKey: ["crm-remarketing-estat", ids.join(",")],
    enabled: ids.length > 0,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
      const linhas = await fetchAllPaginated((from, to) =>
        tabela("crm_remarketing_destinatarios").select("campanha_id, status, respondeu_em")
          .in("campanha_id", ids).order("id").range(from, to));
      const m: Record<string, { enviado: number; erro: number; pulado: number; respostas: number }> = {};
      for (const l of linhas as any[]) {
        const x = (m[l.campanha_id] ||= { enviado: 0, erro: 0, pulado: 0, respostas: 0 });
        if (l.status === "enviado") x.enviado++;
        if (l.status === "erro") x.erro++;
        if (l.status === "pulado") x.pulado++;
        if (l.respondeu_em) x.respostas++;
      }
      return m;
    },
  });
  const { data: optouts = 0 } = useQuery({
    queryKey: ["crm-remarketing-optout-count"],
    queryFn: async () => {
      const { count } = await tabela("crm_remarketing_optout").select("telefone_chave", { count: "exact", head: true });
      return count ?? 0;
    },
  });
  const respPorId = useMemo(() => new Map(respostas.map((r) => [r.id, r])), [respostas]);
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["crm-remarketing-campanhas"] });
    qc.invalidateQueries({ queryKey: ["crm-remarketing-estat"] });
  };

  const mudarStatus = async (c: Campanha, status: string) => {
    if (status === "cancelada" && !confirm(`Cancelar a campanha "${c.nome}"? Quem ainda não recebeu não vai receber.`)) return;
    setOcupado(c.id);
    const { error } = await tabela("crm_remarketing_campanhas").update({ status }).eq("id", c.id);
    setOcupado(null);
    if (error) toast.error(erroMsg(error)); else recarregar();
  };
  const aprovar = async (c: Campanha) => {
    const { data: prev, error: e1 } = await (supabase.rpc as any)("crm_remarketing_publico", { p_publico: c.publico, p_campanha: c.id });
    if (e1) return toast.error(erroMsg(e1));
    const n = (prev || []).length;
    if (!n) return toast.error("O público desta campanha está vazio.");
    const dias = Math.ceil(n / c.limite_diario);
    if (!confirm(`Aprovar e iniciar "${c.nome}"?\n\n${n} pessoa(s) vão receber a mensagem /${respPorId.get(c.resposta_id || "")?.codigo || "?"}.\nAté ${c.limite_diario} por dia, das ${c.hora_inicio} às ${c.hora_fim}, em dias úteis (≈ ${dias} dia(s)).\n\nDepois de aprovada, o público e a mensagem não mudam.`)) return;
    setOcupado(c.id);
    const { data, error } = await (supabase.rpc as any)("crm_remarketing_aprovar", { p_campanha: c.id });
    setOcupado(null);
    if (error) return toast.error(erroMsg(error));
    toast.success(`Campanha aprovada: ${data} destinatário(s). O envio começa no próximo horário permitido.`);
    recarregar();
  };
  const excluir = async (c: Campanha) => {
    if (!confirm(`Excluir o rascunho "${c.nome}"?`)) return;
    const { error } = await tabela("crm_remarketing_campanhas").delete().eq("id", c.id);
    if (error) toast.error(erroMsg(error)); else recarregar();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-muted-foreground max-w-3xl">
          Campanhas pelo WhatsApp Comercial. Só saem depois de aprovadas, em dia útil e no horário escolhido, com limite por dia e
          intervalo entre mensagens. Quem responder <b>SAIR</b> nunca mais recebe; clientes e desqualificados ficam de fora.
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1"><Ban className="h-3 w-3" />{optouts} pediram para sair</Badge>
          {isAdmin && <Button size="sm" onClick={() => setEditando("nova")}><Plus className="h-4 w-4 mr-1" />Nova campanha</Button>}
        </div>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</p>}
      {!isLoading && !campanhas.length && (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">
          <Megaphone className="h-8 w-8 mx-auto mb-2 opacity-60" />Nenhuma campanha ainda.
        </CardContent></Card>
      )}

      <div className="grid gap-3 xl:grid-cols-2">
        {campanhas.map((c) => {
          const s = estat[c.id] || { enviado: 0, erro: 0, pulado: 0, respostas: 0 };
          const feitos = s.enviado + s.erro + s.pulado;
          const r = c.resposta_id ? respPorId.get(c.resposta_id) : null;
          const st = STATUS[c.status] || { rotulo: c.status, variant: "outline" as const };
          return (
            <Card key={c.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex flex-wrap items-center gap-2">
                  {c.nome}<Badge variant={st.variant}>{st.rotulo}</Badge>
                </CardTitle>
                <p className="text-xs text-muted-foreground">{descreverPublico(c.publico, stageLabels)}</p>
                <p className="text-xs text-muted-foreground">
                  Mensagem: {r ? <span className="font-mono">/{r.codigo}</span> : "—"} · até {c.limite_diario}/dia · {c.hora_inicio}–{c.hora_fim}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {c.status !== "rascunho" && (
                  <>
                    <Progress value={c.total ? (feitos / c.total) * 100 : 0} />
                    <div className="grid grid-cols-4 gap-2 text-center text-xs">
                      <div><div className="text-base font-semibold">{s.enviado}/{c.total}</div>enviadas</div>
                      <div><div className="text-base font-semibold text-emerald-600">{s.respostas}</div>responderam</div>
                      <div><div className="text-base font-semibold">{s.pulado}</div>puladas</div>
                      <div><div className={`text-base font-semibold ${s.erro ? "text-destructive" : ""}`}>{s.erro}</div>erros</div>
                    </div>
                  </>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {c.status !== "rascunho" && (
                    <Button size="sm" variant="outline" className="h-8" onClick={() => setVerDest(c)}><Users className="h-3.5 w-3.5 mr-1" />Destinatários</Button>
                  )}
                  {isAdmin && c.status === "rascunho" && (
                    <>
                      <Button size="sm" variant="outline" className="h-8" onClick={() => setEditando(c)}>Editar</Button>
                      <Button size="sm" className="h-8" disabled={ocupado === c.id} onClick={() => aprovar(c)}>
                        {ocupado === c.id ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Rocket className="h-3.5 w-3.5 mr-1" />}Aprovar e iniciar
                      </Button>
                      <Button size="sm" variant="ghost" className="h-8" onClick={() => excluir(c)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </>
                  )}
                  {isAdmin && c.status === "aprovada" && (
                    <Button size="sm" variant="outline" className="h-8" disabled={ocupado === c.id} onClick={() => mudarStatus(c, "pausada")}><Pause className="h-3.5 w-3.5 mr-1" />Pausar</Button>
                  )}
                  {isAdmin && c.status === "pausada" && (
                    <Button size="sm" className="h-8" disabled={ocupado === c.id} onClick={() => mudarStatus(c, "aprovada")}><Play className="h-3.5 w-3.5 mr-1" />Retomar</Button>
                  )}
                  {isAdmin && (c.status === "aprovada" || c.status === "pausada") && (
                    <Button size="sm" variant="ghost" className="h-8 text-destructive" disabled={ocupado === c.id} onClick={() => mudarStatus(c, "cancelada")}><X className="h-3.5 w-3.5 mr-1" />Cancelar</Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {editando && (
        <EditorCampanha
          campanha={editando === "nova" ? null : editando}
          stageLabels={stageLabels}
          onClose={() => setEditando(null)}
          onSalvo={() => { setEditando(null); recarregar(); }}
        />
      )}
      {verDest && <Destinatarios campanha={verDest} onClose={() => setVerDest(null)} />}
    </div>
  );
}

function EditorCampanha({
  campanha, stageLabels, onClose, onSalvo,
}: { campanha: Campanha | null; stageLabels: Record<string, string>; onClose: () => void; onSalvo: () => void }) {
  const { user } = useAuth();
  const { respostas } = useRespostasRapidas("comercial");
  const [c, setC] = useState<Partial<Campanha>>(campanha ?? {
    nome: "", incluir_saida: true, limite_diario: 40, intervalo_min_seg: 25, intervalo_max_seg: 60, hora_inicio: "09:00", hora_fim: "18:00",
    publico: { tipo: "potenciais", de: diaMais(-6), ate: diaMais(0), min_mensagens: 7, etapas: ["reativacao"], dias_sem_resposta: 3 },
  });
  const [previa, setPrevia] = useState<any[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const p = c.publico as Publico;
  const setP = (x: Partial<Publico>) => { setC((v) => ({ ...v, publico: { ...(v.publico as Publico), ...x } })); setPrevia(null); };
  const set = (x: Partial<Campanha>) => setC((v) => ({ ...v, ...x }));
  const ativas = respostas.filter((r) => r.ativo);

  const verPublico = async () => {
    setCarregando(true);
    const { data, error } = await (supabase.rpc as any)("crm_remarketing_publico", { p_publico: p, p_campanha: campanha?.id ?? null });
    setCarregando(false);
    if (error) return toast.error(erroMsg(error));
    setPrevia(data || []);
  };
  const salvar = async () => {
    if (!c.nome?.trim()) return toast.error("Dê um nome para a campanha.");
    if (!c.resposta_id) return toast.error("Escolha a mensagem (resposta rápida do Comercial).");
    if (p.tipo === "etapas" && !(p.etapas || []).length) return toast.error("Escolha ao menos uma etapa.");
    if ((c.intervalo_max_seg ?? 0) < (c.intervalo_min_seg ?? 0)) return toast.error("O intervalo máximo deve ser maior que o mínimo.");
    setSalvando(true);
    const dados = {
      nome: c.nome.trim(), publico: p, resposta_id: c.resposta_id, incluir_saida: !!c.incluir_saida,
      limite_diario: c.limite_diario, intervalo_min_seg: c.intervalo_min_seg, intervalo_max_seg: c.intervalo_max_seg,
      hora_inicio: c.hora_inicio, hora_fim: c.hora_fim,
    };
    const { error } = campanha
      ? await tabela("crm_remarketing_campanhas").update(dados).eq("id", campanha.id)
      : await tabela("crm_remarketing_campanhas").insert({ ...dados, status: "rascunho", criado_por: user?.id });
    setSalvando(false);
    if (error) return toast.error(erroMsg(error));
    toast.success("Campanha salva como rascunho. Revise o público e aprove para iniciar.");
    onSalvo();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{campanha ? "Editar campanha" : "Nova campanha de remarketing"}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div><Label className="text-xs">Nome</Label>
            <Input className="h-9 mt-1" value={c.nome || ""} onChange={(e) => set({ nome: e.target.value })} placeholder="Ex.: Reativação dezembro – BPC idoso" /></div>

          <div className="rounded-lg border p-3 space-y-3">
            <div className="text-sm font-medium">Público</div>
            <Select value={p.tipo} onValueChange={(v) => setP({ tipo: v as TipoPublico })}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="potenciais">Potenciais leads de um período</SelectItem>
                <SelectItem value="etapas">Leads em etapas do funil</SelectItem>
                <SelectItem value="sem_resposta">Leads sem responder há X dias</SelectItem>
              </SelectContent>
            </Select>
            {p.tipo === "potenciais" && (
              <div className="grid grid-cols-3 gap-2">
                <div><Label className="text-xs">De</Label><Input type="date" className="h-9 mt-1" value={p.de || ""} onChange={(e) => setP({ de: e.target.value })} /></div>
                <div><Label className="text-xs">Até</Label><Input type="date" className="h-9 mt-1" value={p.ate || ""} onChange={(e) => setP({ ate: e.target.value })} /></div>
                <div><Label className="text-xs">Mín. msgs</Label><Input type="number" min={1} className="h-9 mt-1" value={p.min_mensagens ?? 7} onChange={(e) => setP({ min_mensagens: Number(e.target.value) || 1 })} /></div>
              </div>
            )}
            {p.tipo === "etapas" && (
              <div className="grid sm:grid-cols-2 gap-1.5">
                {Object.entries(stageLabels).map(([slug, nome]) => (
                  <label key={slug} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={(p.etapas || []).includes(slug)}
                      onCheckedChange={(v) => setP({ etapas: v ? [...(p.etapas || []), slug] : (p.etapas || []).filter((x) => x !== slug) })} />
                    {nome}
                  </label>
                ))}
              </div>
            )}
            {p.tipo === "sem_resposta" && (
              <div className="w-40"><Label className="text-xs">Dias sem responder</Label>
                <Input type="number" min={1} className="h-9 mt-1" value={p.dias_sem_resposta ?? 3} onChange={(e) => setP({ dias_sem_resposta: Number(e.target.value) || 1 })} /></div>
            )}
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={verPublico} disabled={carregando}>
                {carregando ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Eye className="h-3.5 w-3.5 mr-1" />}Ver público
              </Button>
              {previa && <span className="text-sm"><b>{previa.length}</b> pessoa(s) receberiam</span>}
            </div>
            {previa && previa.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded border text-xs">
                {previa.slice(0, 100).map((x: any) => (
                  <div key={x.conversation_id} className="flex justify-between gap-2 px-2 py-1 border-b last:border-0">
                    <span className="truncate">{x.nome || "Sem nome"}</span>
                    <span className="text-muted-foreground whitespace-nowrap">{formatarTelefone(x.telefone)}{x.etapa ? ` · ${stageLabels[x.etapa] || x.etapa}` : ""}</span>
                  </div>
                ))}
                {previa.length > 100 && <div className="px-2 py-1 text-muted-foreground">…e mais {previa.length - 100}</div>}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground">
              Ficam de fora automaticamente: quem pediu SAIR, clientes (contrato assinado/protocolado), desqualificados e quem recebeu remarketing nos últimos 7 dias.
            </p>
          </div>

          <div className="rounded-lg border p-3 space-y-3">
            <div className="text-sm font-medium">Mensagem</div>
            <Select value={c.resposta_id || ""} onValueChange={(v) => set({ resposta_id: v })}>
              <SelectTrigger className="h-9"><SelectValue placeholder="Escolha uma resposta rápida do Comercial" /></SelectTrigger>
              <SelectContent>
                {ativas.map((r) => <SelectItem key={r.id} value={r.id}>/{r.codigo}{r.titulo ? ` · ${r.titulo}` : ""}{r.tipo === "audio" ? " 🎤" : ""}</SelectItem>)}
              </SelectContent>
            </Select>
            {c.resposta_id && (() => {
              const r = respostas.find((x) => x.id === c.resposta_id);
              return r ? <p className="text-xs whitespace-pre-wrap rounded bg-muted/50 p-2">{r.tipo === "texto" ? r.conteudo : `${r.tipo === "audio" ? "🎤 Áudio" : "📎 Arquivo"}: ${r.arquivo_nome}`}</p> : null;
            })()}
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={!!c.incluir_saida} onCheckedChange={(v) => set({ incluir_saida: v })} />
              Adicionar “Para não receber mais mensagens, responda SAIR.” (texto)
            </label>
          </div>

          <div className="rounded-lg border p-3 space-y-2">
            <div className="text-sm font-medium">Ritmo (proteção do número)</div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              <div><Label className="text-xs">Por dia</Label><Input type="number" min={1} max={300} className="h-9 mt-1" value={c.limite_diario} onChange={(e) => set({ limite_diario: Number(e.target.value) || 1 })} /></div>
              <div><Label className="text-xs">Intervalo mín (s)</Label><Input type="number" min={10} className="h-9 mt-1" value={c.intervalo_min_seg} onChange={(e) => set({ intervalo_min_seg: Number(e.target.value) || 10 })} /></div>
              <div><Label className="text-xs">Intervalo máx (s)</Label><Input type="number" min={10} className="h-9 mt-1" value={c.intervalo_max_seg} onChange={(e) => set({ intervalo_max_seg: Number(e.target.value) || 10 })} /></div>
              <div><Label className="text-xs">Das</Label><Input type="time" className="h-9 mt-1" value={c.hora_inicio} onChange={(e) => set({ hora_inicio: e.target.value })} /></div>
              <div><Label className="text-xs">Até</Label><Input type="time" className="h-9 mt-1" value={c.hora_fim} onChange={(e) => set({ hora_fim: e.target.value })} /></div>
            </div>
            <p className="text-[11px] text-muted-foreground">Recomendado para números comuns: até 40 por dia, 25–60 s entre mensagens, só em dias úteis.</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Salvar rascunho</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Destinatarios({ campanha, onClose }: { campanha: Campanha; onClose: () => void }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["crm-remarketing-dest", campanha.id],
    refetchOnMount: "always",
    queryFn: async () => {
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
      return (await fetchAllPaginated((from, to) =>
        tabela("crm_remarketing_destinatarios").select("*").eq("campanha_id", campanha.id)
          .order("criado_em").order("id").range(from, to))) as any[];
    },
  });
  const quando = (iso: string | null) => iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Destinatários · {campanha.nome}</DialogTitle></DialogHeader>
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : (
          <Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Telefone</TableHead><TableHead>Situação</TableHead><TableHead>Enviado</TableHead><TableHead>Respondeu</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="max-w-[180px] truncate">{d.nome || "Sem nome"}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatarTelefone(d.telefone)}</TableCell>
                  <TableCell>
                    <Badge variant={d.status === "enviado" ? "secondary" : d.status === "erro" ? "destructive" : "outline"} title={d.motivo || ""}>{d.status}</Badge>
                    {d.motivo && <div className="text-[10px] text-muted-foreground max-w-[200px] truncate" title={d.motivo}>{d.motivo}</div>}
                  </TableCell>
                  <TableCell className="text-xs">{quando(d.enviado_em)}</TableCell>
                  <TableCell className="text-xs">{d.respondeu_em ? <span className="text-emerald-600 font-medium">{quando(d.respondeu_em)}</span> : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <DialogFooter><Button variant="outline" onClick={onClose}>Fechar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
