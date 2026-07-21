import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Copy, Send, X, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";

const statusColor: Record<string, string> = {
  enviado: "bg-blue-500",
  visualizado: "bg-cyan-600",
  iniciado: "bg-amber-500",
  concluido: "bg-green-600",
  expirado: "bg-gray-500",
  cancelado: "bg-red-500",
};

export default function ConvitesLinks() {
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [wa, setWa] = useState("");
  const [busy, setBusy] = useState(false);

  const { data = [], isLoading } = useQuery({
    queryKey: ["portal-admin-convites"],
    queryFn: async () => {
      const { data } = await supabase.from("portal_convites" as any).select("*").order("created_at", { ascending: false }).limit(200);
      return (data || []) as any[];
    },
  });

  const enviar = async () => {
    if (!nome || cpf.replace(/\D/g, "").length !== 11 || wa.replace(/\D/g, "").length < 10) return toast.error("Preencha nome, CPF e WhatsApp");
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("portal-convite", { body: { nome, cpf: cpf.replace(/\D/g, ""), whatsapp: wa.replace(/\D/g, "") } });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || error!.message);
      toast.success("Convite enviado");
      setNome(""); setCpf(""); setWa("");
      qc.invalidateQueries({ queryKey: ["portal-admin-convites"] });
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const cancelar = async (id: string) => {
    await supabase.from("portal_convites" as any).update({ status: "cancelado", cancelado_at: new Date().toISOString() } as any).eq("id", id);
    toast.success("Convite cancelado");
    qc.invalidateQueries({ queryKey: ["portal-admin-convites"] });
  };

  const copiarLink = (token: string) => {
    const url = `https://intranetscd.lovable.app/portal-cliente/cadastro?convite=${token}`;
    navigator.clipboard.writeText(url);
    toast.success("Link copiado");
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 space-y-3">
          <p className="font-medium">Links públicos do Portal do Cliente</p>
          <div className="grid gap-2 md:grid-cols-3">
            <div className="flex items-center gap-2 rounded-md border p-2 text-xs">
              <span className="flex-1 truncate font-mono">https://intranetscd.lovable.app/portal-cliente/login</span>
              <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(`https://intranetscd.lovable.app/portal-cliente/login`); toast.success("Link de login copiado"); }}>
                <Copy className="w-4 h-4" />
              </Button>
              <Button size="sm" variant="outline" onClick={() => window.open("/portal-cliente/login", "_blank")}>Abrir</Button>
            </div>
            <div className="flex items-center gap-2 rounded-md border p-2 text-xs">
              <span className="flex-1 truncate font-mono">https://intranetscd.lovable.app/portal-cliente/cadastro</span>
              <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(`https://intranetscd.lovable.app/portal-cliente/cadastro`); toast.success("Link de cadastro copiado"); }}>
                <Copy className="w-4 h-4" />
              </Button>
              <Button size="sm" variant="outline" onClick={() => window.open("/portal-cliente/cadastro", "_blank")}>Abrir</Button>
            </div>
            <div className="flex items-center gap-2 rounded-md border p-2 text-xs">
              <span className="flex-1 truncate font-mono">https://intranetscd.lovable.app/portal-cliente</span>
              <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(`https://intranetscd.lovable.app/portal-cliente`); toast.success("Link do portal copiado"); }}>
                <Copy className="w-4 h-4" />
              </Button>
              <Button size="sm" variant="outline" onClick={() => window.open("/portal-cliente", "_blank")}>Abrir</Button>
            </div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <p className="font-medium mb-3 flex items-center gap-2"><Plus className="w-4 h-4" /> Gerar convite individual</p>
          <div className="grid md:grid-cols-4 gap-2">
            <Input placeholder="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
            <Input placeholder="CPF" value={cpf} onChange={(e) => setCpf(e.target.value)} />
            <Input placeholder="WhatsApp" value={wa} onChange={(e) => setWa(e.target.value)} />
            <Button disabled={busy} onClick={enviar}><Send className="w-4 h-4 mr-1" /> Enviar</Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-0">
          {isLoading ? <div className="p-6 space-y-2">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> :
           data.length === 0 ? <p className="text-center text-muted-foreground py-12">Nenhum convite enviado.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>CPF</TableHead><TableHead>WhatsApp</TableHead><TableHead>Status</TableHead><TableHead>Enviado</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {data.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.nome}</TableCell>
                    <TableCell className="font-mono text-xs">{c.cpf}</TableCell>
                    <TableCell>{c.whatsapp}</TableCell>
                    <TableCell><Badge className={statusColor[c.status] || "bg-gray-500"}>{c.status}</Badge></TableCell>
                    <TableCell className="text-xs">{c.created_at ? format(new Date(c.created_at), "dd/MM/yy HH:mm") : "—"}</TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button size="icon" variant="ghost" title="Copiar link" onClick={() => copiarLink(c.token)}><Copy className="w-4 h-4" /></Button>
                      {c.status !== "cancelado" && c.status !== "concluido" && (
                        <Button size="icon" variant="ghost" title="Cancelar" onClick={() => cancelar(c.id)}><X className="w-4 h-4" /></Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
