import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { MoreHorizontal, Plus, Copy, Send, KeyRound, Ban, CheckCircle2, Trash2, Pencil, RefreshCw, Loader2, LogIn, Upload, FileText, AlertTriangle } from "lucide-react";
import { format } from "date-fns";
import { Link } from "react-router-dom";

function maskCPF(v: string) {
  if (!v) return "";
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}
function maskPhone(v: string) {
  if (!v) return "";
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.length <= 10
    ? d.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3")
    : d.replace(/(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3");
}

export default function Clientes() {
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [editing, setEditing] = useState<any | null>(null);
  const [novoOpen, setNovoOpen] = useState(false);
  const [uploadCliente, setUploadCliente] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: clientes = [], isLoading, refetch } = useQuery({
    queryKey: ["portal-admin-clientes"],
    queryFn: async () => {
      const [{ data: view, error }, { data: sync }] = await Promise.all([
        supabase.from("v_portal_clientes_admin" as any).select("*").order("created_at", { ascending: false }),
        supabase.from("portal_clientes" as any).select("id, ultima_sincronizacao_advbox, status_sincronizacao, ultima_sync_resultado"),
      ]);
      if (error) throw error;
      const syncMap = new Map<string, any>((sync || []).map((s: any) => [s.id, s]));
      return (view || []).map((c: any) => ({ ...c, ...(syncMap.get(c.id) || {}) })) as any[];
    },
  });

  const { data: falhas = [] } = useQuery({
    queryKey: ["portal-vinculo-falhas-abertas"],
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_vinculo_falhas" as any)
        .select("id, cliente_nome, motivo, created_at")
        .eq("resolvido", false)
        .order("created_at", { ascending: false })
        .limit(50);
      return (data || []) as any[];
    },
    staleTime: 60_000,
  });

  const filtered = clientes.filter((c) => {
    if (!busca) return true;
    const b = busca.toLowerCase();
    return (
      (c.nome || "").toLowerCase().includes(b) ||
      (c.cpf || "").includes(b.replace(/\D/g, "")) ||
      (c.whatsapp || "").includes(b.replace(/\D/g, "")) ||
      (c.email || "").toLowerCase().includes(b)
    );
  });

  const callAdmin = async (payload: any) => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("portal-admin-cliente", { body: payload });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || error!.message);
      const sync = (data as any)?.sync;
      if (payload?.action === "sync_processos" && sync) {
        toast.success(
          `Sincronização concluída — ${sync.processos ?? 0} processos e ${sync.andamentos ?? 0} andamentos. ${sync.mensagem || ""}`,
          { duration: 10000 },
        );
      } else {
        toast.success("Operação realizada");
      }
      qc.invalidateQueries({ queryKey: ["portal-admin-clientes"] });
      qc.invalidateQueries({ queryKey: ["portal-admin-processos"] });
      return data;
    } catch (e: any) {
      toast.error(e.message || "Erro");
      throw e;
    } finally {
      setBusy(false);
    }
  };

  const gerarLink = (c: any) => {
    const url = `https://intranetscd.lovable.app/portal-cliente/login`;
    navigator.clipboard.writeText(url);
    toast.success("Link copiado");
  };

  const enviarDadosLogin = async (c: any) => {
    const phone = (c.whatsapp || "").replace(/\D/g, "");
    if (!phone) return toast.error("Cliente sem WhatsApp");
    const ok = confirm(`Enviar dados de login para ${c.nome} pela Z-API do escritório? Uma nova senha temporária será gerada.`);
    if (!ok) return;
    await callAdmin({ action: "send_login_info", id: c.id });
    toast.success("Dados de login enviados pela Z-API do escritório");
  };

  return (
    <div className="space-y-4">
      {falhas.length > 0 && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-destructive">
              {falhas.length} {falhas.length === 1 ? "cliente sem processo vinculado" : "clientes sem processo vinculado"} — verificar
            </p>
            <p className="text-xs text-destructive/80 mt-0.5 truncate">
              {falhas.slice(0, 3).map((f) => f.cliente_nome || "—").join(" · ")}
              {falhas.length > 3 ? ` +${falhas.length - 3}` : ""}
            </p>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/portal-admin/configuracoes">Ver diagnóstico</Link>
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2 items-center">
        <Input placeholder="Buscar por nome, CPF, WhatsApp ou e-mail..." value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-md" />
        <Button variant="outline" size="sm" onClick={() => refetch()}><RefreshCw className="w-4 h-4 mr-1" /> Atualizar</Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={async () => {
            if (!confirm(`Sincronizar TODOS os clientes com o ADVBox (CPF → processos → andamentos)? Isso pode levar alguns minutos.`)) return;
            setBusy(true);
            const t = toast.loading("Sincronizando clientes, processos e andamentos do ADVBox...");
            try {
              const { data, error } = await supabase.functions.invoke("portal-sync-processos", { body: { all: true } });
              if (error || (data as any)?.error) throw new Error((data as any)?.error || error!.message);
              const r: any = data;
              toast.success(
                `Análise concluída — ${r.clientes_analisados} clientes • ${r.clientes_encontrados} vinculados • ${r.processos_vinculados} processos • ${r.andamentos_importados} andamentos • ${r.nao_encontrados} sem cadastro no ADVBox • ${r.erros} erros`,
                { id: t, duration: 12000 },
              );
              qc.invalidateQueries({ queryKey: ["portal-admin-clientes"] });
              qc.invalidateQueries({ queryKey: ["portal-admin-processos"] });
            } catch (e: any) {
              toast.error(e?.message || "Falha na sincronização", { id: t });
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-1" />}
          Sincronizar clientes, processos e andamentos do ADVBox
        </Button>
        <div className="ml-auto">
          <Button onClick={() => setNovoOpen(true)}><Plus className="w-4 h-4 mr-1" /> Novo cliente</Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-2">{Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : filtered.length === 0 ? (
            <p className="text-center text-muted-foreground py-16">Nenhum cliente encontrado.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>CPF</TableHead>
                    <TableHead>WhatsApp</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-center">Processos</TableHead>
                    <TableHead>Última sync ADVBox</TableHead>
                    <TableHead>Cadastro</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.nome}</TableCell>
                      <TableCell className="font-mono text-xs">{maskCPF(c.cpf)}</TableCell>
                      <TableCell className="text-sm">{maskPhone(c.whatsapp)} {c.whatsapp_verificado && <span className="text-green-600" title="Verificado">✓</span>}</TableCell>
                      <TableCell>
                        {c.bloqueado ? <Badge variant="destructive">Bloqueado</Badge> :
                          c.status === "ativo" ? <Badge className="bg-green-600">Ativo</Badge> :
                          <Badge variant="secondary">{c.status}</Badge>}
                      </TableCell>
                      <TableCell className="text-center">{c.total_processos ?? 0}</TableCell>
                      <TableCell className="text-xs">
                        {c.ultima_sincronizacao_advbox ? (
                          <div className="flex flex-col gap-0.5">
                            <span>{format(new Date(c.ultima_sincronizacao_advbox), "dd/MM/yy HH:mm")}</span>
                            {c.status_sincronizacao === "ok" && <Badge className="bg-emerald-600 h-4 text-[10px] px-1.5">vinculado</Badge>}
                            {c.status_sincronizacao === "nao_encontrado" && <Badge variant="destructive" className="h-4 text-[10px] px-1.5">sem cadastro ADVBox</Badge>}
                            {c.status_sincronizacao === "duplicado" && <Badge variant="destructive" className="h-4 text-[10px] px-1.5">CPF duplicado</Badge>}
                            {c.status_sincronizacao === "sem_processos" && <Badge variant="secondary" className="h-4 text-[10px] px-1.5">sem processos</Badge>}
                          </div>
                        ) : <span className="text-muted-foreground">nunca</span>}
                      </TableCell>
                      <TableCell className="text-xs">{c.created_at ? format(new Date(c.created_at), "dd/MM/yyyy") : "—"}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center gap-1 justify-end">
                          <Button size="sm" variant="outline" onClick={() => enviarDadosLogin(c)} title="Enviar dados de login por WhatsApp">
                            <LogIn className="w-3.5 h-3.5 mr-1" /> Login
                          </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost"><MoreHorizontal className="w-4 h-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setEditing(c)}><Pencil className="w-4 h-4 mr-2" /> Editar</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => gerarLink(c)}><Copy className="w-4 h-4 mr-2" /> Copiar link</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => enviarDadosLogin(c)}><Send className="w-4 h-4 mr-2" /> Enviar por Z-API</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => enviarDadosLogin(c)}><LogIn className="w-4 h-4 mr-2" /> Enviar dados de login (WhatsApp)</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => callAdmin({ action: "reset_password", id: c.id })}><KeyRound className="w-4 h-4 mr-2" /> Redefinir senha</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setUploadCliente(c)}><Upload className="w-4 h-4 mr-2" /> Enviar documento ao cliente</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => callAdmin({ action: "sync_processos", id: c.id })}><RefreshCw className="w-4 h-4 mr-2" /> Vincular processos (ADVBox)</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {c.bloqueado ? (
                              <DropdownMenuItem onClick={() => callAdmin({ action: "unblock", id: c.id })}><CheckCircle2 className="w-4 h-4 mr-2" /> Desbloquear</DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onClick={() => callAdmin({ action: "block", id: c.id, motivo: "Bloqueado pelo admin" })}><Ban className="w-4 h-4 mr-2" /> Bloquear</DropdownMenuItem>
                            )}
                            <DropdownMenuItem className="text-destructive" onClick={() => {
                              if (!confirm(`Excluir acesso de ${c.nome}? Esta ação remove a conta.`)) return;
                              callAdmin({ action: "delete", id: c.id });
                            }}><Trash2 className="w-4 h-4 mr-2" /> Excluir acesso</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Editar */}
      <EditDialog cliente={editing} onClose={() => setEditing(null)} onSave={(p) => callAdmin({ action: "update", id: editing.id, ...p }).then(() => setEditing(null))} busy={busy} />
      {/* Novo */}
      <NovoDialog open={novoOpen} onClose={() => setNovoOpen(false)} onSave={(p) => callAdmin({ action: "create", ...p }).then(() => setNovoOpen(false))} busy={busy} />
      {/* Upload documento */}
      <UploadDocDialog cliente={uploadCliente} onClose={() => setUploadCliente(null)} />
    </div>
  );
}

function EditDialog({ cliente, onClose, onSave, busy }: any) {
  const [form, setForm] = useState<any>({});
  if (!cliente) return null;
  const initial = form.id === cliente.id ? form : { ...cliente };
  const set = (k: string, v: any) => setForm({ ...initial, id: cliente.id, [k]: v });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Editar cliente</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Label>Nome</Label><Input value={initial.nome || ""} onChange={(e) => set("nome", e.target.value)} /></div>
          <div><Label>CPF</Label><Input value={initial.cpf || ""} onChange={(e) => set("cpf", e.target.value.replace(/\D/g, ""))} /></div>
          <div><Label>WhatsApp</Label><Input value={initial.whatsapp || ""} onChange={(e) => set("whatsapp", e.target.value.replace(/\D/g, ""))} /></div>
          <div className="col-span-2"><Label>E-mail</Label><Input value={initial.email || ""} onChange={(e) => set("email", e.target.value)} /></div>
          <div className="col-span-2"><Label>Observações</Label><Textarea rows={3} value={initial.observacoes || ""} onChange={(e) => set("observacoes", e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button disabled={busy} onClick={() => onSave({ nome: initial.nome, cpf: initial.cpf, whatsapp: initial.whatsapp, email: initial.email, observacoes: initial.observacoes })}>
            {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NovoDialog({ open, onClose, onSave, busy }: any) {
  const [f, setF] = useState<any>({ nome: "", cpf: "", whatsapp: "", email: "" });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Novo cliente</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div><Label>Nome</Label><Input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></div>
          <div><Label>CPF</Label><Input value={f.cpf} onChange={(e) => setF({ ...f, cpf: e.target.value.replace(/\D/g, "") })} /></div>
          <div><Label>WhatsApp</Label><Input value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value.replace(/\D/g, "") })} /></div>
          <div><Label>E-mail (opcional)</Label><Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <p className="text-xs text-muted-foreground">Uma senha temporária será enviada pelo WhatsApp do cliente.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button disabled={busy || !f.nome || f.cpf.length !== 11 || f.whatsapp.length < 10} onClick={() => onSave(f)}>
            {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Criar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UploadDocDialog({ cliente, onClose }: { cliente: any; onClose: () => void }) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [nome, setNome] = useState("");
  const [autorizado, setAutorizado] = useState(true);
  const [busy, setBusy] = useState(false);

  if (!cliente) return null;

  const handleFile = (f: File | null) => {
    setFile(f);
    if (f && !nome) setNome(f.name.replace(/\.[^.]+$/, ""));
  };

  const enviar = async () => {
    if (!file) return toast.error("Selecione um arquivo");
    if (file.size > 25 * 1024 * 1024) return toast.error("Arquivo maior que 25 MB");
    setBusy(true);
    try {
      const safe = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `escritorio/${cliente.id}/${Date.now()}_${safe}`;
      const { error: upErr } = await supabase.storage
        .from("portal-documentos")
        .upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
      if (upErr) throw upErr;
      const { error: insErr } = await supabase.from("portal_documentos" as any).insert({
        portal_cliente_id: cliente.id,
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
      qc.invalidateQueries({ queryKey: ["portal-docs-v", cliente.id] });
      setFile(null); setNome(""); setAutorizado(true);
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Erro ao enviar documento");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Enviar documento para {cliente.nome}</DialogTitle></DialogHeader>
        <div className="space-y-3">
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
                onChange={(e) => handleFile(e.target.files?.[0] || null)}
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
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button onClick={enviar} disabled={busy || !file}>
            {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
