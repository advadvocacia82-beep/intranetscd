import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Send, RefreshCw, Users, MessageSquare, Shield, Upload, Bell, FileText, Trash2 } from "lucide-react";

export default function PortalAdmin() {
  const [clientes, setClientes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [novoConvite, setNovoConvite] = useState({ nome: "", cpf: "", whatsapp: "" });
  const [runningCron, setRunningCron] = useState(false);
  const [docDialogOpen, setDocDialogOpen] = useState(false);
  const [docTarget, setDocTarget] = useState<any>(null);
  const [docProcessos, setDocProcessos] = useState<any[]>([]);
  const [docList, setDocList] = useState<any[]>([]);
  const [docProcessoId, setDocProcessoId] = useState<string>("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docUploading, setDocUploading] = useState(false);
  const [monitor, setMonitor] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const { toast } = useToast();

  const carregarMonitor = async () => {
    const [{ data: movs }, { data: lg }] = await Promise.all([
      supabase.from("portal_movimentacoes").select("id, texto_original, importante, notificado_whatsapp, created_at, portal_cliente_id").order("created_at", { ascending: false }).limit(20),
      supabase.from("portal_logs").select("*").order("created_at", { ascending: false }).limit(20),
    ]);
    setMonitor(movs ?? []);
    setLogs(lg ?? []);
  };

  useEffect(() => { carregarMonitor(); }, []);

  const carregar = async () => {
    setLoading(true);
    const { data } = await supabase.from("portal_clientes").select("*").order("created_at", { ascending: false });
    setClientes(data ?? []);
    setLoading(false);
  };
  useEffect(() => { carregar(); }, []);

  const enviarConvite = async () => {
    if (!novoConvite.whatsapp || !novoConvite.cpf) {
      toast({ variant: "destructive", title: "Dados obrigatórios", description: "Preencha CPF e WhatsApp." });
      return;
    }
    const { data: c, error } = await supabase.from("portal_convites").insert({
      nome: novoConvite.nome, cpf: novoConvite.cpf.replace(/\D/g, ""), whatsapp: novoConvite.whatsapp.replace(/\D/g, ""),
    }).select().single();
    if (error) { toast({ variant: "destructive", title: "Erro", description: error.message }); return; }
    const { error: fnErr } = await supabase.functions.invoke("portal-convite", { body: { convite_id: c.id } });
    if (fnErr) { toast({ variant: "destructive", title: "Erro ao enviar", description: fnErr.message }); return; }
    toast({ title: "Convite enviado!", description: "O cliente receberá o link no WhatsApp." });
    setNovoConvite({ nome: "", cpf: "", whatsapp: "" });
  };

  const sincronizar = async (portal_cliente_id: string) => {
    const { data, error } = await supabase.functions.invoke("portal-sync-processos", { body: { portal_cliente_id } });
    if (error) { toast({ variant: "destructive", title: "Erro", description: error.message }); return; }
    toast({ title: "Sincronizado", description: `${(data as any)?.processos ?? 0} processos vinculados.` });
    carregar();
  };

  const detectarMovs = async (portal_cliente_id: string) => {
    const { data, error } = await supabase.functions.invoke("portal-detect-movimentacoes", { body: { portal_cliente_id } });
    if (error) { toast({ variant: "destructive", title: "Erro", description: error.message }); return; }
    toast({ title: "Verificação concluída", description: `${(data as any)?.novas ?? 0} novas movimentações • ${(data as any)?.whatsapp ?? 0} avisos por WhatsApp.` });
  };

  const rodarCronGlobal = async () => {
    setRunningCron(true);
    try {
      const { data, error } = await supabase.functions.invoke("portal-cron-sync", { body: {} });
      if (error) throw error;
      const d = data as any;
      toast({ title: "Sync global concluído", description: `${d?.clientes ?? 0} clientes • ${d?.processos ?? 0} processos • ${d?.movs ?? 0} movs • ${d?.wa ?? 0} avisos` });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Erro", description: e.message });
    } finally { setRunningCron(false); }
  };

  const setStatus = async (id: string, status: string) => {
    await supabase.from("portal_clientes").update({ status }).eq("id", id);
    carregar();
  };

  const abrirDocs = async (c: any) => {
    setDocTarget(c);
    setDocDialogOpen(true);
    setDocFile(null); setDocProcessoId("");
    const [{ data: procs }, { data: docs }] = await Promise.all([
      supabase.from("portal_processos_vinculados").select("id, numero_processo, nome_simples").eq("portal_cliente_id", c.id),
      supabase.from("portal_documentos").select("*").eq("portal_cliente_id", c.id).order("created_at", { ascending: false }),
    ]);
    setDocProcessos(procs ?? []);
    setDocList(docs ?? []);
  };

  const uploadDoc = async () => {
    if (!docFile || !docTarget) return;
    setDocUploading(true);
    try {
      const path = `${docTarget.id}/${Date.now()}-${docFile.name.replace(/[^\w.-]+/g, "_")}`;
      const { error: upErr } = await supabase.storage.from("portal-documentos").upload(path, docFile, { upsert: false, contentType: docFile.type });
      if (upErr) throw upErr;
      const { error: insErr } = await supabase.from("portal_documentos").insert({
        portal_cliente_id: docTarget.id,
        processo_id: docProcessoId || null,
        nome: docFile.name,
        storage_path: path,
        mime_type: docFile.type,
        origem: "escritorio",
        autorizado: true,
      });
      if (insErr) throw insErr;
      toast({ title: "Documento enviado", description: docFile.name });
      const { data: docs } = await supabase.from("portal_documentos").select("*").eq("portal_cliente_id", docTarget.id).order("created_at", { ascending: false });
      setDocList(docs ?? []);
      setDocFile(null);
    } catch (e: any) {
      toast({ variant: "destructive", title: "Falha no upload", description: e.message });
    } finally { setDocUploading(false); }
  };

  const removerDoc = async (d: any) => {
    if (!confirm(`Remover "${d.nome}"?`)) return;
    await supabase.storage.from("portal-documentos").remove([d.storage_path]);
    await supabase.from("portal_documentos").delete().eq("id", d.id);
    setDocList((l) => l.filter((x) => x.id !== d.id));
  };

  const filtered = clientes.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return c.nome?.toLowerCase().includes(q) || c.cpf?.includes(q) || c.whatsapp?.includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-bold flex items-center gap-2"><Shield className="text-primary" /> Portal do Cliente — Administração</h1>
          <p className="text-sm text-muted-foreground">Gerencie clientes, envie convites, envie documentos e monitore avisos.</p>
        </div>
        <Button variant="outline" onClick={rodarCronGlobal} disabled={runningCron}>
          <RefreshCw size={14} className={`mr-2 ${runningCron ? "animate-spin" : ""}`} />
          Rodar sync global agora
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card><CardContent className="p-4 flex items-center gap-3"><Users className="text-primary" size={28} /><div><div className="text-2xl font-bold">{clientes.length}</div><div className="text-xs text-muted-foreground">Clientes cadastrados</div></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><Shield className="text-primary" size={28} /><div><div className="text-2xl font-bold">{clientes.filter(c => c.status === "ativo").length}</div><div className="text-xs text-muted-foreground">Ativos</div></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><MessageSquare className="text-primary" size={28} /><div><div className="text-2xl font-bold">{clientes.filter(c => c.status === "pendente").length}</div><div className="text-xs text-muted-foreground">Pendentes</div></div></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Enviar convite via WhatsApp</CardTitle></CardHeader>
        <CardContent className="grid md:grid-cols-4 gap-3">
          <Input placeholder="Nome" value={novoConvite.nome} onChange={(e) => setNovoConvite({ ...novoConvite, nome: e.target.value })} />
          <Input placeholder="CPF (só números)" value={novoConvite.cpf} onChange={(e) => setNovoConvite({ ...novoConvite, cpf: e.target.value })} />
          <Input placeholder="WhatsApp" value={novoConvite.whatsapp} onChange={(e) => setNovoConvite({ ...novoConvite, whatsapp: e.target.value })} />
          <Button onClick={enviarConvite}><Send size={14} className="mr-2" />Enviar</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Clientes ({filtered.length})</CardTitle>
          <Input placeholder="Buscar por nome, CPF ou WhatsApp..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        </CardHeader>
        <CardContent>
          {loading ? <p className="text-sm text-muted-foreground">Carregando...</p> : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Nenhum cliente encontrado.</p>
          ) : (
            <div className="space-y-2">
              {filtered.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 gap-2 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{c.nome}</span>
                      <Badge variant={c.status === "ativo" ? "default" : c.status === "bloqueado" ? "destructive" : "secondary"}>{c.status}</Badge>
                      {c.advbox_client_id && <Badge variant="outline" className="text-[10px]">ADVBox</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground">CPF: {c.cpf} • WA: {c.whatsapp} • Último acesso: {c.last_login_at ? new Date(c.last_login_at).toLocaleString("pt-BR") : "—"}</div>
                  </div>
                  <div className="flex gap-1 flex-wrap">
                    <Button size="sm" variant="ghost" onClick={() => sincronizar(c.id)} title="Sincronizar processos"><RefreshCw size={14} /></Button>
                    <Button size="sm" variant="ghost" onClick={() => detectarMovs(c.id)} title="Verificar novas movimentações"><Bell size={14} /></Button>
                    <Button size="sm" variant="ghost" onClick={() => abrirDocs(c)} title="Documentos"><FileText size={14} /></Button>
                    {c.status !== "bloqueado" ? (
                      <Button size="sm" variant="ghost" onClick={() => setStatus(c.id, "bloqueado")}>Bloquear</Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setStatus(c.id, "ativo")}>Reativar</Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={docDialogOpen} onOpenChange={setDocDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Documentos — {docTarget?.nome}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="p-3 rounded-lg border space-y-2">
              <div className="text-sm font-medium">Enviar novo documento</div>
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Select value={docProcessoId} onValueChange={setDocProcessoId}>
                  <SelectTrigger><SelectValue placeholder="Processo (opcional)" /></SelectTrigger>
                  <SelectContent>
                    {docProcessos.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.numero_processo || p.nome_simples || p.id.slice(0, 8)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input type="file" onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} />
                <Button onClick={uploadDoc} disabled={!docFile || docUploading}>
                  <Upload size={14} className="mr-2" />{docUploading ? "Enviando..." : "Enviar"}
                </Button>
              </div>
            </div>

            <div className="max-h-[300px] overflow-y-auto space-y-1">
              {docList.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">Nenhum documento enviado ainda.</p>
              ) : docList.map((d) => (
                <div key={d.id} className="flex items-center justify-between p-2 rounded border text-sm">
                  <div className="min-w-0">
                    <div className="truncate">{d.nome}</div>
                    <div className="text-xs text-muted-foreground">{d.origem} • {new Date(d.created_at).toLocaleString("pt-BR")}</div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => removerDoc(d)} className="text-destructive"><Trash2 size={14} /></Button>
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Últimas movimentações detectadas</CardTitle>
            <Button size="sm" variant="ghost" onClick={carregarMonitor}><RefreshCw size={14} /></Button>
          </CardHeader>
          <CardContent className="max-h-[320px] overflow-y-auto space-y-2">
            {monitor.length === 0 ? <p className="text-sm text-muted-foreground text-center py-6">Nenhuma movimentação registrada.</p> :
              monitor.map((m) => (
                <div key={m.id} className="p-2 rounded border text-sm">
                  <div className="flex items-center gap-2 mb-1">
                    {m.importante && <Badge variant="destructive" className="text-[10px]">Importante</Badge>}
                    {m.notificado_whatsapp ? <Badge className="text-[10px]">WhatsApp ✓</Badge> : <Badge variant="secondary" className="text-[10px]">Sem WA</Badge>}
                    <span className="text-xs text-muted-foreground ml-auto">{new Date(m.created_at).toLocaleString("pt-BR")}</span>
                  </div>
                  <div className="text-xs line-clamp-2">{m.texto_original}</div>
                </div>
              ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Logs recentes do portal</CardTitle></CardHeader>
          <CardContent className="max-h-[320px] overflow-y-auto space-y-1">
            {logs.length === 0 ? <p className="text-sm text-muted-foreground text-center py-6">Nenhum log ainda.</p> :
              logs.map((l) => (
                <div key={l.id} className="text-xs p-2 rounded border flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">{l.acao || l.tipo || "evento"}</Badge>
                  <span className="truncate flex-1">{l.detalhes ? JSON.stringify(l.detalhes).slice(0, 120) : (l.mensagem || "")}</span>
                  <span className="text-muted-foreground">{new Date(l.created_at).toLocaleTimeString("pt-BR")}</span>
                </div>
              ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
