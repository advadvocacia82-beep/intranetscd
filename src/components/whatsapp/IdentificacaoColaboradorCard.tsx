import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useUserRole } from "@/hooks/useUserRole";
import { useMySignature, useSignatureSettings } from "@/hooks/useWhatsappSignature";
import { applySignature, buildSignatureLine } from "@/lib/whatsapp-signature";

/**
 * Identificação do colaborador nas mensagens enviadas.
 * O texto é aplicado no servidor antes do envio pela Z-API.
 */
export function IdentificacaoColaboradorCard({
  sector = "atendimento",
}: {
  sector?: "atendimento" | "comercial";
}) {
  const qc = useQueryClient();
  const { isAdmin } = useUserRole();
  const { data: saved } = useSignatureSettings(sector);
  const { profile } = useMySignature(sector);
  const [form, setForm] = useState(saved);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (saved) setForm(saved);
  }, [saved]);

  if (!form) return null;

  const previewLine = buildSignatureLine(form, profile || { full_name: "Sabrina Souza" });
  const preview = applySignature("Olá! Já estamos verificando sua solicitação.", previewLine);

  const save = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("whatsapp_signature_settings" as any)
        .update({
          enabled: form.enabled,
          template: form.template,
          use_full_name: form.use_full_name,
          include_cargo: form.include_cargo,
          ai_template: form.ai_template,
        } as any)
        .eq("sector", sector);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["whatsapp_signature_settings", sector] });
      toast({ title: "Identificação atualizada" });
    } catch (e: any) {
      toast({ title: "Não foi possível salvar", description: e?.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Identificar colaborador nas mensagens</CardTitle>
        <CardDescription className="text-xs">
          O cliente recebe o nome de quem está atendendo antes do conteúdo da mensagem.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <Label htmlFor="assinatura-ativa">Ativar identificação</Label>
          <Switch
            id="assinatura-ativa"
            checked={form.enabled}
            disabled={!isAdmin}
            onCheckedChange={(v) => setForm({ ...form, enabled: v })}
          />
        </div>

        <div className="space-y-1">
          <Label>Modelo da identificação</Label>
          <Input
            value={form.template}
            disabled={!isAdmin}
            onChange={(e) => setForm({ ...form, template: e.target.value })}
            placeholder="*{nome} | Equipe Dra. Sueli:*"
          />
          <p className="text-[11px] text-muted-foreground">
            Use <code>{"{nome}"}</code> onde o nome do colaborador deve aparecer.
          </p>
        </div>

        <div className="space-y-1">
          <Label>Identificação das mensagens automáticas</Label>
          <Input
            value={form.ai_template}
            disabled={!isAdmin}
            onChange={(e) => setForm({ ...form, ai_template: e.target.value })}
          />
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="assinatura-nome">Usar nome completo</Label>
          <Switch
            id="assinatura-nome"
            checked={form.use_full_name}
            disabled={!isAdmin}
            onCheckedChange={(v) => setForm({ ...form, use_full_name: v })}
          />
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="assinatura-setor">Incluir setor/cargo</Label>
          <Switch
            id="assinatura-setor"
            checked={form.include_cargo}
            disabled={!isAdmin}
            onCheckedChange={(v) => setForm({ ...form, include_cargo: v })}
          />
        </div>

        <div className="rounded-lg border bg-muted/40 p-3">
          <p className="text-[11px] font-medium text-muted-foreground mb-1">
            Prévia de como o cliente receberá
          </p>
          <pre className="whitespace-pre-wrap break-words text-xs">{preview}</pre>
        </div>

        {isAdmin && (
          <Button size="sm" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export default IdentificacaoColaboradorCard;
