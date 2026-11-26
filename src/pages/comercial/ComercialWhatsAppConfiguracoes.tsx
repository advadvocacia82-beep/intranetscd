import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Loader2, Phone, Save, Send, Trash2 } from "lucide-react";

function normalize(input: string) {
  return (input || "").replace(/\D/g, "");
}
function isValidPhone(input: string) {
  const d = normalize(input);
  return d.length >= 10 && d.length <= 15;
}

export default function ComercialWhatsAppConfiguracoes() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [label, setLabel] = useState("");
  const [active, setActive] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("whatsapp_human_config")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(); // sem filtrar active: desativar não pode fazer a configuração "sumir" da tela
    if (error) console.error(error);
    if (data) {
      setId(data.id);
      setPhone(data.phone_number || "");
      setLabel(data.label || "");
      setActive(data.active);
    } else {
      setId(null); setPhone(""); setLabel(""); setActive(true);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!isValidPhone(phone)) {
      toast.error("Número inválido. Use formato +55DDDNNNNNNNN.");
      return;
    }
    setSaving(true);
    const normalized = normalize(phone);
    try {
      if (id) {
        const { error } = await supabase
          .from("whatsapp_human_config")
          .update({ phone_number: normalized, label, active })
          .eq("id", id);
        if (error) throw error;
      } else {
        // Garante unicidade: desativa outros antes
        const { error: offErr } = await supabase.from("whatsapp_human_config").update({ active: false }).eq("active", true);
        if (offErr) throw offErr;
        const { error } = await supabase
          .from("whatsapp_human_config")
          .insert({ phone_number: normalized, label, active: true });
        if (error) throw error;
      }
      toast.success("Configuração salva.");
      await load();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!id) return;
    if (!confirm("Remover a configuração atual?")) return;
    const { error } = await supabase.from("whatsapp_human_config").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Removido.");
    await load();
  };

  const testSend = async () => {
    setTesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("comercial-notify-human", {
        body: { action: "test" },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      toast.success(`Mensagem de teste enviada para ${(data as any)?.sent_to || phone}`);
    } catch (e: any) {
      toast.error(e?.message || "Falha no envio de teste");
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="container mx-auto max-w-3xl p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Configurações do WhatsApp Comercial</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Defina o número que receberá notificações automáticas quando a IA encaminhar um lead para atendimento humano.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Phone className="h-5 w-5" /> Configuração de Atendimento Humano
          </CardTitle>
          <CardDescription>
            A notificação é enviada pela própria instância do WhatsApp Comercial. O canal do cliente não recebe esse aviso e a IA é pausada no lead encaminhado.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="phone">Número do WhatsApp do atendente humano</Label>
                <Input
                  id="phone"
                  placeholder="+55 98 9XXXX-XXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Aceita qualquer formato; salvamos somente os dígitos. Ex.: +55 98 99999-9999.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="label">Identificação (opcional)</Label>
                <Input
                  id="label"
                  placeholder="Ex.: Dra. Sueli — Comercial"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-medium text-sm">Ativo</p>
                  <p className="text-xs text-muted-foreground">Quando desativado, nenhum aviso é enviado.</p>
                </div>
                <Switch checked={active} onCheckedChange={setActive} />
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button onClick={save} disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                  Salvar
                </Button>
                <Button variant="secondary" onClick={testSend} disabled={testing || !id}>
                  {testing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Send className="h-4 w-4 mr-2" />}
                  Testar envio
                </Button>
                {id && (
                  <Button variant="ghost" onClick={remove} className="text-destructive">
                    <Trash2 className="h-4 w-4 mr-2" /> Remover
                  </Button>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Como funciona</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>1. O lead conversa normalmente no WhatsApp Comercial.</p>
          <p>2. A IA analisa as mensagens e, se identificar necessidade de humano, move o lead para a etapa <strong>Encaminhado humano</strong>.</p>
          <p>3. Uma notificação é disparada automaticamente para o número configurado acima, contendo nome, telefone, etapa, origem, motivo e link para o CRM.</p>
          <p>4. O humano assume manualmente a conversa no mesmo canal. A IA continua observando e atualizando o pipeline.</p>
        </CardContent>
      </Card>
    </div>
  );
}
