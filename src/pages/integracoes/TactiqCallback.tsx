import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { Button } from "@/components/ui/button";

export default function TactiqCallback() {
  const navigate = useNavigate();
  const [erro, setErro] = useState<string | null>(null);
  const feito = useRef(false);

  useEffect(() => {
    if (feito.current) return;
    feito.current = true;
    const p = new URLSearchParams(window.location.search);
    const code = p.get("code"), state = p.get("state");
    if (p.get("error") || !code || !state) {
      setErro(p.get("error_description") || "Autorização cancelada no Tactiq.");
      return;
    }
    (async () => {
      const { data, error } = await supabase.functions.invoke("tactiq-oauth", { body: { action: "callback", code, state } });
      if (error || (data as any)?.error) {
        setErro((data as any)?.error || (await getEdgeFunctionErrorMessage(error, "Falha ao concluir a conexão")));
        return;
      }
      // Primeira importação do histórico logo após conectar
      supabase.functions.invoke("tactiq-sync", { body: {} }).catch(() => null);
      if (window.opener) {
        window.opener.postMessage({ tipo: "tactiq-conectado" }, window.location.origin);
        setTimeout(() => window.close(), 800);
        setErro(null);
        return;
      }
      navigate("/documentos/atas-reuniao?tactiq=conectado", { replace: true });
    })();
  }, [navigate]);

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-center p-6">
      {erro ? (
        <>
          <p className="font-medium">Não foi possível conectar o Tactiq</p>
          <p className="text-sm text-muted-foreground">{erro}</p>
          <Button onClick={() => navigate("/documentos/atas-reuniao")}>Voltar para Atas de Reunião</Button>
        </>
      ) : (
        <>
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Concluindo a conexão com o Tactiq...</p>
        </>
      )}
    </div>
  );
}
