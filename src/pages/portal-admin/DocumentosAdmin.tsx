import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Download, Upload, FileText, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

export default function DocumentosAdmin() {
  const qc = useQueryClient();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [busca, setBusca] = useState("");

  const { data = [], isLoading } = useQuery({
    queryKey: ["portal-admin-docs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_documentos" as any)
        .select("*, portal_clientes(nome)")
        .order("created_at", { ascending: false })
        .limit(200);
      return (data || []) as any[];
    },
  });

  const remover = async (d: any) => {
    if (!confirm(`Remover ${d.nome}?`)) return;
    await supabase.storage.from("portal-documentos").remove([d.storage_path]);
    await supabase.from("portal_documentos" as any).delete().eq("id", d.id);
    toast.success("Documento removido");
    qc.invalidateQueries({ queryKey: ["portal-admin-docs"] });
  };

  const baixar = async (d: any) => {
    const { data } = await supabase.storage.from("portal-documentos").createSignedUrl(d.storage_path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  const toggleAutorizado = async (d: any) => {
    await supabase.from("portal_documentos" as any).update({ autorizado: !d.autorizado }).eq("id", d.id);
    toast.success(!d.autorizado ? "Autorizado para o cliente" : "Autorização removida");
    qc.invalidateQueries({ queryKey: ["portal-admin-docs"] });
  };

  const filtrados = data.filter((d: any) => {
    if (!busca.trim()) return true;
    const q = busca.toLowerCase();
    return (d.nome || "").toLowerCase().includes(q) || (d.portal_clientes?.nome || "").toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Envie documentos diretamente aqui ou pela aba "Clientes".</p>
        <Button onClick={() => setUploadOpen(true)}>
          <Upload className="w-4 h-4 mr-2" /> Enviar documento
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Buscar por documento ou cliente..." className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? <div className="p-6 space-y-2">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> :
           filtrados.length === 0 ? <p className="text-center text-muted-foreground py-12">Nenhum documento cadastrado.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Documento</TableHead><TableHead>Cliente</TableHead><TableHead>Autorizado</TableHead><TableHead>Enviado</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {filtrados.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.nome}</TableCell>
                    <TableCell>{d.portal_clientes?.nome || "—"}</TableCell>
                    <TableCell>
                      <Button size="sm" variant={d.autorizado ? "default" : "outline"} onClick={() => toggleAutorizado(d)}>
                        {d.autorizado ? "Sim" : "Não"}
                      </Button>
                    </TableCell>
                    <TableCell className="text-xs">{format(new Date(d.created_at), "dd/MM/yy")}</TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button size="icon" variant="ghost" onClick={() => baixar(d)}><Download className="w-4 h-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => remover(d)}><Trash2 className="w-4 h-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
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
  const [file, setFile] = useState<File | null>(null);
  const [nome, setNome] = useState("");
  const [autorizado, setAutorizado] = useState(true);
  const [busy, setBusy] = useState(false);

  const { data: clientes = [] } = useQuery({
    queryKey: ["portal-clientes-lista-simples"],
    enabled: open,
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_clientes" as any)
        .select("id, nome, cpf")
        .order("nome");
      return (data || []) as any[];
    },
  });

  const reset = () => { setClienteId(""); setFile(null); setNome(""); setAutorizado(true); };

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
        nome: nome || file.name,
        storage_path: path,
        mime_type: file.type || null,
        origem: "escritorio",
        autorizado,
      });
      if (insErr) {
        await supabase.storage.from("portal-documentos").remove([path]);
        throw insErr;
      }
      toast.success("Documento enviado ao cliente");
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
      <DialogContent>
        <DialogHeader><DialogTitle>Enviar documento para cliente</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Cliente</Label>
            <Select value={clienteId} onValueChange={setClienteId}>
              <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
              <SelectContent>
                {clientes.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}{c.cpf ? ` · ${c.cpf}` : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Arquivo</Label>
            <label className="flex items-center gap-3 p-3 border-2 border-dashed rounded-lg cursor-pointer hover:bg-muted/40 transition-colors">
              <FileText className="w-6 h-6 text-primary shrink-0" />
              <span className="text-sm flex-1 truncate">
                {file ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB` : "Clique para selecionar (PDF, imagens, DOC — até 25 MB)"}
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
            <Label>Nome exibido ao cliente</Label>
            <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Contrato de honorários" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={autorizado} onChange={(e) => setAutorizado(e.target.checked)} />
            Autorizar visualização imediata pelo cliente
          </label>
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
