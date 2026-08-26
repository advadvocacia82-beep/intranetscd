import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

export default function GoogleDriveCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get("code");
    if (!code) {
      setError("Código de autorização não encontrado");
      return;
    }
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          setError("Você precisa estar logado");
          return;
        }
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive-auth?action=callback`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${session.access_token}`,
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              code,
              redirect_uri: `${window.location.origin}/auth/google/drive/callback`,
            }),
          }
        );
        const data = await res.json();
        if (data.success) {
          toast({ title: "✅ Google Drive conectado com sucesso!" });
          navigate("/documentos/arquivos-escritorio");
        } else {
          setError(data.error || "Erro ao conectar");
        }
      } catch (err: any) {
        setError(err.message);
      }
    })();
  }, [searchParams, navigate, toast]);

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-4">
          <p className="text-destructive text-lg">❌ {error}</p>
          <button onClick={() => navigate("/documentos/arquivos-escritorio")} className="text-primary underline">
            Voltar para Arquivos
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center space-y-4">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
        <p className="text-muted-foreground">Conectando Google Drive...</p>
      </div>
    </div>
  );
}
