import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { User, Loader2, Bell, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { maskCPF, maskPhone } from "@/lib/masks";

export default function PortalPerfil() {
  const { user, signOut } = useAuth();
  const { cliente, loading, refetch } = usePortalCliente();
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: prefs } = useQuery({
    queryKey: ["portal-notif-prefs", cliente?.id],
    enabled: !!cliente?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_notif_prefs" as any)
        .select("*")
        .eq("portal_cliente_id", cliente!.id)
        .maybeSingle();
      return (data as any) || {
        portal_cliente_id: cliente!.id,
        receber_todas: true,
        so_importantes: false,
        audiencias: true,
        documentos: true,
        pagamento: true,
        silenciar_informativas: false,
      };
    },
  });

  useEffect(() => {
    if (cliente) {
      setNome(cliente.nome || "");
      setWhatsapp(cliente.whatsapp || "");
    }
  }, [cliente]);

  const salvarPerfil = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliente?.id) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("portal_clientes" as any)
        .update({ nome, whatsapp: whatsapp.replace(/\D/g, "") })
        .eq("id", cliente.id);
      if (error) throw error;
      toast.success("Perfil atualizado!");
      refetch();
    } catch (e: any) {
      toast.error(e.message);
    } finally { setSaving(false); }
  };

  const salvarPref = async (patch: Record<string, boolean>) => {
    if (!cliente?.id) return;
    const next = { ...prefs, ...patch, portal_cliente_id: cliente.id };
    const { error } = await supabase
      .from("portal_notif_prefs" as any)
      .upsert(next, { onConflict: "portal_cliente_id" });
    if (error) return toast.error(error.message);
    qc.setQueryData(["portal-notif-prefs", cliente.id], next);
  };

  const revogarLgpd = async () => {
    if (!cliente?.id) return;
    if (!confirm("Ao revogar o consentimento LGPD, seu acesso ao portal será encerrado. Continuar?")) return;
    await supabase.from("portal_clientes" as any).update({ consentimento_lgpd: false, status: "inativo" }).eq("id", cliente.id);
    toast.success("Consentimento revogado.");
    signOut();
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-display font-bold flex items-center gap-3">
          <User className="w-8 h-8 text-primary" aria-hidden />
          Meu Perfil
        </h1>
        <p className="text-base text-muted-foreground mt-2">Seus dados, notificações e privacidade.</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-lg">Meus dados</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={salvarPerfil} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-base">Email</Label>
              <Input value={user?.email || ""} disabled className="bg-muted text-base h-11" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-base">CPF</Label>
              <Input value={maskCPF(cliente?.cpf || "")} disabled className="bg-muted text-base h-11" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-base">Nome completo</Label>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} className="text-base h-11" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-base">WhatsApp</Label>
              <Input value={maskPhone(whatsapp)} onChange={(e) => setWhatsapp(e.target.value)} className="text-base h-11" />
            </div>
            <Button type="submit" disabled={saving} size="lg">
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Salvar
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2"><Bell className="w-5 h-5 text-primary" aria-hidden /> Notificações por WhatsApp</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[
            { k: "receber_todas", label: "Receber todas as movimentações" },
            { k: "so_importantes", label: "Apenas as importantes" },
            { k: "audiencias", label: "Alertas de audiência" },
            { k: "documentos", label: "Novos documentos disponíveis" },
            { k: "pagamento", label: "Cobranças e pagamentos" },
            { k: "silenciar_informativas", label: "Silenciar avisos meramente informativos" },
          ].map(({ k, label }) => (
            <div key={k} className="flex items-center justify-between">
              <Label htmlFor={k} className="text-base cursor-pointer">{label}</Label>
              <Switch id={k} checked={!!(prefs as any)?.[k]} onCheckedChange={(v) => salvarPref({ [k]: v })} />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-primary" aria-hidden /> Privacidade (LGPD)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-base text-muted-foreground">
            Consentimento atual: <strong>{cliente?.consentimento_lgpd ? "Concedido" : "Não concedido"}</strong>
          </p>
          <Separator />
          <Button variant="destructive" onClick={revogarLgpd}>Revogar consentimento e sair</Button>
        </CardContent>
      </Card>
    </div>
  );
}
