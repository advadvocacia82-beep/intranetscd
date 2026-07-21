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
import { MoreHorizontal, Plus, Copy, Send, KeyRound, Ban, CheckCircle2, Trash2, Pencil, RefreshCw, Loader2, LogIn } from "lucide-react";
import { format } from "date-fns";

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

  const enviarConviteWa = async (c: any) => {
    const url = `https://intranetscd.lovable.app/portal-cliente/cadastro`;
    const msg = encodeURIComponent(
      `Olá ${c.nome}! Você já pode acessar o Portal do Cliente da ScD Advocacia para acompanhar seus processos:\n\n${url}\n\nDúvidas? Responda esta mensagem.`
    );
    const phone = (c.whatsapp || "").replace(/\D/g, "");
    if (!phone) return toast.error("Cliente sem WhatsApp");
    window.open(`https://wa.me/55${phone}?text=${msg}`, "_blank");
  };

  const enviarDadosLogin = async (c: any) => {
    const phone = (c.whatsapp || "").replace(/\D/g, "");
    if (!phone) return toast.error("Cliente sem WhatsApp");
    const loginUrl = `https://intranetscd.lovable.app/portal-cliente/login`;
    const resetUrl = `https://intranetscd.lovable.app/portal-cliente/redefinir-senha`;
    const cpfFmt = maskCPF(c.cpf || "");
    const linhas = [
      `Olá ${c.nome}! 👋`,
      ``,
      `Seus dados de acesso ao *Portal do Cliente ScD Advocacia*:`,
      ``,
      `🔗 Link: ${loginUrl}`,
      c.email ? `📧 E-mail: ${c.email}` : null,
      cpfFmt ? `🆔 CPF: ${cpfFmt}` : null,
      ``,
      `Você pode entrar com *e-mail + senha* ou *CPF + senha*.`,
      `Esqueceu a senha? ${resetUrl}`,
      ``,
      `Qualquer dúvida, é só responder por aqui.`,
    ].filter(Boolean).join("\n");
    window.open(`https://wa.me/55${phone}?text=${encodeURIComponent(linhas)}`, "_blank");
    toast.success("Mensagem preparada no WhatsApp");
  };

  return (
    <div className="space-y-4">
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
                            <DropdownMenuItem onClick={() => enviarConviteWa(c)}><Send className="w-4 h-4 mr-2" /> Enviar por WhatsApp</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => enviarDadosLogin(c)}><LogIn className="w-4 h-4 mr-2" /> Enviar dados de login (WhatsApp)</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => callAdmin({ action: "reset_password", id: c.id })}><KeyRound className="w-4 h-4 mr-2" /> Redefinir senha</DropdownMenuItem>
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
