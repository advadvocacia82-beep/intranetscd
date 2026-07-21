import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useState } from "react";

export default function ConfiguracoesPortal() {
  const [busy, setBusy] = useState(false);

  const syncGlobal = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("portal-cron-sync", { body: {} });
      if (error) throw error;
      toast.success(`Sync disparado: ${(data as any)?.processed ?? 0} clientes processados`);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Sincronização</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">A sincronização horária roda automaticamente. Use o botão abaixo para disparar manualmente uma rodada completa (buscar processos ADVBox, detectar novas movimentações e enviar WhatsApp).</p>
          <Button onClick={syncGlobal} disabled={busy}><RefreshCw className={`w-4 h-4 mr-2 ${busy && "animate-spin"}`} /> Rodar sync global agora</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Segurança</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>• Código de verificação: 6 dígitos, validade 10 min, uso único, limite 5 tentativas por código, máx. 3 códigos ativos por 10 min.</p>
          <p>• Sessão do cliente é isolada da intranet; políticas RLS bloqueiam acesso cruzado entre clientes.</p>
          <p>• Documentos ficam em bucket privado; links assinados válidos por 60 s.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Tradução por IA</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>Cada movimentação relevante do ADVBox é reescrita pelo agente <strong>Tradutor Jurídico do Portal do Cliente</strong> em linguagem simples (Lovable AI Gateway · openai/gpt-5.5). O texto original fica salvo para uso interno.</p>
        </CardContent>
      </Card>
    </div>
  );
}
