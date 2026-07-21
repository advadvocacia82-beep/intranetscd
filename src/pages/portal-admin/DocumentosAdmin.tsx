import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Trash2, Download, Upload, FileText, Loader2, Search, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const CATEGORIAS = ["Petição", "Comprovante", "Contrato", "Decisão", "Procuração", "Documento pessoal", "Outros"];

function formatBytes(b?: number | null) {
  if (!b) return "—";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export default function DocumentosAdmin() {
  const qc = useQueryClient();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [busca, setBusca] = useState("");
  const [catFiltro, setCatFiltro] = useState<string>("__all__");

  const { data = [], isLoading } = useQuery({
    queryKey: ["portal-admin-docs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_documentos" as any)
        .select("*, portal_clientes(nome), portal_processos_vinculados(id, nome_simples, numero_processo)")
        .order("created_at", { ascending: false })
        .limit(500);
      return (data || []) as any[];
    },
  });

  const remover = async (d: any) => {
    if (!confirm(`Remover "${d.nome}"?`)) return;
    await supabase.storage.from("portal-documentos").remove([d.storage_path]);
    await supabase.from("portal_documentos" as any).delete().eq("id", d.id);
    await supabase.from("portal_logs" as any).insert({ portal_cliente_id: d.portal_cliente_id, acao: "documento_removido", detalhes: { nome: d.nome } });
    toast.success("Documento removido");
    qc.invalidateQueries({ queryKey: ["portal-admin-docs"] });
  };

  const baixar = async (d: any) => {
    const { data } = await supabase.storage.from("portal-documentos").createSignedUrl(d.storage_path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  const toggleAutorizado = async (d: any) => {
    await supabase.from("portal_documentos" as any).update({ autorizado: !d.autorizado }).eq("id", d.id);
    await supabase.from("portal_logs" as any).insert({
      portal_cliente_id: d.portal_cliente_id,
      acao: !d.autorizado ? "documento_autorizado" : "documento_ocultado",
      detalhes: { nome: d.nome },
    });
    toast.success(!d.autorizado ? "Liberado para o cliente" : "Ocultado do cliente");
    qc.invalidateQueries({ queryKey: ["portal-admin-docs"] });
  };

  const filtrados = useMemo(() => {
    return data.filter((d: any) => {
      if (catFiltro !== "__all__" && d.categoria !== catFiltro) return false;
      if (!busca.trim()) return true;
      const q = busca.toLowerCase();
      return (d.nome || "").toLowerCase().includes(q) || (d.portal_clientes?.nome || "").toLowerCase().includes(q);
    });
  }, [data, busca, catFiltro]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Gerencie documentos de todos os clientes.</p>
        <Button onClick={() => setUploadOpen(true)}>
          <Upload className="w-4 h-4 mr-2" /> Enviar documento
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar por documento ou cliente..." className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Select value={catFiltro} onValueChange={setCatFiltro}>
          <SelectTrigger className="w-[200px]"><SelectValue placeholder="Categoria" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todas as categorias</SelectItem>
            {CATEGORIAS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-2">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
          ) : filtrados.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">Nenhum documento encontrado.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Documento</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Processo</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Tamanho</TableHead>
                    <TableHead>Visível</TableHead>
                    <TableHead>Enviado</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtrados.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell>
                        <div className="font-medium text-sm">{d.nome}</div>
                        {d.descricao && <div className="text-xs text-muted-foreground truncate max-w-[240px]">{d.descricao}</div>}
                      </TableCell>
                      <TableCell className="text-sm">{d.portal_clientes?.nome || "—"}</TableCell>
                      <TableCell className="text-xs">
                        {d.portal_processos_vinculados?.nome_simples || d.portal_processos_vinculados?.numero_processo || "—"}
                      </TableCell>
                      <TableCell>{d.categoria ? <Badge variant="outline" className="text-xs">{d.categoria}</Badge> : "—"}</TableCell>
                      <TableCell className="text-xs">{formatBytes(d.tamanho_bytes)}</TableCell>
                      <TableCell>
                        <Button size="sm" variant={d.autorizado ? "default" : "outline"} onClick={() => toggleAutorizado(d)} className="h-7">
                          {d.autorizado ? <><Eye className="w-3.5 h-3.5 mr-1" /> Sim</> : <><EyeOff className="w-3.5 h-3.5 mr-1" /> Não</>}
                        </Button>
                      </TableCell>
                      <TableCell className="text-xs">{format(new Date(d.created_at), "dd/MM/yy")}</TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button size="icon" variant="ghost" onClick={() => baixar(d)}><Download className="w-4 h-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => remover(d)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <UploadGlobalDialog open={uploadOpen} onClose={() => setUploadOpen(false)} />
    </div>
  );
}

function UploadGlobalDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [clienteId, setClienteId] = useState<string>("");
  const [processoId, setProcessoId] = useState<string>("__none__");
  const [file, setFile] = useState<File | null>(null);
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState<string>("Outros");
  const [descricao, setDescricao] = useState("");
  const [autorizado, setAutorizado] = useState(true);
  const [busy, setBusy] = useState(false);

  const { data: clientes = [] } = useQuery({
    queryKey: ["portal-clientes-lista-simples"],
    enabled: open,
    queryFn: async () => {
      const { data } = await supabase.from("portal_clientes" as any).select("id, nome, cpf").order("nome");
      return (data || []) as any[];
    },
  });

  const { data: processos = [] } = useQuery({
    queryKey: ["portal-cliente-processos", clienteId],
    enabled: !!clienteId,
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_processos_vinculados" as any)
        .select("id, nome_simples, numero_processo")
        .eq("portal_cliente_id", clienteId)
        .order("updated_at", { ascending: false });
      return (data || []) as any[];
    },
  });

  const reset = () => {
    setClienteId(""); setProcessoId("__none__"); setFile(null); setNome("");
    setCategoria("Outros"); setDescricao(""); setAutorizado(true);
  };

  const enviar = async () => {
    if (!clienteId) return toast.error("Selecione o cliente");
    if (!file) return toast.error("Selecione um arquivo");
    if (file.size > 25 * 1024 * 1024) return toast.error("Arquivo maior que 25 MB");
    setBusy(true);
    try {
      const safe = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `escritorio/${clienteId}/${Date.now()}_${safe}`;
      const { error: upErr } = await supabase.storage
        .from("portal-documentos")
        .upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
      if (upErr) throw upErr;
      const { error: insErr } = await supabase.from("portal_documentos" as any).insert({
        portal_cliente_id: clienteId,
        processo_id: processoId !== "__none__" ? processoId : null,
        nome: nome || file.name,
        storage_path: path,
        mime_type: file.type || null,
        tamanho_bytes: file.size,
        categoria,
        descricao: descricao || null,
        origem: "escritorio",
        autorizado,
      });
      if (insErr) {
        await supabase.storage.from("portal-documentos").remove([path]);
        throw insErr;
      }
      await supabase.from("portal_logs" as any).insert({
        portal_cliente_id: clienteId,
        acao: "documento_enviado",
        detalhes: { nome: nome || file.name, categoria, autorizado },
      });
      toast.success("Documento enviado");
      qc.invalidateQueries({ queryKey: ["portal-admin-docs"] });
      reset();
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Erro ao enviar documento");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { reset(); onClose(); } }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Enviar documento</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Cliente</Label>
            <Select value={clienteId} onValueChange={(v) => { setClienteId(v); setProcessoId("__none__"); }}>
              <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
              <SelectContent>
                {clientes.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}{c.cpf ? ` · ${c.cpf}` : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {clienteId && processos.length > 0 && (
            <div>
              <Label>Processo (opcional)</Label>
              <Select value={processoId} onValueChange={setProcessoId}>
                <SelectTrigger><SelectValue placeholder="Sem vínculo específico" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Sem vínculo específico</SelectItem>
                  {processos.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>{p.nome_simples || p.numero_processo}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <Label>Categoria</Label>
            <Select value={categoria} onValueChange={setCategoria}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATEGORIAS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Arquivo</Label>
            <label className="flex items-center gap-3 p-3 border-2 border-dashed rounded-lg cursor-pointer hover:bg-muted/40 transition-colors">
              <FileText className="w-5 h-5 text-primary shrink-0" />
              <span className="text-sm flex-1 truncate">
                {file ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB` : "Clique para selecionar (até 25 MB)"}
              </span>
              <input
                type="file"
                className="hidden"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.txt"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setFile(f);
                  if (f && !nome) setNome(f.name.replace(/\.[^.]+$/, ""));
                }}
              />
            </label>
          </div>

          <div>
            <Label>Título exibido ao cliente</Label>
            <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Contrato de honorários" />
          </div>

          <div>
            <Label>Descrição (opcional)</Label>
            <Textarea rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Observações que o cliente verá..." />
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/40">
            <div>
              <p className="text-sm font-medium">Liberar para o cliente</p>
              <p className="text-xs text-muted-foreground">Se desativado, fica oculto no portal.</p>
            </div>
            <Switch checked={autorizado} onCheckedChange={setAutorizado} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => { reset(); onClose(); }} disabled={busy}>Cancelar</Button>
          <Button onClick={enviar} disabled={busy || !file || !clienteId}>
            {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
