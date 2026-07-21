import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Send, RefreshCw, Users, MessageSquare, Shield } from "lucide-react";

export default function PortalAdmin() {
  const [clientes, setClientes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [novoConvite, setNovoConvite] = useState({ nome: "", cpf: "", whatsapp: "" });
  const { toast } = useToast();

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

  const setStatus = async (id: string, status: string) => {
    await supabase.from("portal_clientes").update({ status }).eq("id", id);
    carregar();
  };

  const filtered = clientes.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return c.nome?.toLowerCase().includes(q) || c.cpf?.includes(q) || c.whatsapp?.includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold flex items-center gap-2"><Shield className="text-primary" /> Portal do Cliente — Administração</h1>
          <p className="text-sm text-muted-foreground">Gerencie clientes, envie convites e sincronize processos.</p>
        </div>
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
                <div key={c.id} className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{c.nome}</span>
                      <Badge variant={c.status === "ativo" ? "default" : c.status === "bloqueado" ? "destructive" : "secondary"}>{c.status}</Badge>
                      {c.advbox_client_id && <Badge variant="outline" className="text-[10px]">ADVBox</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground">CPF: {c.cpf} • WA: {c.whatsapp} • Último acesso: {c.last_login_at ? new Date(c.last_login_at).toLocaleString("pt-BR") : "—"}</div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => sincronizar(c.id)} title="Sincronizar processos"><RefreshCw size={14} /></Button>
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
    </div>
  );
}
